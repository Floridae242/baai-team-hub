// The unsaved layout of the editor. It lives here, not in a component, because the shell redraws the whole page
// (for example after a card is saved in a form) and the person's changes must survive that.
// Undo and redo walk the layouts (not the preview mode): a run of edits of one kind within a second, such as typing,
// is one step.
import type { PortfolioData, SaveLayoutBody } from '../../shared/types/portfolio';

export interface Draft extends SaveLayoutBody { dirty: boolean; preview: 'desktop' | 'mobile' }

const STEPS = 60;
const GROUP_MS = 1000;
let current: Draft | null = null;
let past: Draft[] = [];
let future: Draft[] = [];
let lastGroup = { key: '', at: 0 };
const listeners = new Set<() => void>();

/** The layout the page was saved with: what a reader sees, and where the editor starts. */
export const savedLayout = (data: PortfolioData): SaveLayoutBody => {
  const { sections, intro, ask_me, skills, scene, accent, frame, focus, cover_mode, cover_file_id, avatar_file_id, audience,
    cover_art, focus_x, focus_y, card_frame, divider, avatar_ring, stickers } = data.profile;
  return { version: data.profile.updated_at, intro, ask_me, skills, scene, accent, frame, focus, cover_mode, cover_file_id, avatar_file_id,
    audience, cover_art, focus_x, focus_y, card_frame, divider, avatar_ring, stickers, sections,
    order: data.cards.map((card) => card.id), hidden: data.cards.filter((card) => card.hidden).map((card) => card.id),
    featured: data.cards.find((card) => card.featured)?.id ?? '' };
};

/** New cards join an unsaved layout at the end, so adding one does not lose the other changes. */
export function openDraft(data: PortfolioData): Draft {
  if (!current) {
    current = { ...savedLayout(data), dirty: false, preview: 'desktop' };
    past = []; future = []; lastGroup = { key: '', at: 0 };
    return current;
  }
  const ids = data.cards.map((card) => card.id);
  current = { ...current, order: [...current.order.filter((id) => ids.includes(id)), ...ids.filter((id) => !current!.order.includes(id))],
    featured: ids.includes(current.featured) ? current.featured : '' };
  return current;
}

const emit = () => listeners.forEach((listener) => listener());
export const readDraft = (): Draft | null => current;
export function writeDraft(next: Draft | null): void {
  if (!next) { past = []; future = []; lastGroup = { key: '', at: 0 }; }
  current = next;
  emit();
}

/** A change the person made. `group` joins quick edits of the same thing into one undo step. */
export function commitDraft(next: Draft, group = '', now = Date.now()): void {
  if (current) {
    const joins = group !== '' && group === lastGroup.key && now - lastGroup.at < GROUP_MS;
    if (!joins) past = [...past, current].slice(-STEPS);
    future = [];
    lastGroup = { key: group, at: now };
  }
  current = { ...next, dirty: true };
  emit();
}

export const canUndo = (): boolean => past.length > 0;
export const canRedo = (): boolean => future.length > 0;
export function undoDraft(): void {
  if (!current || !past.length) return;
  future = [current, ...future];
  current = { ...past[past.length - 1]!, dirty: true, preview: current.preview };
  past = past.slice(0, -1);
  lastGroup = { key: '', at: 0 };
  emit();
}
export function redoDraft(): void {
  if (!current || !future.length) return;
  past = [...past, current];
  current = { ...future[0]!, dirty: true, preview: current.preview };
  future = future.slice(1);
  lastGroup = { key: '', at: 0 };
  emit();
}
/** What the buttons show; changes with every step so the toolbar redraws. */
export const historyKey = (): string => `${past.length}/${future.length}`;

export const isDirty = (): boolean => Boolean(current?.dirty);
export const subscribeDraft = (listener: () => void): (() => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
