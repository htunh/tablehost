'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  BookMarked,
  ExternalLink,
  Loader2,
  Mic,
  MicOff,
  Send,
  X,
} from 'lucide-react';
import {
  SUPPORTED_LANGUAGES,
  type ChatMessage,
  type GroundingSource,
  type HouseRule,
  type PlayerCount,
  type SupportedLanguage,
} from '@/types/game';
import { fetchJsonWithRetry } from '@/lib/api-fetch';
import { triggerFeedback } from '@/lib/feedback';

function createChatMessage(
  role: 'user' | 'assistant',
  content: string,
  sources?: GroundingSource[]
): ChatMessage {
  const now = Date.now();
  return {
    id: `${role}-${now}-${Math.random().toString(36).slice(2, 7)}`,
    role,
    content,
    ...(sources ? { sources } : {}),
    timestamp: now,
  };
}

interface RulesChatProps {
  isOpen: boolean;
  gameName: string;
  playerCount: PlayerCount;
  language: SupportedLanguage;
  suggestedQuestions: string[];
  houseRules?: HouseRule[];
  messages: ChatMessage[];
  onMessagesChange: (messages: ChatMessage[]) => void;
  onClose: () => void;
}

interface SpeechRecognitionEventLike {
  results: {
    [index: number]: {
      [index: number]: {
        transcript: string;
      };
      isFinal: boolean;
    };
    length: number;
  };
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
}

