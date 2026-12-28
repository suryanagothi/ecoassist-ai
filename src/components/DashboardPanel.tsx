import {
  BarChart3,
  CheckCircle2,
  HelpCircle,
  MessageSquare,
  ShieldCheck,
  Leaf,
  Sun,
  Film,
  EyeOff,
} from 'lucide-react';
import type { HistoryItem, SDGCode, Topic } from '../types';
import { KNOWLEDGE_BASE } from '../lib/search';
import { SDG_META, SDG_ORDER, TOPICS } from '../lib/constants';
import { AmbientBackdrop, type AmbientMode } from './AmbientBackdrop';

interface DashboardPanelProps {
  history: HistoryItem[];
  completedActionIds: Set<string>;
  ambientMode: AmbientMode;
  onChangeAmbientMode: (mode: AmbientMode) => void;
  reducedMotion: boolean;
  customVideoUrl?: string | null;
}

function SDGRing({
  code,
  touched,
  total,
}: {
  code: SDGCode;
  touched: number;
  total: number;
}) {
  const meta = SDG_META[code];
  const pct = total > 0 ? Math.min(1, touched / total) : 0;
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - pct);

  return (
    <div
      className="flex flex-col items-center rounded-xl border border-[#DCE6DB]/90 bg-white/85 p-3 text-center shadow-xs backdrop-blur-xs"
      title={`${meta.fullTitle}: ${touched} of ${total} possible entries engaged`}
    >
      <div className="relative h-[68px] w-[68px]">
        <svg viewBox="0 0 68 68" className="h-full w-full -rotate-90">
          <circle
            cx="34"
            cy="34"
            r={radius}
            fill="none"
            stroke="#E3EAE2"
            strokeWidth="6.5"
          />
          <circle
            cx="34"
            cy="34"
            r={radius}
            fill="none"
            stroke={meta.color}
            strokeWidth="6.5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className="eco-transition"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-mono-num text-xs font-bold text-[#1B3227]">
            {Math.round(pct * 100)}%
          </span>
        </div>
      </div>
      <span
        className="font-mono-num mt-1.5 text-[11px] font-bold"
        style={{ color: meta.color }}
      >
        SDG {meta.code}
      </span>
      <span className="text-[11px] text-[#4E6558]">{meta.shortTitle}</span>
      <span className="font-mono-num mt-0.5 text-[10px] text-[#6C8074]">
        {touched}/{total}
      </span>
    </div>
  );
}

