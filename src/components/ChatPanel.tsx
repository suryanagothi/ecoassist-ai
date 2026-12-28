import { useState, useRef, useEffect, type FormEvent } from 'react';
import {
  Send,
  Sparkles,
  WifiOff,
  CheckCircle2,
  Mic,
  AlertCircle,
  Clock,
  BookOpen,
  Zap,
  ThumbsUp,
  ThumbsDown,
  Brain,
} from 'lucide-react';
import type { HistoryItem, SettingMode, Topic } from '../types';
import { TOPICS } from '../lib/constants';
import { findLocalMatch, KNOWLEDGE_BASE } from '../lib/search';
import { matchConversationalPrompt } from '../../shared/search.js';
import type { FeedbackValue } from '../lib/memory';
import { SDGBadge } from './SDGBadge';

interface ChatPanelProps {
  settingMode: SettingMode;
  geminiConfigured: boolean;
  aiChatProvider: 'gemini' | 'groq' | 'offline';
  history: HistoryItem[];
  completedActionIds: Set<string>;
  feedbackByHistoryId: Record<string, FeedbackValue>;
  userMemoryPayload: (question: string) => {
    recentTurns: { question: string; answer: string; topic?: Topic; reward?: number }[];
    likedTopics: string[];
    dislikedEntryIds: string[];
  };
  memoryCount: number;
  signedInEmail: string | null;
  onRateAnswer: (item: HistoryItem, value: FeedbackValue) => void;
  onAddHistory: (item: HistoryItem) => void;
  onUpdateHistory: (id: string, patch: Partial<HistoryItem>) => void;
  onCompleteAction: (entryId: string) => void;
  onOpenVoice: () => void;
}

const STARTER_PROMPTS = [
  'How can I stop dripping taps from wasting water?',
  'How do I cut standby power from chargers?',
  'What should I do with dead batteries and cables?',
  'How can I avoid food waste in the hostel mess?',
];

