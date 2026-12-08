// GET /api/portfolio and the bodies of its writes, as the worker sends and reads them.
import type { Optional } from './api';

export type SceneKey = 'office' | 'aar' | 'ctc' | 'ndp';
export type AccentKey = 'violet' | 'mint' | 'peach' | 'rose';
export type FrameKey = 'plain' | 'pixel' | 'double';
export type FocusKey = 'top' | 'center' | 'bottom';
export type CardType = 'project' | 'poc' | 'aar' | 'certificate' | 'learning';
export type SectionKey = 'featured' | 'collection' | 'projects' | 'certificates' | 'learning' | 'timeline';
export type Audience = 'team' | 'lead';

export interface PortfolioSection { key: SectionKey; shown: boolean }

export interface EvidenceRow {
  id: string; target_id: string; kind: 'file' | 'link' | 'hub'; file_id: string | null; url: string | null; post_id: string | null;
  label: string | null; note: string | null; file_name: string | null; mime: string | null; size: number | null;
  post_title: string | null; post_type: string | null; other_refs: number | string;
}

export interface PortfolioCard {
  id: string; type: CardType; title: string; role_text: string | null; outcome: string | null; happened_on: string | null;
  cover_file_id: string | null; featured: number | boolean; hidden: number | boolean; position: number; created_at: string; updated_at: string;
  evidence: EvidenceRow[];
}

export interface PortfolioProfile {
  intro: string | null; ask_me: string | null; skills: string | null;
  scene: SceneKey; accent: AccentKey; frame: FrameKey; focus: FocusKey; cover_mode: 'scene' | 'image';
  cover_file_id: string | null; avatar_file_id: string | null; audience: Audience; updated_at: string | null;
  sections: PortfolioSection[];
}

export interface PortfolioPost { id: string; type: string; title: string; published_at: string }

export interface PortfolioData {
  owner: { id: string; display_name: string; role: 'member' | 'lead' | 'admin' };
  can_edit: boolean; profile: PortfolioProfile; posts: PortfolioPost[]; cards: PortfolioCard[];
}

/** POST /api/portfolio: the saved layout. `version` is the profile's `updated_at` the editor opened with. */
export interface SaveLayoutBody {
  version: Optional<string>; intro: string | null; ask_me: string | null; skills: string | null;
  scene: SceneKey; accent: AccentKey; frame: FrameKey; focus: FocusKey; cover_mode: 'scene' | 'image';
  cover_file_id: string | null; avatar_file_id: string | null; audience: Audience;
  sections: PortfolioSection[]; order: string[]; hidden: string[]; featured: string;
}
export interface ResetLayoutBody { version: Optional<string> }
