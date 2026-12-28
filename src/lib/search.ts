import knowledgeBaseRaw from '../data/knowledgeBase.json';
import type { KnowledgeEntry, SearchMatch } from '../types';
import { searchKnowledgeBase } from '../../shared/search.js';

export const KNOWLEDGE_BASE = knowledgeBaseRaw as KnowledgeEntry[];

export function findLocalMatch(query: string): SearchMatch | null {
  return searchKnowledgeBase(query, KNOWLEDGE_BASE) as SearchMatch | null;
}

export function getEntryById(id: string | undefined): KnowledgeEntry | undefined {
  if (!id) return undefined;
  return KNOWLEDGE_BASE.find((entry) => entry.id === id);
}