export default function RulesChat({
  isOpen,
  gameName,
  playerCount,
  language,
  suggestedQuestions,
  houseRules = [],
  messages,
  onMessagesChange,
  onClose,
}: RulesChatProps) {
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [retryStatus, setRetryStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const scrollEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isOpen, messages.length, isLoading]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  if (!isOpen) return null;

  const stopListening = () => {
    recognitionRef.current?.stop();
    setIsListening(false);
  };

  const toggleVoiceInput = () => {
    setVoiceNotice(null);

    if (isListening) {
      stopListening();
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const RecognitionCtor =
      win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!RecognitionCtor) {
      setVoiceNotice(
        'Voice input is not supported in this browser. Type your question below.'
      );
      return;
    }

    try {
      const recognition = new RecognitionCtor();
      const langMeta = SUPPORTED_LANGUAGES.find((l) => l.value === language);
      recognition.lang = langMeta?.speechLocale ?? 'en-US';
      recognition.interimResults = true;
      recognition.continuous = false;

      recognition.onresult = (event) => {
        let transcript = '';
        for (let i = 0; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }
        setInput(transcript.trim());
      };

      recognition.onerror = (event) => {
        setIsListening(false);
        if (event.error === 'not-allowed') {
          setVoiceNotice(
            'Microphone access was blocked. Allow mic access or type below.'
          );
        } else if (event.error !== 'aborted') {
          setVoiceNotice('Could not hear clearly. Try again or type below.');
        }
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      setIsListening(true);
      recognition.start();
    } catch {
      setIsListening(false);
      setVoiceNotice('Could not start microphone.');
    }
  };

  const askQuestion = async (rawQuestion: string) => {
    const trimmed = rawQuestion.trim();
    if (!trimmed || isLoading) return;

    stopListening();
    triggerFeedback('tap');
    setError(null);
    setVoiceNotice(null);
    setRetryStatus(null);
    setInput('');

    const userMsg = createChatMessage('user', trimmed);
    const updatedHistory = [...messages, userMsg];
    onMessagesChange(updatedHistory);
    setIsLoading(true);

    try {
      const data = await fetchJsonWithRetry<{
        answer: string;
        sources?: GroundingSource[];
      }>('/api/rules-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          gameName,
          playerCount,
          language,
          question: trimmed,
          houseRules: houseRules.map((r) => r.text),
          history: messages.map((m) => ({
            role: m.role,
            content: m.content,
          })),
        }),
        maxRetries: 3,
        initialDelayMs: 1500,
        maxDelayMs: 9000,
        onRetry: ({ attempt, maxRetries, delayMs }) => {
          const seconds = Math.max(1, Math.round(delayMs / 1000));
          setRetryStatus(
            `High demand — retrying in ${seconds}s (attempt ${attempt + 1} of ${maxRetries + 1})…`
          );
        },
      });

      const assistantMsg = createChatMessage(
        'assistant',
        data.answer,
        data.sources ?? []
      );

      onMessagesChange([...updatedHistory, assistantMsg]);
      triggerFeedback('check');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to look up that rule.'
      );
    } finally {
      setIsLoading(false);
      setRetryStatus(null);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    askQuestion(input);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rules-chat-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          stopListening();
          onClose();
        }
      }}
    >
      <div className="w-full max-w-[480px] h-[82dvh] flex flex-col rounded-t-3xl bg-[#161412] border-t border-x border-[#302B25] shadow-2xl overflow-hidden">
        {/* Grab Handle */}
        <div className="pt-3 pb-1 flex justify-center shrink-0">
          <div className="w-10 h-1.5 rounded-full bg-[#3A342E]" />
        </div>

        {/* Header */}
        <div className="px-5 py-3 flex items-center justify-between gap-3 border-b border-[#26221D] shrink-0">
          <div className="min-w-0">
            <h2
              id="rules-chat-title"
              className="font-display text-lg font-bold text-[#F5EFE6] truncate"
            >
              Ask a Rule
            </h2>
            <p className="text-xs text-[#9C9184] truncate">
              {gameName} · {playerCount} players · {language}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopListening();
              onClose();
            }}
            aria-label="Close rules drawer"
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[#B0A699] hover:text-[#F5EFE6] hover:bg-[#24201C] transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Active House Rules Notice */}
        {houseRules.length > 0 && (
          <div className="px-5 py-2 bg-[#1E1912] border-b border-[#382C1C] flex items-center gap-2 text-xs text-[#E5C287] shrink-0">
            <BookMarked className="w-3.5 h-3.5 text-[#E5A03E] shrink-0" />
            <span className="truncate">
              Respecting {houseRules.length} saved table{' '}
              {houseRules.length === 1 ? 'house rule' : 'house rules'}
            </span>
          </div>
        )}

        {/* Messages Feed */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {messages.length === 0 && (
            <div className="space-y-4">
              <p className="text-sm text-[#B0A699] leading-relaxed">
                Ask any mid-game edge case by voice or text. Answers are checked
                against official rules for {playerCount} players.
              </p>

              {suggestedQuestions.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[#8C8275]">
                    Common table questions
                  </div>
                  <div className="flex flex-col gap-2">
                    {suggestedQuestions.map((q, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => askQuestion(q)}
                        className="w-full text-left min-h-[46px] rounded-xl bg-[#1E1B18] hover:bg-[#28231E] border border-[#2F2A24] px-4 py-3 text-sm text-[#EAE2D6] transition-colors"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${
                msg.role === 'user' ? 'items-end' : 'items-start'
              }`}
            >
              <div
                className={`max-w-[88%] rounded-2xl px-4 py-3 text-[15px] leading-relaxed whitespace-pre-line ${
                  msg.role === 'user'
                    ? 'bg-[#E5A03E] text-[#141210] font-medium'
                    : 'bg-[#1F1C18] border border-[#302B25] text-[#F5EFE6]'
                }`}
              >
                {msg.content}
              </div>

              {msg.role === 'assistant' &&
                msg.sources &&
                msg.sources.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 px-1">
                    {msg.sources.slice(0, 2).map((src) => (
                      <a
                        key={src.uri}
                        href={src.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] text-[#9C9184] hover:text-[#E5A03E] inline-flex items-center gap-1 max-w-[200px]"
                      >
                        <ExternalLink className="w-3 h-3 shrink-0" />
                        <span className="truncate">{src.title}</span>
                      </a>
                    ))}
                  </div>
                )}
            </div>
          ))}

          {isLoading && (
            <div className="flex items-start">
              <div className="rounded-2xl bg-[#1F1C18] border border-[#302B25] px-4 py-3 inline-flex items-center gap-2.5 text-sm text-[#C9BFB2]">
                <Loader2 className="w-4 h-4 text-[#E5A03E] animate-spin shrink-0" />
                <span>{retryStatus ?? 'Checking official rules…'}</span>
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-xl bg-[#2A1917] border border-[#5C2B25] px-3.5 py-2.5 text-xs text-[#F8B4AA]">
              {error}
            </div>
          )}

          <div ref={scrollEndRef} />
        </div>

        {/* Input Bar with Voice-to-Text Mic */}
        <div className="px-4 pt-3 pb-safe border-t border-[#26221D] bg-[#161412] space-y-2 shrink-0">
          {voiceNotice && (
            <div className="text-xs text-[#E3B878] px-1">{voiceNotice}</div>
          )}
          {isListening && (
            <div className="text-xs font-medium text-[#E5A03E] px-1">
              Listening in {language}… speak your rule question now.
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleVoiceInput}
              aria-label={isListening ? 'Stop voice input' : 'Ask with voice'}
              className={`min-h-[46px] min-w-[46px] rounded-xl flex items-center justify-center transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A03E] ${
                isListening
                  ? 'bg-[#E5A03E] text-[#141210]'
                  : 'bg-[#221E1A] hover:bg-[#2C2722] text-[#E5A03E] border border-[#322C26]'
              }`}
            >
              {isListening ? (
                <MicOff className="w-5 h-5" />
              ) : (
                <Mic className="w-5 h-5" />
              )}
            </button>

            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="e.g. What happens on a tie?"
              aria-label="Ask a rules question"
              className="flex-1 min-h-[46px] rounded-xl bg-[#1D1A17] border border-[#302B25] focus:border-[#E5A03E]/70 px-3.5 text-[15px] text-[#F5EFE6] placeholder:text-[#7F7568] focus:outline-none"
            />

            <button
              type="submit"
              disabled={!input.trim() || isLoading}
              aria-label="Send question"
              className="min-h-[46px] min-w-[46px] rounded-xl bg-[#E5A03E] hover:bg-[#EEAE52] disabled:opacity-35 text-[#141210] flex items-center justify-center transition-colors shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
