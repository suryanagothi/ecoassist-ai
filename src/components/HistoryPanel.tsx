import { useState } from 'react';
import { Clock, Search, Trash2, CheckCircle2, HelpCircle, Camera, Mic } from 'lucide-react';
import type { HistoryItem } from '../types';
import { SDGBadge } from './SDGBadge';

interface HistoryPanelProps {
  history: HistoryItem[];
  onClearHistory: () => void;
}

export function HistoryPanel({ history, onClearHistory }: HistoryPanelProps) {
  const [filter, setFilter] = useState<'all' | 'answered' | 'unanswered'>('all');
  const [search, setSearch] = useState('');

  const filtered = history
    .slice()
    .reverse()
    .filter((item) => {
      if (filter === 'answered' && !item.matched) return false;
      if (filter === 'unanswered' && item.matched) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          item.question.toLowerCase().includes(q) ||
          item.answer.toLowerCase().includes(q) ||
          (item.topic || '').toLowerCase().includes(q)
        );
      }
      return true;
    });

  return (
    <section
      aria-label="Session History"
      className="rounded-2xl border border-[#D9E2D8] bg-white p-4 shadow-sm sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold text-[#1B3227]">
            Session History
          </h2>
          <p className="text-xs text-[#4E6558]">
            In-memory only — no login, no database. Resets when you clear or refresh.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#6B8073]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search session…"
              aria-label="Search session history"
              className="w-44 rounded-lg border border-[#CBD8CB] bg-[#FAFBF9] py-1.5 pr-2.5 pl-8 text-xs text-[#1B3227] focus:border-[#2D6A4F]"
            />
          </div>

          <div className="inline-flex rounded-lg border border-[#D4E0D4] bg-[#F5F8F4] p-0.5 text-[11px] font-semibold">
            {(['all', 'answered', 'unanswered'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`rounded-md px-2.5 py-1 capitalize transition ${
                  filter === f ? 'bg-white text-[#1B3227] shadow-sm' : 'text-[#5B7265]'
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          {history.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E5C9C4] bg-[#FDF5F3] px-2.5 py-1.5 text-xs font-medium text-[#8C3B2D] transition hover:bg-[#F9E8E4]"
            >
              <Trash2 className="h-3.5 w-3.5" /> Clear
            </button>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="mt-5 rounded-xl border border-dashed border-[#D3DFD2] bg-[#FAFBF9] py-8 text-center text-xs text-[#5B7265]">
          {history.length === 0
            ? 'No interactions yet in this session. Ask a question, try voice mode, or analyze a camera snapshot.'
            : 'No history entries match your current filter.'}
        </div>
      ) : (
        <ul className="eco-scroll mt-4 max-h-96 space-y-2.5 overflow-y-auto pr-1">
          {filtered.map((item) => (
            <li
              key={item.id}
              className="rounded-xl border border-[#E3ECE2] bg-[#FAFBF9] p-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {item.source === 'camera-vision' ? (
                    <Camera className="h-4 w-4 text-[#1D6F8A]" />
                  ) : item.source === 'gemini-live-voice' ||
                    item.source === 'voice-offline-fallback' ? (
                    <Mic className="h-4 w-4 text-[#2D6A4F]" />
                  ) : item.matched ? (
                    <CheckCircle2 className="h-4 w-4 text-[#2D6A4F]" />
                  ) : (
                    <HelpCircle className="h-4 w-4 text-[#B57116]" />
                  )}
                  <span className="text-sm font-semibold text-[#1B3227]">{item.question}</span>
                </div>

                <span className="font-mono-num inline-flex items-center gap-1 text-[11px] text-[#63786C]">
                  <Clock className="h-3 w-3" />
                  {new Date(item.timestamp).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                  {item.latencyMs !== undefined && ` · ${item.latencyMs}ms`}
                </span>
              </div>

              <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-[#42584C]">
                {item.answer || 'Streaming…'}
              </p>

              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {item.topic && (
                  <span className="rounded-full bg-[#E8F1E9] px-2 py-0.5 text-[10px] font-semibold capitalize text-[#2D6A4F]">
                    {item.topic}
                  </span>
                )}
                {item.sdgs.map((code) => (
                  <SDGBadge key={code} code={code} compact />
                ))}
                <span className="text-[10px] text-[#657B6E]">
                  {item.matched ? `Answered` : `Unanswered`} ·{' '}
                  {item.source === 'gemini-stream'
                    ? 'Gemini stream'
                    : item.source === 'groq-stream'
                      ? 'Groq stream'
                      : item.source === 'gemini-live-voice'
                        ? 'Gemini 4 Live'
                        : item.source === 'camera-vision'
                          ? 'Gemini 4 Hydrogen Vision'
                          : 'Offline fallback'}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
