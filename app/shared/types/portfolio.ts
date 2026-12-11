// GET /api/portfolio and the bodies of its writes, as the worker sends and reads them.
import type { Optional } from './api';

export type SceneKey = 'office' | 'aar' | 'ctc' | 'ndp';
export type AccentKey = 'violet' | 'mint' | 'peach' | 'rose';
export type FrameKey = 'plain' | 'pixel' | 'double';
export type FocusKey = 'top' | 'center' | 'bottom';
export type ThemeKey = 'honey' | 'midnight' | 'mountain' | 'datalab';
export type AvatarRing = ThemeKey | `${ThemeKey}-deco`;
export type CoverMode = 'scene' | 'image' | 'art';
/** A free sticker on the cover. `x`, `y` (its centre) and `size` (its width) are percentages of the cover. */
export interface Sticker { id: string; art: string; x: number; y: number; size: number; z: number }
/** The Pixel Art look (migration 016). */
export interface PixelLook {
  cover_art: ThemeKey | null; focus_x: number | null; focus_y: number | null; card_frame: ThemeKey | null; divider: ThemeKey | null;
  avatar_ring: AvatarRing | null; stickers: Sticker[];
}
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

interface PortfolioProfileBase {
  intro: string | null; ask_me: string | null; skills: string | null;
  scene: SceneKey; accent: AccentKey; frame: FrameKey; focus: FocusKey; cover_mode: CoverMode;
  cover_file_id: string | null; avatar_file_id: string | null; audience: Audience; updated_at: string | null;
  sections: PortfolioSection[];
}
export type PortfolioProfile = PortfolioProfileBase & PixelLook;

export interface PortfolioPost { id: string; type: string; title: string; published_at: string }

export interface PortfolioData {
  owner: { id: string; display_name: string; role: 'member' | 'lead' | 'admin' };
  can_edit: boolean; profile: PortfolioProfile; posts: PortfolioPost[]; cards: PortfolioCard[];
  /** The badge and frame the owner wears, already checked on the server (earned and still valid). */
  equipped: { badge: { id: string; name: string } | null; frame: { id: string; name: string } | null };
}

/** POST /api/portfolio: the saved layout. `version` is the profile's `updated_at` the editor opened with. */
export interface SaveLayoutBody extends PixelLook {
  version: Optional<string>; intro: string | null; ask_me: string | null; skills: string | null;
  scene: SceneKey; accent: AccentKey; frame: FrameKey; focus: FocusKey; cover_mode: CoverMode;
  cover_file_id: string | null; avatar_file_id: string | null; audience: Audience;
  sections: PortfolioSection[]; order: string[]; hidden: string[]; featured: string;
}
export interface ResetLayoutBody { version: Optional<string> }
