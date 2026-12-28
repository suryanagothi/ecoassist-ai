export type Topic =
  | 'water'
  | 'electricity'
  | 'waste'
  | 'recycling'
  | 'climate change';

export type EcosystemPart = 'river' | 'solar' | 'trees' | 'streets' | 'sky';

export type SettingMode = 'home' | 'hostel';

export type SDGCode =
  | 1
  | 2
  | 3
  | 4
  | 5
  | 6
  | 7
  | 8
  | 9
  | 10
  | 11
  | 12
  | 13
  | 14
  | 15
  | 16
  | 17;

export interface KnowledgeEntry {
  id: string;
  topic: Topic;
  question: string;
  keywords: string[];
  answer: string;
  sdgs: SDGCode[];
  ecosystemPart: EcosystemPart;
  actionTitle: string;
  homeAction: string;
  hostelAction: string;
}

export interface SearchMatch {
  entry: KnowledgeEntry;
  score: number;
  matchedTerms: string[];
}

export type AnswerSource =
  | 'gemini-stream'
  | 'groq-stream'
  | 'offline-fallback'
  | 'gemini-live-voice'
  | 'voice-offline-fallback'
  | 'camera-vision';

export interface HistoryItem {
  id: string;
  timestamp: number;
  question: string;
  answer: string;
  matched: boolean;
  entryId?: string;
  topic?: Topic;
  sdgs: SDGCode[];
  ecosystemPart?: EcosystemPart;
  source: AnswerSource;
  latencyMs?: number;
  ttftMs?: number;
  actionTitle?: string;
  suggestedTopics?: Topic[];
  imagePreviewUrl?: string;
  cameraDiagnosis?: CameraAnalysisResult;
}

export interface CameraAnalysisResult {
  issueDetected: string;
  summary: string;
  topic: Topic | 'other';
  severity: 'low' | 'medium' | 'high';
  solutions: string[];
  matchedEntryIds: string[];
  sdgs: SDGCode[];
  ecosystemPart: EcosystemPart;
  confidenceNote: string;
}

export interface ServerHealth {
  ok: boolean;
  geminiConfigured: boolean;
  groqConfigured: boolean;
  chatProvider: 'gemini' | 'groq' | 'offline';
  models: {
    chat: string;
    groqChat?: string;
    vision: string;
    live: string;
    video: string;
  };
  knowledgeBaseCount: number;
}
