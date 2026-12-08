// The unsaved layout of the editor. It lives here, not in a component, because the shell redraws the whole page
// (for example after a card is saved in a form) and the person's changes must survive that.
import type { PortfolioData, SaveLayoutBody } from '../../shared/types/portfolio';

export interface Draft extends SaveLayoutBody { dirty: boolean; preview: 'desktop' | 'mobile' }

let current: Draft | null = null;
const listeners = new Set<() => void>();

const savedLayout = (data: PortfolioData): SaveLayoutBody => {
  const { sections, intro, ask_me, skills, scene, accent, frame, focus, cover_mode, cover_file_id, avatar_file_id, audience } = data.profile;
  return { version: data.profile.updated_at, intro, ask_me, skills, scene, accent, frame, focus, cover_mode, cover_file_id, avatar_file_id,
    audience, sections, order: data.cards.map((card) => card.id), hidden: data.cards.filter((card) => card.hidden).map((card) => card.id),
    featured: data.cards.find((card) => card.featured)?.id ?? '' };
};

/** New cards join an unsaved layout at the end, so adding one does not lose the other changes. */
export function openDraft(data: PortfolioData): Draft {
  if (!current) {
    current = { ...savedLayout(data), dirty: false, preview: 'desktop' };
    return current;
  }
  const ids = data.cards.map((card) => card.id);
  current = { ...current, order: [...current.order.filter((id) => ids.includes(id)), ...ids.filter((id) => !current!.order.includes(id))],
    featured: ids.includes(current.featured) ? current.featured : '' };
  return current;
}

export const readDraft = (): Draft | null => current;
export function writeDraft(next: Draft | null): void {
  current = next;
  listeners.forEach((listener) => listener());
}
export const subscribeDraft = (listener: () => void): (() => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const isDirty = (): boolean => Boolean(current?.dirty);
