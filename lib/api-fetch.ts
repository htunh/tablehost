export interface RetryInfo {
  attempt: number;
  maxRetries: number;
  delayMs: number;
  status?: number;
}

export interface RetryFetchOptions extends RequestInit {
  /** Maximum number of retry attempts after the initial request (default: 3). */
  maxRetries?: number;
  /** Base delay before the first retry in milliseconds (default: 800). */
  initialDelayMs?: number;
  /** Upper bound for backoff delay in milliseconds (default: 8000). */
  maxDelayMs?: number;
  /** Exponential growth factor per attempt (default: 2). */
  backoffMultiplier?: number;
  /** HTTP status codes that should trigger a retry (default: [429, 502, 503, 504]). */
  retryStatuses?: number[];
  /** Optional callback invoked right before waiting to retry. */
  onRetry?: (info: RetryInfo) => void;
}

const DEFAULT_RETRY_STATUSES = [429, 502, 503, 504];

function sleepWithSignal(ms: number, signal?: AbortSignal | null): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason ?? new DOMException('Aborted', 'AbortError'));
      return;
    }

    const onAbort = () => {
      clearTimeout(timer);
      reject(signal?.reason ?? new DOMException('Aborted', 'AbortError'));
    };

    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);

    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function parseRetryAfterMs(headerValue: string | null): number | null {
  if (!headerValue) return null;
  const seconds = Number(headerValue);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return seconds * 1000;
  }
  const targetDate = Date.parse(headerValue);
  if (!Number.isNaN(targetDate)) {
    return Math.max(0, targetDate - Date.now());
  }
  return null;
}

function computeBackoffDelay(
  attempt: number,
  initialDelayMs: number,
  backoffMultiplier: number,
  maxDelayMs: number,
  retryAfterHeader: string | null
): number {
  const retryAfterMs = parseRetryAfterMs(retryAfterHeader);
  if (retryAfterMs !== null) {
    return Math.min(retryAfterMs, maxDelayMs);
  }

  const exponential = initialDelayMs * Math.pow(backoffMultiplier, attempt - 1);
  // Add small ±15% jitter so concurrent cafe tables don't retry in lockstep
  const jitterFactor = 0.85 + Math.random() * 0.3;
  return Math.min(Math.round(exponential * jitterFactor), maxDelayMs);
}

/**
 * Fetch wrapper with exponential backoff retry for transient 503/429/5xx
 * responses and brief network drops.
 */
export async function fetchWithRetry(
  input: RequestInfo | URL,
  options: RetryFetchOptions = {}
): Promise<Response> {
  const {
    maxRetries = 3,
    initialDelayMs = 800,
    maxDelayMs = 8000,
    backoffMultiplier = 2,
    retryStatuses = DEFAULT_RETRY_STATUSES,
    onRetry,
    ...fetchInit
  } = options;

  let lastResponse: Response | undefined;
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await fetch(input, fetchInit);

      if (!retryStatuses.includes(response.status) || attempt === maxRetries) {
        return response;
      }

      lastResponse = response;
      const delayMs = computeBackoffDelay(
        attempt + 1,
        initialDelayMs,
        backoffMultiplier,
        maxDelayMs,
        response.headers.get('Retry-After')
      );

      onRetry?.({
        attempt: attempt + 1,
        maxRetries,
        delayMs,
        status: response.status,
      });

      await sleepWithSignal(delayMs, fetchInit.signal);
    } catch (err) {
      // Never retry intentional aborts
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err;
      }

      lastError = err;
      if (attempt === maxRetries) {
        throw err;
      }

      const delayMs = computeBackoffDelay(
        attempt + 1,
        initialDelayMs,
        backoffMultiplier,
        maxDelayMs,
        null
      );

      onRetry?.({
        attempt: attempt + 1,
        maxRetries,
        delayMs,
      });

      await sleepWithSignal(delayMs, fetchInit.signal);
    }
  }

  if (lastResponse) {
    return lastResponse;
  }
  throw lastError ?? new Error('Network request failed after retries.');
}

/**
 * Convenience wrapper around fetchWithRetry that parses JSON responses and
 * throws an Error with the server's error message on non-2xx responses.
 */
export async function fetchJsonWithRetry<T>(
  input: RequestInfo | URL,
  options: RetryFetchOptions = {}
): Promise<T> {
  const response = await fetchWithRetry(input, options);
  const rawText = await response.text();

  let data: ({ error?: string } & T) | null = null;
  if (rawText) {
    try {
      const parsed = JSON.parse(rawText);
      if (parsed && typeof parsed === 'object') {
        data = parsed as { error?: string } & T;
      }
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    throw new Error(
      data?.error || `Request failed with status ${response.status}.`
    );
  }

  if (!data) {
    throw new Error(
      'Received an unexpected response from the server. Please try again.'
    );
  }

  return data;
}
