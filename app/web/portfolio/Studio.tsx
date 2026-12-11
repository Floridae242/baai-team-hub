// Portfolio Studio: the portfolio itself is the editor. Click a piece, change it from the bar and the side panel, and nothing
// reaches the server until "บันทึก". The draft (draft.ts) holds the layout and its undo history.
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { api, ApiError } from '../shared/api';
import { bangkokDay } from '../shared/format';
import type { PortfolioData, SaveLayoutBody, ThemeKey } from '../../shared/types/portfolio';
import { canRedo, canUndo, commitDraft, historyKey, readDraft, redoDraft, subscribeDraft, undoDraft, writeDraft, type Draft } from './draft';
import { ShellButton, Showcase, type PortfolioShell, type StudioView, type TextBlock } from './Showcase';
import { ObjectLibrary, ThemePicker, type LibraryPick } from './StudioLibrary';
import { PageSettings } from './StudioSettings';
import { CommandBar, type Command } from './StudioBar';
import * as ops from './studioOps';

const MAX_IMAGE = 5 * 1024 * 1024;
const DISCARD = 'ออกจากฟอร์มโดยไม่บันทึกข้อมูลที่แก้ไขหรือไม่?';
const TEXT_BLOCKS: TextBlock[] = ['intro', 'skills', 'ask_me'];
const SETTLE_MS = 700;
const STEP = 2;
const BIG_STEP = 10;

export interface EditorProps {
  data: PortfolioData;
  shell: PortfolioShell;
  /** Leaves the Studio for the saved page and says `message`. */
  leave: (message?: string) => void;
  /** Drops the page's data and loads it again; the unsaved layout stays. */
  reload: () => void;
}

const message = (failure: unknown): string => failure instanceof Error ? failure.message : String(failure);
const split = (key: string | null): [string, string] => { const at = (key ?? '').indexOf(':'); return at < 0 ? [key ?? '', ''] : [key!.slice(0, at), key!.slice(at + 1)]; };
const postCardType = (type: string) => type === 'aar' || type === 'poc' ? type : 'learning';

