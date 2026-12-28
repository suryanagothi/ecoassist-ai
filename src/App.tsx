import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Leaf,
  Box,
  Layers,
  Mic,
  RotateCcw,
  Film,
  Home,
  Building2,
  Menu,
  UserCircle2,
} from 'lucide-react';
import type {
  EcosystemPart,
  HistoryItem,
  ServerHealth,
  SettingMode,
  Topic,
} from './types';
import { KNOWLEDGE_BASE } from './lib/search';
import { ECOSYSTEM_META, TOPICS } from './lib/constants';
import { EcosystemSVG, type EcosystemHandle, type EcosystemProgress } from './components/EcosystemSVG';
import { Ecosystem3D } from './components/Ecosystem3D';
import { ChatPanel } from './components/ChatPanel';
import { ActionsPanel } from './components/ActionsPanel';
import { DashboardPanel } from './components/DashboardPanel';
import { CameraVideoStudio } from './components/CameraVideoStudio';
import { HistoryPanel } from './components/HistoryPanel';
import { VoiceModal } from './components/VoiceModal';
import { AuthModal } from './components/AuthModal';
import { Sidebar, type NavSectionId } from './components/Sidebar';
import type { AmbientMode } from './components/AmbientBackdrop';
import {
  buildMemoryContextPayload,
  clearActiveEmail,
  emptyMemoryState,
  loadAccounts,
  loadActiveEmail,
  loadUserMemory,
  saveAccount,
  saveUserMemory,
  type FeedbackValue,
  type UserAccount,
} from './lib/memory';

const PART_ORDER: EcosystemPart[] = ['sky', 'solar', 'trees', 'river', 'streets'];

