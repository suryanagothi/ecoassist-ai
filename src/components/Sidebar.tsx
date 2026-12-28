import { useEffect, useState } from 'react';
import {
  Leaf,
  Trees,
  MessageSquare,
  CheckSquare,
  BarChart3,
  Camera,
  History,
  Mic,
  Home,
  Building2,
  RotateCcw,
  PanelLeftClose,
  PanelLeftOpen,
  X,
  Sparkles,
  WifiOff,
  Braces,
} from 'lucide-react';
import type { SettingMode } from '../types';

export type NavSectionId =
  | 'ecosystem'
  | 'chat'
  | 'actions'
  | 'dashboard'
  | 'camera-studio'
  | 'history';

interface SidebarProps {
  activeSection: NavSectionId;
  onNavigate: (id: NavSectionId) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  settingMode: SettingMode;
  onChangeSetting: (mode: SettingMode) => void;
  geminiConfigured: boolean;
  aiChatProvider: 'gemini' | 'groq' | 'offline';
  overallHealthPct: number;
  completedCount: number;
  totalActions: number;
  questionsAsked: number;
  topicBars: { label: string; color: string; count: number }[];
  reducedMotion: boolean;
  onToggleMotion: () => void;
  onOpenVoice: () => void;
  onResetSession: () => void;
}

const NAV_ITEMS: {
  id: NavSectionId;
  label: string;
  icon: typeof Trees;
}[] = [
  { id: 'ecosystem', label: 'Living Ecosystem', icon: Trees },
  { id: 'chat', label: 'Grounded Chat', icon: MessageSquare },
  { id: 'actions', label: 'Daily Actions', icon: CheckSquare },
  { id: 'dashboard', label: 'Live Dashboard', icon: BarChart3 },
  { id: 'camera-studio', label: 'Camera & Video', icon: Camera },
  { id: 'history', label: 'Session History', icon: History },
];