export function Studio({ data, shell, leave, reload }: EditorProps) {
  const draft = useSyncExternalStore(subscribeDraft, readDraft) as Draft;
  useSyncExternalStore(subscribeDraft, historyKey);
  const [selected, setSelected] = useState<string | null>(null);
  const [editingText, setEditingText] = useState<TextBlock | null>(null);
  const [placing, setPlacing] = useState<string | null>(null);
  const [trial, setTrial] = useState<ThemeKey | null>(null);
  const [reading, setReading] = useState(false);
  const [notice, setNotice] = useState<ReactNode>('');
  const [live, setLive] = useState('');
  const [status, setStatus] = useState<'idle' | 'saving' | 'failed'>('idle');
  const [lifting, setLifting] = useState<string | null>(null);
  const [dropAt, setDropAt] = useState<string | null>(null);
  const [settled, setSettled] = useState<string | null>(null);
  const [fromHub, setFromHub] = useState(false);
  const [focusing, setFocusing] = useState(false);
  const [drag, setDrag] = useState<{ id: string; x?: number; y?: number; size?: number } | null>(null);
  const saving = useRef(false);
  const libraryDrag = useRef<string | null>(null);
  const preview = useRef<HTMLDivElement>(null);
  const titles = new Map(data.cards.map((card) => [card.id, card.title]));

  const base: SaveLayoutBody = trial ? ops.applyTheme(draft, trial) : draft;
  const placed: SaveLayoutBody = drag && drag.x !== undefined && drag.y !== undefined ? ops.placeSticker(base, drag.id, drag.x, drag.y) : base;
  const shown: SaveLayoutBody = drag?.size !== undefined ? ops.setStickerSize(placed, drag.id, drag.size) : placed;
  const [kind, id] = split(selected);
  const say = (text: string) => setLive(text);
  const commit = (next: SaveLayoutBody, group = '') => commitDraft({ ...draft, ...next }, group);
  const choose = (change: Partial<SaveLayoutBody>, group = '') => commit({ ...draft, ...change }, group);

  // Escape backs out of the most temporary thing first: a trial theme, the choosing of a spot, the text box, then the selection.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (trial) { setTrial(null); say('ยกเลิกตัวอย่างธีม'); }
      else if (placing) { setPlacing(null); say('ยกเลิกการวางสติกเกอร์'); }
      else if (drag) { setDrag(null); say('ยกเลิกการย้าย'); }
      else if (focusing) setFocusing(false);
      else if (editingText) setEditingText(null);
      else if (selected) setSelected(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [trial, placing, drag, focusing, editingText, selected]);

  const settle = (cardId: string) => { setSettled(cardId); window.setTimeout(() => setSettled((now) => now === cardId ? null : now), SETTLE_MS); };
  const announceCard = (layout: SaveLayoutBody, cardId: string, verb: string) => {
    const { at, of } = ops.positionOf(layout, cardId);
    say(`${verb} “${titles.get(cardId) ?? ''}” ไปลำดับที่ ${at} จาก ${of}`);
  };
  const moveCardTo = (cardId: string, to: number) => {
    const next = ops.moveCard(draft, cardId, to);
    if (next === draft) return;
    commit(next, 'move:' + cardId);
    announceCard(next, cardId, 'ย้าย');
    settle(cardId);
  };
  const pin = (cardId: string) => {
    commit(ops.pinCard(draft, cardId));
    say(cardId ? `ปัก “${titles.get(cardId) ?? ''}” เป็นผลงานเด่นแล้ว` : 'เอาผลงานเด่นออกแล้ว');
    if (cardId) settle(cardId);
  };

  const upload = async (key: 'cover_file_id' | 'avatar_file_id', file: File | undefined) => {
    if (!file) return;
    setNotice('กำลังอัปโหลดรูป…');
    try {
      if (file.size > MAX_IMAGE) throw new Error('รูปใหญ่เกิน 5 MB');
      const result = await api.upload(file);
      if (!result.mime.startsWith('image/')) throw new Error('เลือกไฟล์รูปภาพ');
      commit({ ...draft, [key]: result.id, ...(key === 'cover_file_id' ? { cover_mode: 'image' as const } : {}) });
      setNotice('');
      say(key === 'cover_file_id' ? 'เปลี่ยนภาพปกแล้ว' : 'เปลี่ยนรูปโปรไฟล์แล้ว');
    } catch (failure) {
      setNotice(message(failure));
    }
  };

  const pick = (item: LibraryPick) => {
    if (item.kind === 'sticker') { setPlacing(placing === item.art ? null : item.art); say(placing === item.art ? 'ยกเลิกการวางสติกเกอร์' : 'เลือกตำแหน่งบนภาพปกเพื่อวางสติกเกอร์'); return; }
    if (item.kind === 'cover') commit({ ...draft, cover_mode: 'art', cover_art: item.theme });
    else if (item.kind === 'cardframe') commit({ ...draft, card_frame: item.theme });
    else if (item.kind === 'divider') commit({ ...draft, divider: item.theme });
    else if (item.kind === 'ring') commit(ops.setRing(draft, item.ring));
    say('เปลี่ยนแล้ว ดูผลบนหน้าพอร์ต ถ้าไม่ชอบกดเลิกทำได้');
  };
  const dropSticker = (art: string, x: number, y: number) => {
    const next = ops.addSticker(draft, art, x, y);
    if (!next) { setNotice('วางสติกเกอร์ได้ไม่เกิน 8 ชิ้น ลบอันเดิมก่อน'); return; }
    commit(next);
    setSelected('sticker:' + next.stickers[next.stickers.length - 1]!.id);
    setPlacing(null);
    say('วางสติกเกอร์แล้ว');
  };
  const coverPoint = (clientX: number, clientY: number): [number, number] | null => {
    const rect = preview.current?.querySelector('.pf-cover')?.getBoundingClientRect();
    return rect && rect.width ? [((clientX - rect.left) / rect.width) * 100, ((clientY - rect.top) / rect.height) * 100] : null;
  };
  // Stickers sit on the whole portfolio, so their percentages are of the page, not of the cover.
  const pagePoint = (clientX: number, clientY: number): [number, number] | null => {
    const rect = preview.current?.querySelector('.showcase')?.getBoundingClientRect();
    return rect && rect.width && rect.height ? [((clientX - rect.left) / rect.width) * 100, ((clientY - rect.top) / rect.height) * 100] : null;
  };

  const onClick = (event: React.MouseEvent) => {
    const target = event.target as HTMLElement;
    const spot = target.closest<HTMLElement>('[data-pf-place]');
    if (spot && placing) {
      const rect = spot.getBoundingClientRect();
      const at = pagePoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
      if (at) dropSticker(placing, at[0], at[1]);
      return;
    }
    if (target.closest('button, a, summary, textarea, input, select, [data-action]')) return;
    if (focusing && target.closest('.pf-cover') && !target.closest('[data-pf-obj="sticker"]')) {
      const point = coverPoint(event.clientX, event.clientY);
      if (point) { commit(ops.setFocusPoint(draft, point[0], point[1])); say('ตั้งจุดโฟกัสของภาพปกแล้ว'); }
      return;
    }
    if (target.closest('[data-pf-resize]')) return;
    const piece = target.closest<HTMLElement>('[data-pf-obj]');
    if (!piece) { setSelected(null); setEditingText(null); return; }
    const key = piece.dataset.pfId ? `${piece.dataset.pfObj}:${piece.dataset.pfId}` : piece.dataset.pfObj!;
    if (key === selected && TEXT_BLOCKS.includes(key as TextBlock)) setEditingText(key as TextBlock);
    else { setSelected(key); setEditingText(null); }
  };
  const onKeyDown = (event: React.KeyboardEvent) => {
    const target = event.target as HTMLElement;
    if (!target.dataset.pfObj) return;
    const key = target.dataset.pfId ? `${target.dataset.pfObj}:${target.dataset.pfId}` : target.dataset.pfObj;
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setSelected(key); return; }
    if (key !== selected || !event.key.startsWith('Arrow')) return;
    const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key] ?? [0, 0];
    const step = event.shiftKey ? BIG_STEP : STEP;
    if (kind === 'sticker') { event.preventDefault(); commit(ops.nudgeSticker(draft, id, delta[0]! * step, delta[1]! * step), 'nudge:' + id); }
    else if (kind === 'card') { event.preventDefault(); moveCardTo(id, draft.order.indexOf(id) + (delta[0]! + delta[1]!)); }
    else if (kind === 'section') { event.preventDefault(); commit(ops.moveSection(draft, id, draft.sections.findIndex((section) => section.key === id) + delta[1]! + delta[0]!)); }
  };

  // Drag: a card (desktop) goes to another card's place, or onto the featured place; a sticker from the library goes onto the cover.
  const onDragStart = (event: React.DragEvent) => {
    const target = event.target as HTMLElement;
    const lib = target.closest<HTMLElement>('[data-pf-lib]');
    const card = target.closest<HTMLElement>('[data-pf-obj="card"]');
    if (lib) { libraryDrag.current = lib.dataset.pfLib!; event.dataTransfer.setData('text/plain', 'sticker'); event.dataTransfer.effectAllowed = 'copy'; }
    else if (card) { setLifting(card.dataset.pfId!); setSelected('card:' + card.dataset.pfId); event.dataTransfer.setData('text/plain', 'card'); event.dataTransfer.effectAllowed = 'move'; }
  };
  const onDragOver = (event: React.DragEvent) => {
    const target = event.target as HTMLElement;
    if (libraryDrag.current && target.closest('.showcase')) { event.preventDefault(); return; }
    if (!lifting) return;
    const card = target.closest<HTMLElement>('[data-pf-obj="card"]');
    const featured = target.closest<HTMLElement>('[data-pf-obj="section"][data-pf-id="featured"]');
    const at = card ? card.dataset.pfId! : featured ? 'featured' : null;
    if (at) { event.preventDefault(); if (at !== dropAt) setDropAt(at); } else if (dropAt) setDropAt(null);
  };
  const onDrop = (event: React.DragEvent) => {
    const target = event.target as HTMLElement;
    if (libraryDrag.current) {
      const point = target.closest('.showcase') ? pagePoint(event.clientX, event.clientY) : null;
      if (point) { event.preventDefault(); dropSticker(libraryDrag.current, point[0], point[1]); }
      libraryDrag.current = null;
      return;
    }
    if (!lifting) return;
    event.preventDefault();
    const card = target.closest<HTMLElement>('[data-pf-obj="card"]');
    const featured = target.closest<HTMLElement>('[data-pf-obj="section"][data-pf-id="featured"]');
    if (card && card.dataset.pfId !== lifting) moveCardTo(lifting, draft.order.indexOf(card.dataset.pfId!));
    else if (featured && !card) pin(lifting);
    endDrag();
  };
  const endDrag = () => { setLifting(null); setDropAt(null); libraryDrag.current = null; };

  // Pointer drag of a sticker on the cover (mouse, pen and touch alike); the layout is committed once, on release.
  // The round handle on a chosen sticker: drag it to make the sticker any size from small to large.
  const startResize = (event: React.PointerEvent, stickerId: string) => {
    event.preventDefault();
    const page = preview.current?.querySelector('.showcase')?.getBoundingClientRect();
    const current = draft.stickers.find((item) => item.id === stickerId);
    if (!page || !page.width || !current) return;
    const startX = event.clientX;
    let size = current.size;
    const move = (next: PointerEvent) => { size = current.size + ((next.clientX - startX) / page.width) * 200; setDrag({ id: stickerId, size }); };
    const end = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      if (size !== current.size) { commit(ops.setStickerSize(draft, stickerId, size), 'size:' + stickerId); say('ปรับขนาดสติกเกอร์แล้ว'); }
      setDrag(null);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };

  const onPointerDown = (event: React.PointerEvent) => {
    const handle = (event.target as HTMLElement).closest<HTMLElement>('[data-pf-resize]');
    if (handle && event.button === 0 && !reading) { startResize(event, handle.dataset.pfResize!); return; }
    const sticker = (event.target as HTMLElement).closest<HTMLElement>('[data-pf-obj="sticker"]');
    if (!sticker || event.button !== 0 || reading) return;
    const stickerId = sticker.dataset.pfId!;
    const start = { x: event.clientX, y: event.clientY };
    let moved = false;
    let last: [number, number] | null = null;
    const move = (next: PointerEvent) => {
      if (!moved && Math.hypot(next.clientX - start.x, next.clientY - start.y) < 4) return;
      moved = true;
      last = pagePoint(next.clientX, next.clientY);
      if (last) setDrag({ id: stickerId, x: last[0], y: last[1] });
    };
    const end = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      if (moved && last) { commit(ops.placeSticker(draft, stickerId, last[0], last[1])); say('ย้ายสติกเกอร์แล้ว'); }
      setDrag(null);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };

  const addFromHub = async (post: PortfolioData['posts'][number]) => {
    setNotice('กำลังเพิ่มการ์ด…');
    try {
      await api.post('/api/portfolio-cards', { type: postCardType(post.type), title: post.title, role_text: '', outcome: '', happened_on: bangkokDay(post.published_at),
        evidence: [{ kind: 'hub', post_id: post.id }] });
      setNotice('');
      say(`เพิ่ม “${post.title}” เป็นการ์ดในพอร์ตแล้ว`);
      reload();
    } catch (failure) {
      setNotice(message(failure));
    }
  };

  const layout = (): SaveLayoutBody => { const { dirty, preview: mode, ...body } = draft; void dirty; void mode; return body; };
  const send = async (reset: boolean) => {
    if (saving.current) return;
    if (reset && !window.confirm('คืนค่าสี ฉาก กรอบ ธีม และสติกเกอร์เป็นค่าเริ่มต้นหรือไม่? ผลงานและไฟล์ยังอยู่ครบ')) return;
    saving.current = true;
    setStatus('saving');
    setNotice('');
    try {
      if (reset) await api.post('/api/portfolio/reset', { version: draft.version });
      else await api.post('/api/portfolio', layout());
      writeDraft(null);
      leave(reset ? 'คืนค่าการตกแต่งเริ่มต้นแล้ว' : 'บันทึกการจัดวางพอร์ตแล้ว');
    } catch (failure) {
      saving.current = false;
      setStatus('failed');
      setNotice(<>{message(failure)} ฉบับร่างของคุณยังอยู่ ลองบันทึกอีกครั้งได้{failure instanceof ApiError && failure.status === 409 && <>{' '}
        <button type="button" className="textbtn" data-pf-act="reload" onClick={() => { writeDraft(null); reload(); }}>ใช้ข้อมูลล่าสุด (ทิ้งการแต่งที่ยังไม่บันทึก)</button></>}</>);
    }
  };
  const cancel = () => {
    if (draft.dirty && !window.confirm(DISCARD)) return;
    writeDraft(null);
    leave();
  };

  const studio: StudioView | undefined = reading ? undefined : { selected, editingText, placing: Boolean(placing), lifting, dropAt, settled,
    onText: (key, value) => choose({ [key]: value } as Partial<SaveLayoutBody>, 'text:' + key) };
  const hasLook = Boolean(draft.cover_mode === 'art' && draft.cover_art);
  const statusText = status === 'saving' ? 'กำลังบันทึก…' : status === 'failed' ? 'บันทึกไม่สำเร็จ ฉบับร่างยังอยู่' : draft.dirty ? 'มีการแก้ที่ยังไม่บันทึก' : 'ยังไม่มีการแก้';
  const command: Command = { kind, id, layout: draft, titles, uploads: shell.uploads, editingText, setEditingText, upload,
    moveCardTo, pin, commit, announce: say, select: setSelected, focusing, setFocusing };

  return <div className="pf-studio">
    <div className="studio-top" role="toolbar" aria-label="เครื่องมือ Studio">
      <button type="button" className="btn secondary" data-pf-act="undo" disabled={!canUndo()} onClick={() => { undoDraft(); say('เลิกทำแล้ว'); }}>เลิกทำ</button>
      <button type="button" className="btn secondary" data-pf-act="redo" disabled={!canRedo()} onClick={() => { redoDraft(); say('ทำซ้ำแล้ว'); }}>ทำซ้ำ</button>
      <button type="button" className="btn secondary" data-pf-act="reading" aria-pressed={reading} onClick={() => { setReading(!reading); setSelected(null); }}>{reading ? 'กลับไปแต่ง' : 'ดูตัวอย่าง'}</button>
      <nav className="filter-links" aria-label="ขนาดตัวอย่าง">{([['desktop', 'Desktop'], ['mobile', 'Mobile']] as const).map(([key, title]) =>
        <button key={key} type="button" data-pf-act="preview" data-id={key} aria-pressed={draft.preview === key}
          onClick={() => writeDraft({ ...draft, preview: key })}>{title}</button>)}</nav>
      <span className="studio-status" id="pf-status">{statusText}</span>
      <span className="studio-end"><button type="button" className="btn primary" data-pf-act="save" disabled={status === 'saving'} onClick={() => void send(false)}>บันทึก</button>
        <button type="button" className="btn secondary" data-pf-act="cancel" onClick={cancel}>ยกเลิก</button>
        <button type="button" className="textbtn" data-pf-act="reset" disabled={status === 'saving'} onClick={() => void send(true)}>คืนค่าเริ่มต้น</button></span></div>
    <p className="field-error" id="pf-error" role="alert">{notice}</p>
    <p className="sr-only" role="status" aria-live="polite" id="pf-live">{live}</p>
    <div className="studio-body" onDragStart={onDragStart} onDragEnd={endDrag}>
      <div className="studio-stage">
        {!reading && <CommandBar {...command} />}
        <div ref={preview} className={`pf-frame preview-${draft.preview}${reading ? '' : ' studio-edit'}`} id="pf-preview" onClick={reading ? undefined : onClick}
          onKeyDown={reading ? undefined : onKeyDown} onDragOver={onDragOver} onDrop={onDrop} onPointerDown={onPointerDown}>
          <Showcase data={data} layout={shown} editing shell={shell} studio={studio} /></div></div>
      {!reading && <aside className="studio-side" aria-label="แผงตั้งค่า">
        <ThemePicker trial={trial} current={hasLook ? draft.cover_art : null} onTry={(theme) => { setTrial(theme); say(`ดูตัวอย่างธีม ${theme}`); }}
          onApply={() => { if (trial) { commit(ops.applyTheme(draft, trial)); setTrial(null); say('ใช้ธีมแล้ว'); } }} onRestore={() => { setTrial(null); say('กลับเป็นเดิมแล้ว'); }} />
        <ObjectLibrary stickersLeft={ops.MAX_STICKERS - draft.stickers.length} placing={placing} onPick={pick} />
        <section className="studio-panel"><h3>นำโพสต์จาก Hub เข้าพอร์ต</h3>
          <button type="button" className="btn secondary" aria-expanded={fromHub} data-pf-act="from-hub" onClick={() => setFromHub(!fromHub)}>เลือกจาก Hub</button>
          {fromHub && (data.posts.length ? <ul className="studio-posts">{data.posts.map((post) => {
            const inPortfolio = data.cards.some((card) => card.evidence.some((item) => item.post_id === post.id));
            return <li key={post.id}><span>{post.title}</span>{inPortfolio ? <em className="sub"> มีในพอร์ตแล้ว</em> :
              <button type="button" className="textbtn" data-pf-hub={post.id} onClick={() => void addFromHub(post)}>เพิ่มเป็นการ์ด</button>}</li>;
          })}</ul> : <p className="sub">ยังไม่มีโพสต์ที่เผยแพร่ใน Hub</p>)}</section>
        <PageSettings layout={draft} choose={choose} replace={commit} />
      </aside>}</div></div>;
}