export function ChatPanel({
  settingMode,
  geminiConfigured,
  aiChatProvider,
  history,
  completedActionIds,
  feedbackByHistoryId,
  userMemoryPayload,
  memoryCount,
  signedInEmail,
  onRateAnswer,
  onAddHistory,
  onUpdateHistory,
  onCompleteAction,
  onOpenVoice,
}: ChatPanelProps) {
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const chatHistory = history.filter((item) => item.source !== 'camera-vision');

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [chatHistory.length, isSending]);

  async function submitQuestion(rawQuestion: string) {
    const question = rawQuestion.trim();
    if (!question || isSending) return;

    setInput('');
    setIsSending(true);

    const id = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const clientStart = performance.now();

    onAddHistory({
      id,
      timestamp: Date.now(),
      question,
      answer: '',
      matched: false,
      sdgs: [],
      source:
        aiChatProvider === 'gemini'
          ? 'gemini-stream'
          : aiChatProvider === 'groq'
            ? 'groq-stream'
            : 'offline-fallback',
    });

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question,
          settingMode,
          userMemory: userMemoryPayload(question),
        }),
      });

      if (!response.ok || !response.body) {
        throw new Error(`HTTP ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let accumulatedText = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split('\n\n');
        buffer = frames.pop() || '';

        for (const frame of frames) {
          const lines = frame.split('\n');
          let eventName = 'message';
          let dataRaw = '';
          for (const line of lines) {
            if (line.startsWith('event:')) {
              eventName = line.slice(6).trim();
            } else if (line.startsWith('data:')) {
              dataRaw += line.slice(5).trim();
            }
          }
          if (!dataRaw) continue;
          const payload = JSON.parse(dataRaw);

          if (eventName === 'meta') {
            onUpdateHistory(id, {
              matched: Boolean(payload.matched),
              entryId: payload.entryId,
              topic: payload.topic as Topic | undefined,
              sdgs: payload.sdgs || [],
              ecosystemPart: payload.ecosystemPart,
              actionTitle: payload.actionTitle,
              source: payload.source,
              suggestedTopics: payload.suggestedTopics,
              ttftMs: payload.ttftMs,
            });
          } else if (eventName === 'delta') {
            accumulatedText += payload.text || '';
            onUpdateHistory(id, { answer: accumulatedText });
          } else if (eventName === 'done') {
            onUpdateHistory(id, {
              latencyMs: payload.totalMs || Math.round(performance.now() - clientStart),
              source: payload.source,
            });
          }
        }
      }
    } catch {
      // Pure browser-side offline fallback when server itself is unreachable
      const conv = matchConversationalPrompt(question);
      const totalMs = Math.max(1, Math.round(performance.now() - clientStart));
      if (conv) {
        onUpdateHistory(id, {
          matched: true,
          entryId: conv.id,
          source: 'offline-fallback',
          latencyMs: totalMs,
          ttftMs: totalMs,
          answer: conv.answer,
        });
        return;
      }
      const match = findLocalMatch(question);
      if (!match) {
        onUpdateHistory(id, {
          matched: false,
          source: 'offline-fallback',
          latencyMs: totalMs,
          ttftMs: totalMs,
          suggestedTopics: TOPICS.map((t) => t.id),
          answer:
            "I couldn't find a matching entry in the EcoAssist knowledge base for that question, so I won't guess. Please try asking about one of these five topics: water, electricity, waste, recycling, climate change.",
        });
      } else {
        const entry = match.entry;
        const settingTip = settingMode === 'hostel' ? entry.hostelAction : entry.homeAction;
        onUpdateHistory(id, {
          matched: true,
          entryId: entry.id,
          topic: entry.topic,
          sdgs: entry.sdgs,
          ecosystemPart: entry.ecosystemPart,
          actionTitle: entry.actionTitle,
          source: 'offline-fallback',
          latencyMs: totalMs,
          ttftMs: totalMs,
          answer: `${entry.answer}\n\nPractical ${settingMode} step: ${settingTip}`,
        });
      }
    } finally {
      setIsSending(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void submitQuestion(input);
  }

  return (
    <section
      aria-label="Grounded Sustainability Chat"
      className="flex h-[560px] flex-col rounded-2xl border border-[#D9E2D8] bg-white shadow-sm"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7EEE6] px-4 py-3 sm:px-5">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#1B3227]">
            Sustainability Chat
          </h2>
          <p className="text-xs text-[#4E6558]">
            Grounded strictly in {KNOWLEDGE_BASE.length} verified entries (all 17 SDGs) · No guessing, no invented stats
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(memoryCount > 0 || signedInEmail) && (
            <span
              title="Uses your saved past Q&A and thumbs up/down feedback to personalize future answers"
              className="inline-flex items-center gap-1 rounded-full bg-[#F3EEFA] px-2.5 py-1 text-[11px] font-medium text-[#5F3C80]"
            >
              <Brain className="h-3 w-3" />
              Memory ({memoryCount})
            </span>
          )}
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ${
              geminiConfigured || aiChatProvider !== 'offline'
                ? 'bg-[#E6F2EC] text-[#1E563B]'
                : 'bg-[#FDF3E3] text-[#8F5910]'
            }`}
          >
            {geminiConfigured || aiChatProvider !== 'offline' ? (
              <>
                <Zap className="h-3 w-3" />{' '}
                {aiChatProvider === 'groq' ? 'Groq low-latency stream' : 'Low-latency stream'}
              </>
            ) : (
              <>
                <WifiOff className="h-3 w-3" /> Offline KB mode
              </>
            )}
          </span>
          <button
            type="button"
            onClick={onOpenVoice}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#C6D8C8] bg-[#EEF3EC] px-3 py-1.5 text-xs font-semibold text-[#1B3227] transition hover:bg-[#DFEBE0]"
          >
            <Mic className="h-3.5 w-3.5 text-[#2D6A4F]" />
            Voice
          </button>
        </div>
      </div>

      {/* Messages area */}
      <div className="eco-scroll flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5" role="log" aria-live="polite">
        {chatHistory.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EEF3EC] text-[#2D6A4F]">
              <BookOpen className="h-6 w-6" />
            </div>
            <h3 className="font-display text-base font-semibold text-[#1B3227]">
              Ask a question about daily sustainability
            </h3>
            <p className="mt-1 max-w-sm text-xs leading-relaxed text-[#4E6558]">
              Answers cover <strong className="font-semibold">water</strong>,{' '}
              <strong className="font-semibold">electricity</strong>,{' '}
              <strong className="font-semibold">waste</strong>,{' '}
              <strong className="font-semibold">recycling</strong>, and{' '}
              <strong className="font-semibold">climate change</strong>. Unmatched questions are honestly declined.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void submitQuestion(prompt)}
                  className="rounded-full border border-[#D4E0D4] bg-[#F8FAF7] px-3 py-1.5 text-xs text-[#2B4638] transition hover:border-[#2D6A4F] hover:bg-[#EEF3EC]"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          chatHistory.map((item) => {
            const actionDone = item.entryId ? completedActionIds.has(item.entryId) : false;
            return (
              <div key={item.id} className="space-y-2.5">
                {/* User bubble */}
                <div className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-[#2D6A4F] px-3.5 py-2.5 text-sm text-white shadow-sm">
                    {item.question}
                  </div>
                </div>

                {/* Assistant bubble */}
                <div className="flex justify-start">
                  <div
                    className={`max-w-[92%] rounded-2xl rounded-tl-sm border px-4 py-3 text-sm leading-relaxed shadow-sm ${
                      item.matched
                        ? 'border-[#DCE5DC] bg-[#F8FAF7] text-[#1B3227]'
                        : item.answer
                          ? 'border-[#EED8B5] bg-[#FEF8EE] text-[#4E3A19]'
                          : 'border-[#DCE5DC] bg-[#F8FAF7] text-[#4E6558]'
                    }`}
                  >
                    {!item.answer ? (
                      <span className="inline-flex items-center gap-2 text-xs text-[#4E6558]">
                        <Sparkles className="h-3.5 w-3.5 animate-pulse text-[#2D6A4F]" />
                        Checking knowledge base…
                      </span>
                    ) : (
                      <p className="whitespace-pre-line">{item.answer}</p>
                    )}

                    {/* Unmatched topic suggestions */}
                    {item.answer && !item.matched && item.suggestedTopics && (
                      <div className="mt-3 flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#8F5910]">
                          <AlertCircle className="h-3.5 w-3.5" /> Try:
                        </span>
                        {TOPICS.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => void submitQuestion(t.example)}
                            className="rounded-full border border-[#DFCCA8] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#5C4318] transition hover:bg-[#FDF3E3]"
                          >
                            {t.label}
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Grounded badges + action quick-check */}
                    {item.matched && (
                      <div className="mt-3 space-y-2 border-t border-[#E4ECE3] pt-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {item.sdgs.map((code) => (
                            <SDGBadge key={code} code={code} compact />
                          ))}
                          {item.entryId && (
                            <span className="font-mono-num rounded bg-[#EAF0E9] px-1.5 py-0.5 text-[10px] font-medium text-[#465D50]">
                              KB: {item.entryId}
                            </span>
                          )}
                        </div>

                        {item.entryId && item.actionTitle && (
                          <button
                            type="button"
                            onClick={() => onCompleteAction(item.entryId!)}
                            disabled={actionDone}
                            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
                              actionDone
                                ? 'cursor-default bg-[#DDECE3] text-[#1E563B]'
                                : 'bg-[#2D6A4F] text-white hover:bg-[#23543E]'
                            }`}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {actionDone
                              ? `Added to ecosystem: ${item.actionTitle}`
                              : `Mark action done: ${item.actionTitle}`}
                          </button>
                        )}
                      </div>
                    )}

                    {/* Honest source & real latency footer */}
                    {(item.source || item.latencyMs !== undefined) && item.answer && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#5B7265]">
                        <span>
                          {item.source === 'gemini-stream'
                            ? 'Gemini AI · KB grounded'
                            : item.source === 'groq-stream'
                              ? 'Groq AI · KB grounded'
                              : item.source === 'gemini-live-voice'
                                ? 'Gemini 4 Live Voice'
                                : item.source === 'voice-offline-fallback'
                                  ? 'Voice · Offline KB fallback'
                                  : 'Offline keyword fallback'}
                        </span>
                        {item.ttftMs !== undefined && (
                          <span className="font-mono-num inline-flex items-center gap-1">
                            <Zap className="h-3 w-3 text-[#D98B2B]" />
                            TTFT {item.ttftMs}ms
                          </span>
                        )}
                        {item.latencyMs !== undefined && (
                          <span className="font-mono-num inline-flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {item.latencyMs}ms
                          </span>
                        )}

                        {/* Feedback reward buttons (lightweight contextual reinforcement) */}
                        <div className="ml-auto inline-flex items-center gap-1" role="group" aria-label="Rate this answer">
                          <button
                            type="button"
                            onClick={() => onRateAnswer(item, 1)}
                            aria-pressed={feedbackByHistoryId[item.id] === 1}
                            title="Helpful (+1 reward)"
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium transition ${
                              feedbackByHistoryId[item.id] === 1
                                ? 'border-[#2D6A4F] bg-[#2D6A4F] text-white'
                                : 'border-[#D5E1D4] bg-white text-[#4E6558] hover:border-[#2D6A4F]'
                            }`}
                          >
                            <ThumbsUp className="h-2.5 w-2.5" /> Helpful
                          </button>
                          <button
                            type="button"
                            onClick={() => onRateAnswer(item, -1)}
                            aria-pressed={feedbackByHistoryId[item.id] === -1}
                            title="Needs improvement (-1 reward)"
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium transition ${
                              feedbackByHistoryId[item.id] === -1
                                ? 'border-[#9A3A2E] bg-[#9A3A2E] text-white'
                                : 'border-[#D5E1D4] bg-white text-[#4E6558] hover:border-[#9A3A2E]'
                            }`}
                          >
                            <ThumbsDown className="h-2.5 w-2.5" /> Improve
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Highlighted Composer with quick topic buttons */}
      <div className="border-t border-[#DCE8DC] bg-gradient-to-r from-[#EEF5EE] via-[#F4F9F3] to-[#EAF3F0] p-3.5 sm:px-5 sm:py-4">
        <div className="mb-2.5 flex flex-wrap items-center gap-1.5" role="group" aria-label="Quick topic prompts">
          {TOPICS.map((t) => (
            <button
              key={t.id}
              type="button"
              disabled={isSending}
              onClick={() => void submitQuestion(`Give me practical tips on ${t.label.toLowerCase()} for ${settingMode}`)}
              className="rounded-full border border-[#C6DAC9] bg-white px-2.5 py-1 text-[11px] font-semibold transition hover:border-[#2D6A4F] hover:bg-[#E8F4ED] disabled:opacity-50"
              style={{ color: t.color }}
            >
              {t.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit}>
          <label htmlFor="eco-chat-input" className="sr-only">
            Ask a sustainability question
          </label>
          <div className="flex items-center gap-2 rounded-2xl border-2 border-[#2D6A4F]/45 bg-white p-1.5 shadow-[0_6px_22px_-8px_rgba(45,106,79,0.28)] transition-all focus-within:border-[#2D6A4F] focus-within:shadow-[0_0_0_4px_rgba(45,106,79,0.14),0_10px_28px_-10px_rgba(45,106,79,0.35)]">
            <span
              aria-hidden="true"
              className="ml-2 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#E8F4ED] text-[#2D6A4F]"
            >
              <Sparkles className="h-4 w-4" />
            </span>
            <input
              id="eco-chat-input"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={`Say "hi" or ask about water, plastic, electricity, or any SDG 1–17 (${settingMode})…`}
              disabled={isSending}
              className="flex-1 bg-transparent px-1.5 py-2 text-sm font-medium text-[#1B3227] placeholder:font-normal placeholder:text-[#6B8275] focus:outline-none"
            />
            <button
              type="submit"
              disabled={isSending || !input.trim()}
              aria-label="Send question"
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#2D6A4F] to-[#1D6F8A] px-4 text-xs font-semibold text-white shadow-md shadow-[#2D6A4F]/25 transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none"
            >
              <Send className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Ask</span>
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
