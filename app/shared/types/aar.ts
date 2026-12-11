// GET /api/aar-rounds (rounds I take part in) and GET /api/aar-rounds/:id (one board, participants only).
export type AarSection = 'expected' | 'actual' | 'well' | 'improve' | 'next';
/** Only the titles and hints of the five sections change with the format. */
export type AarFormat = 'debrief' | 'working' | 'interview';
/** `unavailable`: the summary was archived or is in the trash. */
export type AarSummaryState = 'none' | 'draft' | 'published' | 'unavailable';

export interface AarRoundRow {
  id: string; title: string; project: string; owner_id: string; owner_name: string; updated_at: string;
  cards: number; summary_state: AarSummaryState;
}
export interface AarRoundList { rounds: AarRoundRow[] }

export interface AarItem {
  id: string; target_id: string; kind: 'file' | 'link' | 'hub'; file_id: string | null; url: string | null; post_id: string | null;
  label: string | null; note: string | null; file_name: string | null; post_title: string | null;
}
export interface AarCard {
  id: string; section: AarSection; body: string; author_id: string; author_name: string;
  owner_id: string | null; owner_name: string | null; due_on: string | null; created_at: string; updated_at: string; items: AarItem[];
}
export interface AarRound {
  id: string; title: string; project: string; format: AarFormat; company: string | null; period: string | null; site: { id: string; site_code: string; name: string } | null;
  technologies: string[]; skills: string[]; updated_at: string; owner_id: string; owner_name: string; is_owner: boolean;
  participants: Array<{ id: string; name: string }>; summary_state: AarSummaryState;
  /** Only when this person may open it: published, or the owner's own draft. */
  post: { id: string; status: 'draft' | 'published' } | null;
  cards: AarCard[];
}
