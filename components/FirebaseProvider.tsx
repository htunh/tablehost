'use client';

import React, {
  Component,
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  onAuthStateChanged,
  signInAnonymously,
  type User,
} from 'firebase/auth';
import { auth, testConnection } from '@/lib/firebase';

interface FirebaseContextValue {
  user: User | null;
  uid: string | null;
  authReady: boolean;
  isFirebaseReady: boolean;
  authError: string | null;
}

const FirebaseContext = createContext<FirebaseContextValue>({
  user: null,
  uid: null,
  authReady: false,
  isFirebaseReady: false,
  authError: null,
});

export function useFirebase(): FirebaseContextValue {
  return useContext(FirebaseContext);
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class FirebaseErrorBoundary extends Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    console.error('TableHost boundary caught error:', error.message);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh w-full bg-[#0C0B0A] flex items-center justify-center p-6">
          <div className="w-full max-w-sm rounded-2xl bg-[#1A1714] border border-[#322C25] p-6 text-center space-y-4">
            <h1 className="font-display text-lg font-bold text-[#F5EFE6]">
              TableHost hit a snag
            </h1>
            <p className="text-sm text-[#B0A699] leading-relaxed">
              Something interrupted the table session. Tap below to reload cleanly.
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false });
                if (typeof window !== 'undefined') {
                  window.location.reload();
                }
              }}
              className="w-full min-h-[44px] rounded-xl bg-[#E5A03E] hover:bg-[#EEAE52] text-[#141210] font-semibold text-sm transition-colors"
            >
              Reload TableHost
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function FirebaseProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    void testConnection();

    let isMounted = true;
    let attemptedAnonSignIn = false;

    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      if (!isMounted) return;

      if (nextUser) {
        setUser(nextUser);
        setAuthError(null);
        setAuthReady(true);
        return;
      }

      if (!attemptedAnonSignIn) {
        attemptedAnonSignIn = true;
        try {
          const credential = await signInAnonymously(auth);
          if (!isMounted) return;
          setUser(credential.user);
          setAuthError(null);
          setAuthReady(true);
        } catch (err) {
          if (!isMounted) return;
          const message =
            err instanceof Error ? err.message : 'Anonymous sign-in unavailable';
          console.warn('Firebase Anonymous Auth notice:', message);
          setAuthError(message);
          setUser(null);
          setAuthReady(true);
        }
      } else {
        setUser(null);
        setAuthReady(true);
      }
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, []);

  const value = useMemo<FirebaseContextValue>(
    () => ({
      user,
      uid: user?.uid ?? null,
      authReady,
      isFirebaseReady: authReady && Boolean(user),
      authError,
    }),
    [user, authReady, authError]
  );

  return (
    <FirebaseErrorBoundary>
      <FirebaseContext.Provider value={value}>
        {children}
      </FirebaseContext.Provider>
    </FirebaseErrorBoundary>
  );
}