export function App() {
  const [health, setHealth] = useState<ServerHealth | null>(null);
  const [settingMode, setSettingMode] = useState<SettingMode>('home');
  const [concern, setConcern] = useState<Topic | 'all'>('all');
  const [viewMode, setViewMode] = useState<'2d' | '3d'>('3d');
  const [reducedMotion, setReducedMotion] = useState(false);

  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [completedActionIds, setCompletedActionIds] = useState<Set<string>>(() => new Set());
  const [lastPulsePart, setLastPulsePart] = useState<EcosystemPart | null>(null);
  const [pulseKey, setPulseKey] = useState(0);

  const [voiceOpen, setVoiceOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [savedAccounts, setSavedAccounts] = useState<UserAccount[]>(() => loadAccounts());
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(() => {
    const active = loadActiveEmail();
    if (!active) return null;
    return loadAccounts().find((a) => a.email.toLowerCase() === active.toLowerCase()) || null;
  });
  const [feedbackByHistoryId, setFeedbackByHistoryId] = useState<Record<string, FeedbackValue>>({});
  const [entryRewards, setEntryRewards] = useState<Record<string, number>>({});
  const [topicRewards, setTopicRewards] = useState<Record<string, number>>({});
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<NavSectionId>('ecosystem');
  const [ambientMode, setAmbientMode] = useState<AmbientMode>('eco-video');
  const [customVideoUrl, setCustomVideoUrl] = useState<string | null>(null);
  const [externalSnapshot, setExternalSnapshot] = useState<{
    dataUrl: string;
    label: string;
  } | null>(null);

  const ecosystemRef = useRef<EcosystemHandle | null>(null);

  // Detect system prefers-reduced-motion preference on mount
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Poll server health once on load (never exposes API keys)
  useEffect(() => {
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: ServerHealth | null) => {
        if (data) setHealth(data);
      })
      .catch(() => setHealth(null));
  }, []);

  const geminiConfigured = Boolean(health?.geminiConfigured);
  const groqConfigured = Boolean(health?.groqConfigured);
  const aiChatProvider =
    health?.chatProvider ||
    (geminiConfigured ? 'gemini' : groqConfigured ? 'groq' : 'offline');

  // Compute exact ecosystem part progress from real completed actions only
  const { progress, partCounts } = useMemo(() => {
    const totals: Record<EcosystemPart, number> = {
      river: 0,
      solar: 0,
      trees: 0,
      streets: 0,
      sky: 0,
    };
    const done: Record<EcosystemPart, number> = {
      river: 0,
      solar: 0,
      trees: 0,
      streets: 0,
      sky: 0,
    };
    for (const entry of KNOWLEDGE_BASE) {
      totals[entry.ecosystemPart] += 1;
      if (completedActionIds.has(entry.id)) {
        done[entry.ecosystemPart] += 1;
      }
    }
    const prog: EcosystemProgress = {
      river: totals.river ? done.river / totals.river : 0,
      solar: totals.solar ? done.solar / totals.solar : 0,
      trees: totals.trees ? done.trees / totals.trees : 0,
      streets: totals.streets ? done.streets / totals.streets : 0,
      sky: totals.sky ? done.sky / totals.sky : 0,
    };
    return {
      progress: prog,
      partCounts: { totals, done },
    };
  }, [completedActionIds]);

  function handleToggleAction(entryId: string, ecosystemPart: EcosystemPart) {
    setCompletedActionIds((prev) => {
      const next = new Set(prev);
      if (next.has(entryId)) {
        next.delete(entryId);
      } else {
        next.add(entryId);
        setLastPulsePart(ecosystemPart);
        setPulseKey((k) => k + 1);
      }
      return next;
    });
  }

  function handleCompleteAction(entryId: string) {
    const entry = KNOWLEDGE_BASE.find((e) => e.id === entryId);
    if (!entry) return;
    setCompletedActionIds((prev) => {
      if (prev.has(entryId)) return prev;
      const next = new Set(prev);
      next.add(entryId);
      setLastPulsePart(entry.ecosystemPart);
      setPulseKey((k) => k + 1);
      return next;
    });
  }

  function handleAddHistory(item: HistoryItem) {
    setHistory((prev) => [...prev, item]);
  }

  function handleUpdateHistory(id: string, patch: Partial<HistoryItem>) {
    setHistory((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }

  // Load saved per-user memory on initial mount or account switch
  useEffect(() => {
    if (!currentUser) return;
    const mem = loadUserMemory(currentUser.email);
    setHistory(mem.history);
    setCompletedActionIds(new Set(mem.completedActionIds));
    setFeedbackByHistoryId(mem.feedbackByHistoryId);
    setEntryRewards(mem.entryRewards);
    setTopicRewards(mem.topicRewards);
  }, [currentUser?.email]);

  // Persist signed-in user's history, actions, and reinforcement rewards automatically
  useEffect(() => {
    if (!currentUser) return;
    saveUserMemory(currentUser.email, {
      history,
      completedActionIds: Array.from(completedActionIds),
      feedbackByHistoryId,
      entryRewards,
      topicRewards,
    });
  }, [currentUser, history, completedActionIds, feedbackByHistoryId, entryRewards, topicRewards]);

  function handleSignIn(account: UserAccount) {
    const nextAccounts = saveAccount(account);
    setSavedAccounts(nextAccounts);
    setCurrentUser(account);
  }

  function handleSignOut() {
    clearActiveEmail();
    setCurrentUser(null);
    const empty = emptyMemoryState();
    setHistory(empty.history);
    setCompletedActionIds(new Set(empty.completedActionIds));
    setFeedbackByHistoryId(empty.feedbackByHistoryId);
    setEntryRewards(empty.entryRewards);
    setTopicRewards(empty.topicRewards);
  }

  function handleRateAnswer(item: HistoryItem, value: FeedbackValue) {
    setFeedbackByHistoryId((prev) => {
      const prevVal = prev[item.id] || 0;
      const nextVal = prevVal === value ? undefined : value;
      const delta = (nextVal || 0) - prevVal;

      if (delta !== 0) {
        if (item.entryId) {
          setEntryRewards((er) => ({
            ...er,
            [item.entryId!]: (er[item.entryId!] || 0) + delta,
          }));
        }
        if (item.topic) {
          setTopicRewards((tr) => ({
            ...tr,
            [item.topic!]: (tr[item.topic!] || 0) + delta,
          }));
        }
      }

      const next = { ...prev };
      if (nextVal === undefined) {
        delete next[item.id];
      } else {
        next[item.id] = nextVal;
      }
      return next;
    });
  }

  function getUserMemoryPayload(question: string) {
    return buildMemoryContextPayload(question, {
      history,
      completedActionIds: Array.from(completedActionIds),
      feedbackByHistoryId,
      entryRewards,
      topicRewards,
    });
  }

  function handleResetSession() {
    setHistory([]);
    setCompletedActionIds(new Set());
    setFeedbackByHistoryId({});
    setEntryRewards({});
    setTopicRewards({});
    setLastPulsePart(null);
  }

  async function handleSendEcosystemToVideo() {
    const dataUrl = await ecosystemRef.current?.captureSnapshot();
    if (!dataUrl) return;
    setExternalSnapshot({
      dataUrl,
      label: `Ecosystem ${viewMode.toUpperCase()} snapshot (${completedActionIds.size}/${KNOWLEDGE_BASE.length} actions)`,
    });
    handleNavigate('camera-studio');
  }

  function handleNavigate(id: NavSectionId) {
    setActiveSection(id);
    window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
  }

  function handleUseVideoAsBackground(videoDataUrl: string) {
    setCustomVideoUrl(videoDataUrl);
    setAmbientMode('custom-video');
    handleNavigate('dashboard');
  }

  const overallHealthPct = Math.round(
    ((progress.river + progress.solar + progress.trees + progress.streets + progress.sky) / 5) *
      100
  );

  const sidebarTopicBars = useMemo(
    () =>
      TOPICS.map((t) => ({
        label: t.label === 'Climate Change' ? 'Climate' : t.label,
        color: t.color,
        count:
          history.filter((h) => h.matched && h.topic === t.id).length +
          KNOWLEDGE_BASE.filter((e) => e.topic === t.id && completedActionIds.has(e.id)).length,
      })),
    [history, completedActionIds]
  );

  return (
    <div
      className={`flex min-h-screen bg-[#F6F4EE] text-[#1B3227] ${
        reducedMotion ? 'reduce-motion' : ''
      }`}
    >
      {/* Skip link for keyboard accessibility */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-[#2D6A4F] focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>

      {/* Navigation Sidebar (desktop sticky + mobile drawer) */}
      <Sidebar
        activeSection={activeSection}
        onNavigate={handleNavigate}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        settingMode={settingMode}
        onChangeSetting={setSettingMode}
        geminiConfigured={geminiConfigured}
        aiChatProvider={aiChatProvider}
        overallHealthPct={overallHealthPct}
        completedCount={completedActionIds.size}
        totalActions={KNOWLEDGE_BASE.length}
        questionsAsked={history.length}
        topicBars={sidebarTopicBars}
        reducedMotion={reducedMotion}
        onToggleMotion={() => setReducedMotion((m) => !m)}
        onOpenVoice={() => setVoiceOpen(true)}
        onResetSession={handleResetSession}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Header */}
        <header className="sticky top-0 z-30 border-b border-[#DCE5DC] bg-[#F6F4EE]/92 backdrop-blur-md">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#CBD8CB] bg-white text-[#1B3227] hover:bg-[#EEF3EC] lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#2D6A4F] text-white shadow-sm lg:hidden">
                <Leaf className="h-5 w-5" />
              </div>
              <div>
                <h1 className="font-display text-lg font-bold leading-tight text-[#1B3227]">
                  EcoAssist AI
                </h1>
                <p className="text-[11px] text-[#546B5F]">
                  Small daily actions, visibly growing together
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Global Home / Hostel Switch */}
              <div
                role="group"
                aria-label="Global living setting"
                className="hidden sm:inline-flex rounded-full border border-[#D4E0D4] bg-white p-0.5 text-[11px] font-semibold"
              >
                <button
                  type="button"
                  onClick={() => setSettingMode('home')}
                  aria-pressed={settingMode === 'home'}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition ${
                    settingMode === 'home' ? 'bg-[#2D6A4F] text-white' : 'text-[#556B5F]'
                  }`}
                >
                  <Home className="h-3 w-3" /> Home
                </button>
                <button
                  type="button"
                  onClick={() => setSettingMode('hostel')}
                  aria-pressed={settingMode === 'hostel'}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition ${
                    settingMode === 'hostel' ? 'bg-[#2D6A4F] text-white' : 'text-[#556B5F]'
                  }`}
                >
                  <Building2 className="h-3 w-3" /> Hostel
                </button>
              </div>

              <button
                type="button"
                onClick={() => setAuthOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#C6D8C8] bg-white px-3 py-1.5 text-xs font-semibold text-[#1B3227] transition hover:bg-[#EEF3EC]"
              >
                <UserCircle2 className="h-3.5 w-3.5 text-[#2D6A4F]" />
                <span className="max-w-[110px] truncate">
                  {currentUser ? currentUser.name : 'Sign in'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setVoiceOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#2D6A4F] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#23543E]"
              >
                <Mic className="h-3.5 w-3.5" /> Voice
              </button>

              <button
                type="button"
                onClick={handleResetSession}
                title="Reset session history and actions"
                className="inline-flex items-center gap-1 rounded-full border border-[#CBD8CB] bg-white px-2.5 py-1.5 text-xs font-medium text-[#465E52] transition hover:bg-[#EEF3EC]"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset
              </button>
            </div>
          </div>
        </header>

        <main id="main-content" className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6 sm:px-6">
          {/* Calm Editorial Hero Title shown on Overview */}
          {activeSection === 'ecosystem' && (
            <div className="flex flex-col justify-between gap-4 pt-1 sm:flex-row sm:items-end">
              <div className="max-w-xl">
                <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#556B5F]">
                  <Leaf className="h-3.5 w-3.5 text-[#2D6A4F]" />
                  A student sustainability notebook
                </p>
                <h2 className="font-display mt-2 text-3xl font-semibold leading-[1.08] tracking-tight text-[#1B3227] sm:text-5xl">
                  Small choices,
                  <span className="block italic text-[#5B8A6E]">growing roots.</span>
                </h2>
                <p className="mt-2.5 text-sm leading-relaxed text-[#4E6558]">
                  A practical guide for the little things you can do today. Every action you take brings this shared landscape to life.
                </p>
              </div>

              <div className="max-w-xs rounded-2xl border border-[#DCE6DB] bg-[#EEF4ED]/85 p-4 text-xs text-[#314A3D] shadow-xs">
                <p className="font-semibold text-[#1B3227]">Built for everyday change</p>
                <p className="mt-1 leading-relaxed text-[#4E6558]">
                  Real activity. Local session. No made-up savings.
                </p>
                <div className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-medium text-[#52695C]">
                  <span>Guide-backed answers</span>
                  <span>·</span>
                  <span>Resets on refresh</span>
                </div>
              </div>
            </div>
          )}

          {/* Dedicated Page Rendering (no long scrolling!) */}
          {activeSection === 'ecosystem' && (
            <section
              id="ecosystem"
              aria-label="Living Ecosystem Centerpiece"
              className="rounded-3xl border border-[#D4E0D4] bg-white p-4 shadow-sm sm:p-5"
            >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#1B3227] sm:text-2xl">
                Living Ecosystem
              </h2>
              <p className="text-xs text-[#4E6558]">
                Every action you complete immediately improves its matching layer below
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* 2D SVG vs 3D Three.js switcher */}
              <div
                role="group"
                aria-label="Ecosystem view mode"
                className="inline-flex rounded-xl border border-[#D4E0D4] bg-[#F3F6F2] p-0.5 text-xs font-semibold"
              >
                <button
                  type="button"
                  onClick={() => setViewMode('2d')}
                  aria-pressed={viewMode === '2d'}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                    viewMode === '2d'
                      ? 'bg-white text-[#1B3227] shadow-sm'
                      : 'text-[#556B5F] hover:text-[#1B3227]'
                  }`}
                >
                  <Layers className="h-3.5 w-3.5" /> 2D SVG
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('3d')}
                  aria-pressed={viewMode === '3d'}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                    viewMode === '3d'
                      ? 'bg-white text-[#1B3227] shadow-sm'
                      : 'text-[#556B5F] hover:text-[#1B3227]'
                  }`}
                >
                  <Box className="h-3.5 w-3.5" /> 3D Scene
                </button>
              </div>

              <button
                type="button"
                onClick={() => void handleSendEcosystemToVideo()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#D9CCE6] bg-[#F7F2FB] px-3 py-1.5 text-xs font-semibold text-[#5F3C80] transition hover:bg-[#EDE3F6]"
              >
                <Film className="h-3.5 w-3.5" /> Animate Scene
              </button>

              <button
                type="button"
                onClick={() => setReducedMotion((m) => !m)}
                aria-pressed={reducedMotion}
                className="rounded-xl border border-[#CBD8CB] bg-[#FAFBF9] px-2.5 py-1.5 text-[11px] font-medium text-[#465E52] hover:bg-[#EEF3EC]"
              >
                {reducedMotion ? 'Motion: Off' : 'Motion: On'}
              </button>
            </div>
          </div>

          {viewMode === '2d' ? (
            <EcosystemSVG
              ref={ecosystemRef}
              progress={progress}
              lastPulsePart={lastPulsePart}
              pulseKey={pulseKey}
              reducedMotion={reducedMotion}
            />
          ) : (
            <Ecosystem3D
              ref={ecosystemRef}
              progress={progress}
              reducedMotion={reducedMotion}
            />
          )}

          {/* Honest 5-part progress strip */}
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
            {PART_ORDER.map((part) => {
              const meta = ECOSYSTEM_META[part];
              const done = partCounts.done[part];
              const total = partCounts.totals[part];
              const pct = total ? Math.round((done / total) * 100) : 0;
              return (
                <div
                  key={part}
                  className="rounded-xl border border-[#E4ECE3] bg-[#FAFBF9] px-3 py-2"
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-[#1B3227]">{meta.label}</span>
                    <span className="font-mono-num text-[#52695C]">
                      {done}/{total}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E3EAE2]">
                    <div
                      className="eco-transition h-full rounded-full"
                      style={{ width: `${pct}%`, backgroundColor: meta.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
          )}

        {/* FOCUSED CHAT PAGE */}
        {activeSection === 'chat' && (
          <div id="chat">
            <ChatPanel
              settingMode={settingMode}
              geminiConfigured={geminiConfigured}
              aiChatProvider={aiChatProvider}
              history={history}
              completedActionIds={completedActionIds}
              feedbackByHistoryId={feedbackByHistoryId}
              userMemoryPayload={getUserMemoryPayload}
              memoryCount={Object.keys(feedbackByHistoryId).length + history.filter((h) => h.matched).length}
              signedInEmail={currentUser?.email || null}
              onRateAnswer={handleRateAnswer}
              onAddHistory={handleAddHistory}
              onUpdateHistory={handleUpdateHistory}
              onCompleteAction={handleCompleteAction}
              onOpenVoice={() => setVoiceOpen(true)}
            />
          </div>
        )}

        {/* FOCUSED DAILY ACTIONS PAGE */}
        {activeSection === 'actions' && (
          <div id="actions">
            <ActionsPanel
              settingMode={settingMode}
              concern={concern}
              completedActionIds={completedActionIds}
              onToggleAction={handleToggleAction}
              onChangeSetting={setSettingMode}
              onChangeConcern={setConcern}
            />
          </div>
        )}

        {/* FOCUSED LIVE SESSION DASHBOARD PAGE */}
        {activeSection === 'dashboard' && (
          <div id="dashboard">
            <DashboardPanel
              history={history}
              completedActionIds={completedActionIds}
              ambientMode={ambientMode}
              onChangeAmbientMode={setAmbientMode}
              reducedMotion={reducedMotion}
              customVideoUrl={customVideoUrl}
            />
          </div>
        )}

        {/* FOCUSED CAMERA VISION & IMAGE-TO-VIDEO STUDIO PAGE */}
        {activeSection === 'camera-studio' && (
          <div>
            <CameraVideoStudio
              settingMode={settingMode}
              geminiConfigured={geminiConfigured}
              externalSnapshot={externalSnapshot}
              onClearExternalSnapshot={() => setExternalSnapshot(null)}
              onAddHistory={handleAddHistory}
              onCompleteAction={handleCompleteAction}
              onUseVideoAsBackground={handleUseVideoAsBackground}
            />
          </div>
        )}

        {/* FOCUSED SESSION HISTORY PAGE */}
        {activeSection === 'history' && (
          <div id="history">
            <HistoryPanel history={history} onClearHistory={() => setHistory([])} />
          </div>
        )}
      </main>

      <footer className="mt-10 border-t border-[#DCE5DC] bg-[#F1F5F0] py-6 text-center text-xs text-[#546B5F]">
        <p className="font-medium text-[#2A4236]">
          EcoAssist AI · Built for student hackathons · No login, no database, zero invented savings metrics
        </p>
        <p className="mt-1">
          API keys stay strictly server-side. Offline keyword search and browser voice fallback keep core features usable anywhere.
        </p>
      </footer>
      </div>

      <VoiceModal
        open={voiceOpen}
        settingMode={settingMode}
        geminiConfigured={geminiConfigured}
        onClose={() => setVoiceOpen(false)}
        onAddHistory={handleAddHistory}
      />

      <AuthModal
        open={authOpen}
        currentUser={currentUser}
        savedAccounts={savedAccounts}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        onClose={() => setAuthOpen(false)}
      />
    </div>
  );
}
export default App;
