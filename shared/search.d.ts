import type { KnowledgeEntry, SearchMatch } from '../src/types';

export function tokenize(text: string): string[];
export function matchConversationalPrompt(
  query: string
): { id: string; answer: string } | null;
export function searchKnowledgeBase(
  query: string,
  entries: KnowledgeEntry[],
  weights?: {
    entryRewards?: Record<string, number>;
    topicRewards?: Record<string, number>;
  } | null
): SearchMatch | null;
export function buildKBContextSummary(entries: KnowledgeEntry[]): string;
