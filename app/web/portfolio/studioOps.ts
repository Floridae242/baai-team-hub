// What a person can do to a portfolio layout in the Studio. Every function returns a new layout and leaves the old one alone,
// so undo is just "the layout before".
import type { AvatarRing, PortfolioSection, SaveLayoutBody, Sticker, ThemeKey } from '../../shared/types/portfolio';

export const MAX_STICKERS = 8;
export const MIN_SIZE = 6;
export const MAX_SIZE = 60;
const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));
const round = (value: number): number => Math.round(value * 10) / 10;

/** Moves `id` to index `to` (clamped). The same layout comes back when nothing would change. */
export function moveInOrder<T extends { id: string }>(items: T[], id: string, to: number): T[] {
  const from = items.findIndex((item) => item.id === id);
  const target = clamp(to, 0, items.length - 1);
  if (from < 0 || from === target) return items;
  const next = [...items];
  next.splice(target, 0, ...next.splice(from, 1));
  return next;
}

export function moveCard(layout: SaveLayoutBody, id: string, to: number): SaveLayoutBody {
  const from = layout.order.indexOf(id);
  const target = clamp(to, 0, layout.order.length - 1);
  if (from < 0 || from === target) return layout;
  const order = [...layout.order];
  order.splice(target, 0, ...order.splice(from, 1));
  return { ...layout, order };
}

/** One card is featured at a time; pinning a hidden card also shows it. */
export const pinCard = (layout: SaveLayoutBody, id: string | ''): SaveLayoutBody =>
  ({ ...layout, featured: id, hidden: layout.hidden.filter((item) => item !== id) });

export function setHidden(layout: SaveLayoutBody, id: string, hide: boolean): SaveLayoutBody {
  const hidden = hide ? [...layout.hidden.filter((item) => item !== id), id] : layout.hidden.filter((item) => item !== id);
  return { ...layout, hidden, featured: hide && layout.featured === id ? '' : layout.featured };
}

export function moveSection(layout: SaveLayoutBody, key: string, to: number): SaveLayoutBody {
  const from = layout.sections.findIndex((section) => section.key === key);
  const target = clamp(to, 0, layout.sections.length - 1);
  if (from < 0 || from === target) return layout;
  const sections: PortfolioSection[] = [...layout.sections];
  sections.splice(target, 0, ...sections.splice(from, 1));
  return { ...layout, sections };
}

export const setSectionShown = (layout: SaveLayoutBody, key: string, shown: boolean): SaveLayoutBody =>
  ({ ...layout, sections: layout.sections.map((section) => section.key === key ? { ...section, shown } : section) });

/** Whole theme: cover, card frame, divider and avatar ring together. Stickers the person placed stay. */
export const applyTheme = (layout: SaveLayoutBody, theme: ThemeKey): SaveLayoutBody =>
  ({ ...layout, cover_mode: 'art', cover_art: theme, card_frame: theme, divider: theme, avatar_ring: theme });

export const newStickerId = (): string => crypto.randomUUID().slice(0, 8);

/** `null` when the cover already holds the most stickers it may. */
export function addSticker(layout: SaveLayoutBody, art: string, x: number, y: number, id = newStickerId()): SaveLayoutBody | null {
  if (layout.stickers.length >= MAX_STICKERS) return null;
  const z = Math.min(50, layout.stickers.reduce((top, sticker) => Math.max(top, sticker.z), 0) + 1);
  return { ...layout, stickers: [...layout.stickers, { id, art, x: round(clamp(x, 0, 100)), y: round(clamp(y, 0, 100)), size: 8, z }] };
}

const patchSticker = (layout: SaveLayoutBody, id: string, change: (sticker: Sticker) => Sticker): SaveLayoutBody =>
  ({ ...layout, stickers: layout.stickers.map((sticker) => sticker.id === id ? change(sticker) : sticker) });

export const placeSticker = (layout: SaveLayoutBody, id: string, x: number, y: number): SaveLayoutBody =>
  patchSticker(layout, id, (sticker) => ({ ...sticker, x: round(clamp(x, 0, 100)), y: round(clamp(y, 0, 100)) }));
export const nudgeSticker = (layout: SaveLayoutBody, id: string, dx: number, dy: number): SaveLayoutBody =>
  patchSticker(layout, id, (sticker) => ({ ...sticker, x: round(clamp(sticker.x + dx, 0, 100)), y: round(clamp(sticker.y + dy, 0, 100)) }));
export const resizeSticker = (layout: SaveLayoutBody, id: string, delta: number): SaveLayoutBody =>
  patchSticker(layout, id, (sticker) => ({ ...sticker, size: round(clamp(sticker.size + delta, MIN_SIZE, MAX_SIZE)) }));
export const setStickerSize = (layout: SaveLayoutBody, id: string, size: number): SaveLayoutBody =>
  patchSticker(layout, id, (sticker) => ({ ...sticker, size: round(clamp(size, MIN_SIZE, MAX_SIZE)) }));
export const raiseSticker = (layout: SaveLayoutBody, id: string): SaveLayoutBody => {
  const top = layout.stickers.reduce((most, sticker) => Math.max(most, sticker.z), 0);
  return patchSticker(layout, id, (sticker) => ({ ...sticker, z: Math.min(50, top + 1) }));
};
export const removeSticker = (layout: SaveLayoutBody, id: string): SaveLayoutBody =>
  ({ ...layout, stickers: layout.stickers.filter((sticker) => sticker.id !== id) });

export const setFocusPoint = (layout: SaveLayoutBody, x: number, y: number): SaveLayoutBody =>
  ({ ...layout, focus_x: Math.round(clamp(x, 0, 100)), focus_y: Math.round(clamp(y, 0, 100)) });
export const setRing = (layout: SaveLayoutBody, ring: AvatarRing | null): SaveLayoutBody => ({ ...layout, avatar_ring: ring });

/** The place of a card among those shown, as people count it: "2 of 5". */
export function positionOf(layout: SaveLayoutBody, id: string): { at: number; of: number } {
  const shown = layout.order.filter((item) => !layout.hidden.includes(item));
  return { at: shown.indexOf(id) + 1, of: shown.length };
}
