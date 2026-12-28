import type { HistoryItem, Topic } from '../types';

export interface UserAccount {
  email: string;
  name: string;
  signedInAt: number;
}

export type FeedbackValue = 1 | -1;

export interface UserMemoryState {
  history: HistoryItem[];
  completedActionIds: string[];
  feedbackByHistoryId: Record<string, FeedbackValue>;
  entryRewards: Record<string, number>;
  topicRewards: Record<string, number>;
}

const ACCOUNTS_KEY = 'ecoassist_accounts_v1';
const ACTIVE_EMAIL_KEY = 'ecoassist_active_email_v1';
const MEMORY_PREFIX = 'ecoassist_memory_v1_';

export function isValidGmail(email: string): boolean {
  return /^[a-zA-Z0-9._%+-]+@(gmail\.com|googlemail\.com)$/i.test(email.trim());
}

export function deriveNameFromEmail(email: string): string {
  const local = email.split('@')[0] || 'Student';
  return local
    .replace(/[._-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

export function loadAccounts(): UserAccount[] {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    return raw ? (JSON.parse(raw) as UserAccount[]) : [];
  } catch {
    return [];
  }
}

export function saveAccount(account: UserAccount): UserAccount[] {
  const existing = loadAccounts().filter(
    (a) => a.email.toLowerCase() !== account.email.toLowerCase()
  );
  const next = [account, ...existing].slice(0, 8);
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(next));
    localStorage.setItem(ACTIVE_EMAIL_KEY, account.email.toLowerCase());
  } catch {
    // ignore storage quota errors
  }
  return next;
}

export function loadActiveEmail(): string | null {
  try {
    return localStorage.getItem(ACTIVE_EMAIL_KEY);
  } catch {
    return null;
  }
}

export function clearActiveEmail(): void {
  try {
    localStorage.removeItem(ACTIVE_EMAIL_KEY);
  } catch {
    // ignore
  }
}

export function emptyMemoryState(): UserMemoryState {
  return {
    history: [],
    completedActionIds: [],
    feedbackByHistoryId: {},
    entryRewards: {},
    topicRewards: {},
  };
}

export function loadUserMemory(email: string | null): UserMemoryState {
  if (!email) return emptyMemoryState();
  try {
    const raw = localStorage.getItem(MEMORY_PREFIX + email.toLowerCase());
    if (!raw) return emptyMemoryState();
    const parsed = JSON.parse(raw) as Partial<UserMemoryState>;
    return {
      history: Array.isArray(parsed.history) ? parsed.history : [],
      completedActionIds: Array.isArray(parsed.completedActionIds)
        ? parsed.completedActionIds
        : [],
      feedbackByHistoryId: parsed.feedbackByHistoryId || {},
      entryRewards: parsed.entryRewards || {},
      topicRewards: parsed.topicRewards || {},
    };
  } catch {
    return emptyMemoryState();
  }
}

export function saveUserMemory(email: string | null, state: UserMemoryState): void {
  if (!email) return;
  try {
    localStorage.setItem(MEMORY_PREFIX + email.toLowerCase(), JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

/**
 * Selects the most relevant prior Q&A turns + learned preference weights
 * for contextual reinforcement-style adaptation.
 */
export function buildMemoryContextPayload(
  question: string,
  memory: UserMemoryState
): {
  recentTurns: { question: string; answer: string; topic?: Topic; reward?: number }[];
  likedTopics: string[];
  dislikedEntryIds: string[];
} {
  const qWords = new Set(
    question
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3)
  );

  const scoredTurns = memory.history
    .filter((h) => h.answer && h.source !== 'camera-vision')
    .map((h) => {
      let overlap = 0;
      const hLower = `${h.question} ${h.topic || ''}`.toLowerCase();
      qWords.forEach((w) => {
        if (hLower.includes(w)) overlap += 2;
      });
      const reward = memory.feedbackByHistoryId[h.id] || 0;
      return { item: h, score: overlap + reward * 1.5, reward };
    })
    .sort((a, b) => b.score - a.score || b.item.timestamp - a.item.timestamp)
    .slice(0, 4)
    .map(({ item, reward }) => ({
      question: item.question.slice(0, 180),
      answer: item.answer.slice(0, 260),
      topic: item.topic,
      reward,
    }));

  const likedTopics = Object.entries(memory.topicRewards)
    .filter(([, score]) => score > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([topic]) => topic)
    .slice(0, 4);

  const dislikedEntryIds = Object.entries(memory.entryRewards)
    .filter(([, score]) => score < 0)
    .map(([id]) => id)
    .slice(0, 6);

  return { recentTurns: scoredTurns, likedTopics, dislikedEntryIds };
}