export function DashboardPanel({
  history,
  completedActionIds,
  ambientMode,
  onChangeAmbientMode,
  reducedMotion,
  customVideoUrl,
}: DashboardPanelProps) {
  const questionsAsked = history.length;
  const answered = history.filter((h) => h.matched).length;
  const unanswered = questionsAsked - answered;
  const actionsCompleted = completedActionIds.size;

  // Topic activity strictly from real answered questions + completed actions
  const topicStats = TOPICS.map((t) => {
    const qCount = history.filter((h) => h.matched && h.topic === t.id).length;
    const aCount = KNOWLEDGE_BASE.filter(
      (e) => e.topic === (t.id as Topic) && completedActionIds.has(e.id)
    ).length;
    return {
      ...t,
      qCount,
      aCount,
      total: qCount + aCount,
    };
  });
  const maxTopicValue = Math.max(1, ...topicStats.map((s) => s.total));

  // SDG engagement strictly from unique KB entries answered OR actions completed in this session
  const engagedEntryIds = new Set<string>(completedActionIds);
  for (const h of history) {
    if (h.matched && h.entryId) engagedEntryIds.add(h.entryId);
  }

  const sdgCounts = SDG_ORDER.map((code) => {
    const matchingEntries = KNOWLEDGE_BASE.filter((e) => e.sdgs.includes(code));
    const touched = matchingEntries.filter((e) => engagedEntryIds.has(e.id)).length;
    return {
      code,
      touched,
      total: matchingEntries.length,
    };
  });

  return (
    <section
      aria-label="Live Session Dashboard"
      className="relative overflow-hidden rounded-2xl border border-[#D4E0D4] bg-[#F4F8F3] p-4 shadow-sm sm:p-6"
    >
      {/* Ambient falling leaves / sunlit canopy / custom sustainability video backdrop */}
      <AmbientBackdrop
        mode={ambientMode}
        reducedMotion={reducedMotion}
        customVideoUrl={customVideoUrl}
      />

      {/* Foreground dashboard content with crisp frosted legibility */}
      <div className="relative z-10 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#1B3227]">
              Live Session Dashboard
            </h2>
            <p className="text-xs text-[#435A4E]">
              Updates instantly from real session activity · No invented litres, kWh, or CO₂ estimates
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Ambient background switcher */}
            <div
              role="group"
              aria-label="Dashboard background theme"
              className="inline-flex items-center rounded-full border border-[#CBD8CB] bg-white/85 p-0.5 text-[11px] font-semibold backdrop-blur-xs"
            >
              <button
                type="button"
                onClick={() => onChangeAmbientMode('eco-video')}
                aria-pressed={ambientMode === 'eco-video'}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition ${
                  ambientMode === 'eco-video' ? 'bg-[#2D6A4F] text-white' : 'text-[#4B6155]'
                }`}
              >
                <Film className="h-3 w-3" /> Video
              </button>
              <button
                type="button"
                onClick={() => onChangeAmbientMode('leaves')}
                aria-pressed={ambientMode === 'leaves'}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition ${
                  ambientMode === 'leaves' ? 'bg-[#2D6A4F] text-white' : 'text-[#4B6155]'
                }`}
              >
                <Leaf className="h-3 w-3" /> Leaves
              </button>
              <button
                type="button"
                onClick={() => onChangeAmbientMode('canopy')}
                aria-pressed={ambientMode === 'canopy'}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition ${
                  ambientMode === 'canopy' ? 'bg-[#2D6A4F] text-white' : 'text-[#4B6155]'
                }`}
              >
                <Sun className="h-3 w-3" /> Nature
              </button>
              {customVideoUrl && (
                <button
                  type="button"
                  onClick={() => onChangeAmbientMode('custom-video')}
                  aria-pressed={ambientMode === 'custom-video'}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition ${
                    ambientMode === 'custom-video'
                      ? 'bg-[#5F3C80] text-white'
                      : 'text-[#5F3C80]'
                  }`}
                >
                  <Film className="h-3 w-3" /> My Video
                </button>
              )}
              <button
                type="button"
                onClick={() => onChangeAmbientMode('off')}
                aria-pressed={ambientMode === 'off'}
                title="Disable ambient background"
                aria-label="Turn off ambient background"
                className={`inline-flex items-center rounded-full px-2 py-1 transition ${
                  ambientMode === 'off' ? 'bg-[#4E6558] text-white' : 'text-[#4B6155]'
                }`}
              >
                <EyeOff className="h-3 w-3" />
              </button>
            </div>

            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C6D8C8] bg-white/85 px-3 py-1 text-[11px] font-semibold text-[#2D6A4F] backdrop-blur-xs">
              <ShieldCheck className="h-3.5 w-3.5" /> Honest session data only
            </span>
          </div>
        </div>

        {/* KPI cards */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-xl border border-[#DCE6DB]/90 bg-white/82 p-3.5 shadow-xs backdrop-blur-xs">
            <div className="flex items-center gap-1.5 text-xs font-medium text-[#4E6558]">
              <MessageSquare className="h-3.5 w-3.5 text-[#2D6A4F]" />
              Questions Asked
            </div>
            <p className="font-mono-num mt-1.5 text-2xl font-bold text-[#1B3227]">
              {questionsAsked}
            </p>
          </div>

          <div className="rounded-xl border border-[#DCE6DB]/90 bg-white/82 p-3.5 shadow-xs backdrop-blur-xs">
            <div className="flex items-center gap-1.5 text-xs font-medium text-[#4E6558]">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#1D6F8A]" />
              Answered (KB)
            </div>
            <p className="font-mono-num mt-1.5 text-2xl font-bold text-[#1D6F8A]">
              {answered}
            </p>
          </div>

          <div className="rounded-xl border border-[#DCE6DB]/90 bg-white/82 p-3.5 shadow-xs backdrop-blur-xs">
            <div className="flex items-center gap-1.5 text-xs font-medium text-[#4E6558]">
              <HelpCircle className="h-3.5 w-3.5 text-[#B57116]" />
              Unanswered
            </div>
            <p className="font-mono-num mt-1.5 text-2xl font-bold text-[#B57116]">
              {unanswered}
            </p>
          </div>

          <div className="rounded-xl border border-[#DCE6DB]/90 bg-white/82 p-3.5 shadow-xs backdrop-blur-xs">
            <div className="flex items-center gap-1.5 text-xs font-medium text-[#4E6558]">
              <BarChart3 className="h-3.5 w-3.5 text-[#2D6A4F]" />
              Actions Completed
            </div>
            <p className="font-mono-num mt-1.5 text-2xl font-bold text-[#2D6A4F]">
              {actionsCompleted}
              <span className="ml-1 text-xs font-normal text-[#6C8074]">
                / {KNOWLEDGE_BASE.length}
              </span>
            </p>
          </div>
        </div>

        {/* Charts grid */}
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Topic Activity Chart */}
          <div className="rounded-xl border border-[#DCE6DB]/90 bg-white/82 p-4 shadow-xs backdrop-blur-xs lg:col-span-5">
            <h3 className="text-sm font-semibold text-[#1B3227]">Topic Breakdown</h3>
            <p className="text-[11px] text-[#5B7265]">
              Answered questions + completed actions per topic
            </p>
            <div className="mt-4 space-y-3">
              {topicStats.map((stat) => {
                const qWidth = (stat.qCount / maxTopicValue) * 100;
                const aWidth = (stat.aCount / maxTopicValue) * 100;
                return (
                  <div key={stat.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#1B3227]">{stat.label}</span>
                      <span className="font-mono-num text-[11px] text-[#52695C]">
                        {stat.qCount}Q · {stat.aCount}A
                      </span>
                    </div>
                    <div
                      className="flex h-3 w-full overflow-hidden rounded-full bg-[#E5ECE4]"
                      role="img"
                      aria-label={`${stat.label}: ${stat.qCount} questions answered, ${stat.aCount} actions completed`}
                    >
                      <div
                        className="eco-transition h-full"
                        style={{
                          width: `${qWidth}%`,
                          backgroundColor: stat.color,
                          opacity: 0.55,
                        }}
                      />
                      <div
                        className="eco-transition h-full"
                        style={{
                          width: `${aWidth}%`,
                          backgroundColor: stat.color,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="mt-4 flex items-center gap-4 text-[11px] text-[#5B7265]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#2D6A4F]/55" /> Questions answered
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#2D6A4F]" /> Actions done
              </span>
            </div>
          </div>

          {/* SDG Progress Rings */}
          <div className="rounded-xl border border-[#DCE6DB]/90 bg-white/82 p-4 shadow-xs backdrop-blur-xs lg:col-span-7">
            <h3 className="text-sm font-semibold text-[#1B3227]">SDG Progress Rings</h3>
            <p className="text-[11px] text-[#5B7265]">
              Unique knowledge-base entries engaged (answered or completed) across all 17 UN SDGs (1–17)
            </p>
            <div className="eco-scroll mt-4 grid max-h-[340px] grid-cols-2 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-3 md:grid-cols-4">
              {sdgCounts.map((s) => (
                <SDGRing key={s.code} code={s.code} touched={s.touched} total={s.total} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
