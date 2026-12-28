declare module '../../shared/search.js' {
  import type { KnowledgeEntry, SearchMatch } from '../src/types';
  export function tokenize(text: string): string[];
  export function searchKnowledgeBase(
    query: string,
    entries: KnowledgeEntry[]
  ): SearchMatch | null;
  export function buildKBContextSummary(entries: KnowledgeEntry[]): string;
}