export function Sidebar({
  activeSection,
  onNavigate,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  settingMode,
  onChangeSetting,
  geminiConfigured,
  aiChatProvider,
  overallHealthPct,
  completedCount,
  totalActions,
  questionsAsked,
  topicBars,
  reducedMotion,
  onToggleMotion,
  onOpenVoice,
  onResetSession,
}: SidebarProps) {
  const [showJson, setShowJson] = useState(false);
  const maxBar = Math.max(1, ...topicBars.map((b) => b.count));

  const liveJsonPreview = JSON.stringify(
    {
      setting: settingMode,
      ecosystemHealth: `${overallHealthPct}%`,
      actionsCompleted: `${completedCount}/${totalActions}`,
      questionsAsked,
      sdgsCovered: '1-17',
      topics: Object.fromEntries(topicBars.map((b) => [b.label.toLowerCase(), b.count])),
    },
    null,
    2
  );
  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMobile();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const handleNavClick = (id: NavSectionId) => {
    onNavigate(id);
    onCloseMobile();
  };

  const renderContent = (isMobile: boolean) => {
    const showText = isMobile || !collapsed;
    return (
      <div className="flex h-full flex-col justify-between p-3">
        {/* Top brand + nav */}
        <div className="space-y-5">
          {/* Brand header */}
          <div className="flex items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-2.5 overflow-hidden">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#2D6A4F] text-white shadow-sm">
                <Leaf className="h-5 w-5" />
              </div>
              {showText && (
                <div className="min-w-0">
                  <p className="font-display truncate text-base font-bold leading-tight text-[#1B3227]">
                    EcoAssist AI
                  </p>
                  <p className="truncate text-[10px] text-[#556B5F]">
                    Student sustainability companion
                  </p>
                </div>
              )}
            </div>

            {isMobile ? (
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="rounded-lg p-1.5 text-[#4E6558] hover:bg-[#EEF3EC] hover:text-[#1B3227]"
              >
                <X className="h-5 w-5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onToggleCollapse}
                aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                className="rounded-lg p-1.5 text-[#4E6558] hover:bg-[#EEF3EC] hover:text-[#1B3227]"
              >
                {collapsed ? (
                  <PanelLeftOpen className="h-4 w-4" />
                ) : (
                  <PanelLeftClose className="h-4 w-4" />
                )}
              </button>
            )}
          </div>

          {/* Primary Navigation */}
          <nav aria-label="Primary sections" className="space-y-1">
            {showText && (
              <p className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#6A7F73]">
                Workspace
              </p>
            )}
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const active = activeSection === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleNavClick(id)}
                  title={!showText ? label : undefined}
                  aria-current={active ? 'location' : undefined}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-semibold transition ${
                    active
                      ? 'bg-[#2D6A4F] text-white shadow-sm'
                      : 'text-[#314A3D] hover:bg-[#EEF3EC] hover:text-[#1B3227]'
                  } ${!showText ? 'justify-center' : ''}`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {showText && <span className="truncate">{label}</span>}
                  {showText && id === 'actions' && (
                    <span
                      className={`font-mono-num ml-auto rounded-full px-1.5 py-0.5 text-[10px] ${
                        active ? 'bg-white/20 text-white' : 'bg-[#E3ECE2] text-[#2D6A4F]'
                      }`}
                    >
                      {completedCount}/{totalActions}
                    </span>
                  )}
                  {showText && id === 'history' && questionsAsked > 0 && (
                    <span
                      className={`font-mono-num ml-auto rounded-full px-1.5 py-0.5 text-[10px] ${
                        active ? 'bg-white/20 text-white' : 'bg-[#E3ECE2] text-[#465D50]'
                      }`}
                    >
                      {questionsAsked}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Compact Ecosystem Health Card */}
          {showText && (
            <div className="rounded-2xl border border-[#DCE6DB] bg-[#F3F7F2] p-3">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-[#1B3227]">Ecosystem Health</span>
                <span className="font-mono-num font-bold text-[#2D6A4F]">
                  {overallHealthPct}%
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#DCE6DB]">
                <div
                  className="eco-transition h-full rounded-full bg-[#2D6A4F]"
                  style={{ width: `${overallHealthPct}%` }}
                />
              </div>
              <p className="mt-1.5 text-[10px] text-[#556B5F]">
                Real actions only · {completedCount} of {totalActions} completed
              </p>

              {/* Compact Topic Activity Mini-Chart */}
              <div className="mt-2.5 space-y-1 border-t border-[#DCE6DB] pt-2">
                {topicBars.map((bar) => (
                  <div key={bar.label} className="flex items-center gap-2 text-[10px]">
                    <span className="w-14 truncate text-[#4E6558]">{bar.label}</span>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#DCE6DB]">
                      <div
                        className="eco-transition h-full rounded-full"
                        style={{
                          width: `${(bar.count / maxBar) * 100}%`,
                          backgroundColor: bar.color,
                        }}
                      />
                    </div>
                    <span className="font-mono-num w-3 text-right text-[#465D50]">
                      {bar.count}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Bottom quick controls */}
        <div className="space-y-2.5 border-t border-[#E2EAE1] pt-3">
          {/* AI Mode indicator */}
          {showText && (
            <div
              className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-[11px] font-medium ${
                aiChatProvider !== 'offline' || geminiConfigured
                  ? 'border-[#B9DAC7] bg-[#E8F4ED] text-[#1E563B]'
                  : 'border-[#EBD3A9] bg-[#FEF6E8] text-[#8A5712]'
              }`}
            >
              {aiChatProvider === 'gemini' || geminiConfigured ? (
                <>
                  <Sparkles className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">Gemini AI Connected</span>
                </>
              ) : aiChatProvider === 'groq' ? (
                <>
                  <Sparkles className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">Groq AI Connected</span>
                </>
              ) : (
                <>
                  <WifiOff className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">Offline KB Fallback</span>
                </>
              )}
            </div>
          )}

          {/* Home vs Hostel toggle */}
          {showText ? (
            <div
              role="group"
              aria-label="Sidebar living setting"
              className="grid grid-cols-2 gap-1 rounded-xl border border-[#D4E0D4] bg-[#F5F8F4] p-0.5 text-[11px] font-semibold"
            >
              <button
                type="button"
                onClick={() => onChangeSetting('home')}
                aria-pressed={settingMode === 'home'}
                className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 transition ${
                  settingMode === 'home' ? 'bg-white text-[#1B3227] shadow-sm' : 'text-[#556B5F]'
                }`}
              >
                <Home className="h-3 w-3" /> Home
              </button>
              <button
                type="button"
                onClick={() => onChangeSetting('hostel')}
                aria-pressed={settingMode === 'hostel'}
                className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 transition ${
                  settingMode === 'hostel' ? 'bg-white text-[#1B3227] shadow-sm' : 'text-[#556B5F]'
                }`}
              >
                <Building2 className="h-3 w-3" /> Hostel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onChangeSetting(settingMode === 'home' ? 'hostel' : 'home')}
              title={`Setting: ${settingMode} (click to switch)`}
              className="flex w-full items-center justify-center rounded-xl border border-[#D4E0D4] bg-[#F5F8F4] py-2 text-[#1B3227] hover:bg-[#EEF3EC]"
            >
              {settingMode === 'home' ? (
                <Home className="h-4 w-4" />
              ) : (
                <Building2 className="h-4 w-4" />
              )}
            </button>
          )}

          {/* Voice CTA */}
          <button
            type="button"
            onClick={() => {
              onOpenVoice();
              onCloseMobile();
            }}
            title={!showText ? 'Open Voice Mode' : undefined}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#2D6A4F] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#23543E]"
          >
            <Mic className="h-3.5 w-3.5 shrink-0" />
            {showText && <span>Voice Conversation</span>}
          </button>

          {/* Motion + Reset */}
          {showText && (
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={onToggleMotion}
                aria-pressed={reducedMotion}
                className="rounded-lg border border-[#CBD8CB] bg-white py-1.5 text-[11px] font-medium text-[#465E52] hover:bg-[#EEF3EC]"
              >
                {reducedMotion ? 'Motion: Off' : 'Motion: On'}
              </button>
              <button
                type="button"
                onClick={onResetSession}
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#CBD8CB] bg-white py-1.5 text-[11px] font-medium text-[#465E52] hover:bg-[#EEF3EC]"
              >
                <RotateCcw className="h-3 w-3" /> Reset
              </button>
            </div>
          )}

          {/* Collapsible JSON Structure Viewer at the end of sidebar */}
          {showText && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowJson((v) => !v)}
                className="flex w-full items-center justify-between rounded-lg border border-[#DCE6DB] bg-[#F5F8F4] px-2.5 py-1.5 text-[10px] font-semibold text-[#314A3D] hover:bg-[#E9F1E8]"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Braces className="h-3 w-3 text-[#2D6A4F]" /> Live JSON Structure
                </span>
                <span>{showJson ? 'Hide' : 'Show'}</span>
              </button>
              {showJson && (
                <pre className="eco-scroll mt-1.5 max-h-40 overflow-auto rounded-lg border border-[#D4E0D4] bg-[#16231C] p-2.5 font-mono text-[9.5px] leading-relaxed text-[#C9EAD6]">
                  {liveJsonPreview}
                </pre>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop Sticky Sidebar */}
      <aside
        aria-label="EcoAssist Navigation Sidebar"
        className={`hidden lg:block shrink-0 border-r border-[#DCE5DC] bg-white/95 backdrop-blur-sm transition-[width] duration-200 ${
          collapsed ? 'w-[68px]' : 'w-[250px]'
        }`}
      >
        <div className="sticky top-0 h-screen overflow-y-auto eco-scroll">
          {renderContent(false)}
        </div>
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div
            className="absolute inset-0 bg-[#122019]/45 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative h-full w-72 max-w-[85vw] border-r border-[#DCE5DC] bg-white shadow-2xl">
            {renderContent(true)}
          </aside>
        </div>
      )}
    </>
  );
}
