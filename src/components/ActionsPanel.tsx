import { CheckCircle2, Circle, Home, Building2, Sprout } from 'lucide-react';
import type { EcosystemPart, SettingMode, Topic } from '../types';
import { KNOWLEDGE_BASE } from '../lib/search';
import { ECOSYSTEM_META, TOPICS } from '../lib/constants';
import { SDGBadge } from './SDGBadge';

interface ActionsPanelProps {
  settingMode: SettingMode;
  concern: Topic | 'all';
  completedActionIds: Set<string>;
  onToggleAction: (entryId: string, ecosystemPart: EcosystemPart) => void;
  onChangeSetting: (mode: SettingMode) => void;
  onChangeConcern: (topic: Topic | 'all') => void;
}

export function ActionsPanel({
  settingMode,
  concern,
  completedActionIds,
  onToggleAction,
  onChangeSetting,
  onChangeConcern,
}: ActionsPanelProps) {
  const filtered =
    concern === 'all'
      ? KNOWLEDGE_BASE
      : KNOWLEDGE_BASE.filter((entry) => entry.topic === concern);

  const completedInView = filtered.filter((e) => completedActionIds.has(e.id)).length;

  return (
    <section
      aria-label="Personalised Daily Actions"
      className="flex h-[560px] flex-col rounded-2xl border border-[#D9E2D8] bg-white shadow-sm"
    >
      {/* Header */}
      <div className="border-b border-[#E7EEE6] px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#1B3227]">
              Personalised Actions
            </h2>
            <p className="text-xs text-[#4E6558]">
              Check off real habits to transform the living ecosystem
            </p>
          </div>
          <span className="font-mono-num rounded-full bg-[#EEF3EC] px-2.5 py-1 text-xs font-semibold text-[#2D6A4F]">
            {completedInView}/{filtered.length} done
          </span>
        </div>

        {/* Home vs Hostel toggle + concern filter */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div
            role="group"
            aria-label="Living setting"
            className="inline-flex rounded-xl border border-[#D4E0D4] bg-[#F5F8F4] p-0.5"
          >
            <button
              type="button"
              onClick={() => onChangeSetting('home')}
              aria-pressed={settingMode === 'home'}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                settingMode === 'home'
                  ? 'bg-white text-[#1B3227] shadow-sm'
                  : 'text-[#556B5F] hover:text-[#1B3227]'
              }`}
            >
              <Home className="h-3.5 w-3.5" /> Home
            </button>
            <button
              type="button"
              onClick={() => onChangeSetting('hostel')}
              aria-pressed={settingMode === 'hostel'}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                settingMode === 'hostel'
                  ? 'bg-white text-[#1B3227] shadow-sm'
                  : 'text-[#556B5F] hover:text-[#1B3227]'
              }`}
            >
              <Building2 className="h-3.5 w-3.5" /> Hostel
            </button>
          </div>

          <div className="flex flex-wrap gap-1" role="group" aria-label="Filter by concern">
            <button
              type="button"
              onClick={() => onChangeConcern('all')}
              aria-pressed={concern === 'all'}
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                concern === 'all'
                  ? 'bg-[#2D6A4F] text-white'
                  : 'bg-[#EEF3EC] text-[#374D42] hover:bg-[#DFEBE0]'
              }`}
            >
              All
            </button>
            {TOPICS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => onChangeConcern(t.id)}
                aria-pressed={concern === t.id}
                className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                  concern === t.id
                    ? 'bg-[#2D6A4F] text-white'
                    : 'bg-[#EEF3EC] text-[#374D42] hover:bg-[#DFEBE0]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Action checklist */}
      <div className="eco-scroll flex-1 space-y-2.5 overflow-y-auto px-4 py-3 sm:px-5">
        {filtered.map((entry) => {
          const done = completedActionIds.has(entry.id);
          const partMeta = ECOSYSTEM_META[entry.ecosystemPart];
          const actionText = settingMode === 'hostel' ? entry.hostelAction : entry.homeAction;

          return (
            <button
              key={entry.id}
              type="button"
              onClick={() => onToggleAction(entry.id, entry.ecosystemPart)}
              aria-pressed={done}
              className={`group flex w-full items-start gap-3 rounded-xl border p-3 text-left transition ${
                done
                  ? 'border-[#B9DAC7] bg-[#EEF7F1]'
                  : 'border-[#E1E9E0] bg-[#FAFBF9] hover:border-[#2D6A4F]/50 hover:bg-white'
              }`}
            >
              <span className="mt-0.5 shrink-0">
                {done ? (
                  <CheckCircle2 className="h-5 w-5 text-[#2D6A4F]" />
                ) : (
                  <Circle className="h-5 w-5 text-[#8AA093] group-hover:text-[#2D6A4F]" />
                )}
              </span>

              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span
                    className={`text-sm font-semibold ${
                      done ? 'text-[#1E563B] line-through decoration-[#2D6A4F]/40' : 'text-[#1B3227]'
                    }`}
                  >
                    {entry.actionTitle}
                  </span>
                  <span
                    className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                    style={{
                      backgroundColor: `${partMeta.color}18`,
                      color: partMeta.color,
                    }}
                  >
                    <Sprout className="h-2.5 w-2.5" />
                    {partMeta.label}
                  </span>
                </div>

                <p className="text-xs leading-relaxed text-[#4E6558]">{actionText}</p>

                <div className="flex flex-wrap gap-1 pt-0.5">
                  {entry.sdgs.map((code) => (
                    <SDGBadge key={code} code={code} compact />
                  ))}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
