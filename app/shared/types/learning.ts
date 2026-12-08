// What the learning page reads: my records and the team's (GET /api/learning), the sharing table, the timeline and the monthly view.
import type { KnowledgeType } from './knowledge';

export interface LearningRecord { id: string; title: string; issuer: string; completed_on: string; evidence_url: string | null; updated_at: string }
export interface LearningData { mine: LearningRecord[]; team?: Array<{ user_id: string; display_name: string; records: LearningRecord[] }> }

export type ByType = Record<KnowledgeType, number>;
export interface SharingData { members: Array<{ user_id: string; display_name: string; total: number; by_type: ByType }> }
export interface MonthlyData {
  from: string; to: string; months: Array<{ month: string; total: number; by_type: ByType }>;
  tags: Array<{ tag: string; by_type: Partial<ByType> }>;
}
export interface TimelineData {
  member: string;
  posts: Array<{ id: string; type: KnowledgeType; title: string; tags: string[]; published_at: string }>;
  records: Array<{ title: string; issuer: string; completed_on: string; evidence_url: string | null }>;
}
