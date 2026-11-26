import {
  GoogleGenAI,
  ThinkingLevel,
  type GenerateContentParameters,
  type GenerateContentResponse,
} from '@google/genai';
import type { GroundingSource } from '@/types/game';

export const PRIMARY_MODEL = 'gemini-4-hydrogen';
export const FALLBACK_MODEL = 'gemini-3.1-flash-lite';

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isRetryableQuotaOrTransientError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    msg.includes('429') ||
    msg.includes('resource_exhausted') ||
    msg.includes('quota') ||
    msg.includes('503') ||
    msg.includes('unavailable') ||
    msg.includes('overloaded')
  );
}

function isSchemaWithSearchError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    msg.includes('400') &&
    (msg.includes('schema') ||
      msg.includes('json') ||
      msg.includes('mime') ||
      msg.includes('tool'))
  );
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function extractResponseText(
  response: GenerateContentResponse
): string {
  const direct = response.text?.trim();
  if (direct) return direct;

  const parts = response.candidates?.[0]?.content?.parts ?? [];
  const textParts: string[] = [];
  for (const part of parts) {
    const p = part as { text?: string; thought?: boolean };
    if (p.text && !p.thought) {
      textParts.push(p.text);
    }
  }
  return textParts.join('\n').trim();
}

/**
 * Calls Gemini with ThinkingLevel.LOW on gemini-4-hydrogen for fast cafe responses,
 * retries transient 429/503 or empty-text responses with backoff, and falls back
 * to gemini-3.1-flash-lite if primary model quota is saturated.
 */
export async function generateContentReliable(params: {
  contents: GenerateContentParameters['contents'];
  config?: GenerateContentParameters['config'];
  jsonFallbackInstruction?: string;
}): Promise<GenerateContentResponse> {
  const ai = getGeminiClient();

  const attempts: {
    model: string;
    thinkingLevel?: ThinkingLevel;
    backoffMs: number;
    stripTools?: boolean;
  }[] = [
    { model: PRIMARY_MODEL, thinkingLevel: ThinkingLevel.LOW, backoffMs: 0 },
    { model: PRIMARY_MODEL, thinkingLevel: ThinkingLevel.LOW, backoffMs: 1200 },
    { model: FALLBACK_MODEL, backoffMs: 500 },
    {
      model: FALLBACK_MODEL,
      backoffMs: 400,
      stripTools: true,
    },
  ];

  let lastError: unknown;

  for (const attempt of attempts) {
    if (attempt.backoffMs > 0) {
      await delay(attempt.backoffMs);
    }

    const baseConfig: GenerateContentParameters['config'] = {
      ...params.config,
      ...(attempt.thinkingLevel
        ? { thinkingConfig: { thinkingLevel: attempt.thinkingLevel } }
        : {}),
    };

    if (attempt.stripTools && baseConfig) {
      delete baseConfig.tools;
    }

    try {
      const res = await ai.models.generateContent({
        model: attempt.model,
        contents: params.contents,
        config: baseConfig,
      });
      if (extractResponseText(res)) {
        return res;
      }
      lastError = new Error('Model returned an empty response.');
    } catch (err) {
      lastError = err;

      // If responseSchema + googleSearch isn't supported together on this model,
      // retry immediately with googleSearch + strict JSON prompt instructions.
      if (
        isSchemaWithSearchError(err) &&
        params.jsonFallbackInstruction &&
        baseConfig?.responseSchema
      ) {
        const strippedConfig = { ...baseConfig };
        delete strippedConfig.responseMimeType;
        delete strippedConfig.responseSchema;

        const fallbackContents =
          typeof params.contents === 'string'
            ? `${params.contents}\n\n${params.jsonFallbackInstruction}`
            : Array.isArray(params.contents)
              ? params.contents
              : {
                  ...params.contents,
                  parts: [
                    ...(params.contents &&
                    typeof params.contents === 'object' &&
                    'parts' in params.contents &&
                    Array.isArray(params.contents.parts)
                      ? params.contents.parts
                      : []),
                    { text: params.jsonFallbackInstruction },
                  ],
                };

        try {
          const fallbackRes = await ai.models.generateContent({
            model: attempt.model,
            contents: fallbackContents,
            config: strippedConfig,
          });
          if (extractResponseText(fallbackRes)) {
            return fallbackRes;
          }
          lastError = new Error('Model returned an empty response.');
        } catch (fallbackErr) {
          lastError = fallbackErr;
          if (!isRetryableQuotaOrTransientError(fallbackErr)) {
            throw fallbackErr;
          }
          continue;
        }
      } else if (!isRetryableQuotaOrTransientError(err)) {
        throw err;
      }
    }
  }

  throw lastError;
}

export function extractGroundingSources(
  response: GenerateContentResponse
): GroundingSource[] {
  const chunks =
    response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const seen = new Set<string>();
  const sources: GroundingSource[] = [];

  for (const chunk of chunks) {
    const uri = chunk.web?.uri;
    const title = chunk.web?.title;
    if (uri && !seen.has(uri)) {
      seen.add(uri);
      sources.push({
        uri,
        title: title || new URL(uri).hostname.replace(/^www\./, ''),
      });
    }
  }
  return sources.slice(0, 5);
}

export function parseJsonResponse<T>(rawText: string | undefined): T {
  if (!rawText) {
    throw new Error('Model returned an empty response.');
  }

  let cleaned = rawText.trim();

  // Strip markdown code fences if present
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    cleaned = fenceMatch[1].trim();
  }

  // Extract outermost JSON object if extra commentary slipped around it
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    cleaned = cleaned.slice(firstBrace, lastBrace + 1);
  }

  try {
    return JSON.parse(cleaned) as T;
  } catch {
    throw new Error('Could not parse structured guide from Gemini response.');
  }
}

export function getFriendlyApiError(err: unknown): {
  status: number;
  message: string;
} {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();

  if (
    lower.includes('api_key_invalid') ||
    lower.includes('permission_denied') ||
    lower.includes('403')
  ) {
    return {
      status: 403,
      message:
        'Gemini API access failed. Please verify your API key in Settings > Secrets.',
    };
  }
  if (
    lower.includes('resource_exhausted') ||
    lower.includes('429') ||
    lower.includes('quota')
  ) {
    return {
      status: 429,
      message:
        'Gemini API quota is currently exhausted. Wait a moment and retry, or select a billing-enabled API key in Settings > Secrets for higher limits.',
    };
  }
  if (
    lower.includes('503') ||
    lower.includes('unavailable') ||
    lower.includes('high demand') ||
    lower.includes('overloaded')
  ) {
    return {
      status: 503,
      message:
        'Gemini is briefly busy with high demand. Wait a few seconds and try again.',
    };
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return {
      status: 404,
      message: 'Requested Gemini model is currently unavailable. Please try again.',
    };
  }
  return {
    status: 500,
    message: 'Something went wrong talking to Gemini. Please try again.',
  };
}
