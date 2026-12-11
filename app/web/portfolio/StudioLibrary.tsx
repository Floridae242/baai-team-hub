// The side panel of the Studio: whole themes (preview before applying) and the object library ("เพิ่มของแต่ง").
import { useState } from 'react';
import type { AvatarRing, ThemeKey } from '../../shared/types/portfolio';
import { artPieces, artUrl, themeKeys, themes, type ArtKind } from './art';

export type LibraryPick = { kind: 'cover' | 'cardframe' | 'divider'; theme: ThemeKey } | { kind: 'ring'; ring: AvatarRing } | { kind: 'sticker'; art: string };

const kinds: Array<{ key: ArtKind | 'ring-all'; title: string }> = [
  { key: 'sticker', title: 'สติกเกอร์' }, { key: 'cover', title: 'ภาพปก' }, { key: 'cardframe', title: 'กรอบการ์ด' },
  { key: 'divider', title: 'เส้นคั่น' }, { key: 'ring-all', title: 'กรอบรูปโปรไฟล์' },
];

export function pickOf(kind: ArtKind, id: string, theme: ThemeKey): LibraryPick {
  if (kind === 'sticker') return { kind: 'sticker', art: id };
  if (kind === 'ring') return { kind: 'ring', ring: theme };
  if (kind === 'ring-deco') return { kind: 'ring', ring: `${theme}-deco` };
  return { kind, theme };
}

interface ThemesProps { trial: ThemeKey | null; current: ThemeKey | null; onTry: (theme: ThemeKey) => void; onApply: () => void; onRestore: () => void }

export function ThemePicker({ trial, current, onTry, onApply, onRestore }: ThemesProps) {
  return <section className="studio-panel" aria-labelledby="studio-themes"><h3 id="studio-themes">ชุดธีมทั้งหน้า</h3>
    <ul className="studio-themes">{themeKeys.map((key) => <li key={key}>
      <button type="button" data-pf-theme={key} aria-pressed={trial === key} className={trial === key ? 'is-trial' : current === key ? 'is-current' : ''}
        onClick={() => onTry(key)}><img src={artUrl(`cover-${key}`)} alt="" loading="lazy" />
        <span><b>{themes[key].name}</b>{current === key && trial === null ? <em> ใช้อยู่</em> : null}</span></button></li>)}</ul>
    {trial && <div className="studio-trial" role="group" aria-label={`ตัวอย่างธีม ${themes[trial].name}`}>
      <p>กำลังดูตัวอย่าง “{themes[trial].name}” ยังไม่ได้ใช้จริง</p>
      <div className="row-actions"><button type="button" className="btn primary" data-pf-act="theme-apply" onClick={onApply}>ใช้ชุดนี้</button>
        <button type="button" className="btn secondary" data-pf-act="theme-restore" onClick={onRestore}>กลับเป็นเดิม</button></div></div>}
    <p className="field-hint">เลือกทั้งชุด หรือเลือกทีละชิ้นจาก “เพิ่มของแต่ง” ด้านล่างได้</p></section>;
}

interface LibraryProps { stickersLeft: number; placing: string | null; onPick: (pick: LibraryPick) => void }

export function ObjectLibrary({ stickersLeft, placing, onPick }: LibraryProps) {
  const [kind, setKind] = useState<ArtKind | 'ring-all'>('sticker');
  const [theme, setTheme] = useState<ThemeKey>('honey');
  const pieces = artPieces.filter((piece) => piece.theme === theme && (kind === 'ring-all' ? piece.kind === 'ring' || piece.kind === 'ring-deco' : piece.kind === kind));
  return <section className="studio-panel" aria-labelledby="studio-library"><h3 id="studio-library">เพิ่มของแต่ง</h3>
    <div className="studio-chips" role="group" aria-label="ประเภทของแต่ง">{kinds.map((item) =>
      <button key={item.key} type="button" aria-pressed={kind === item.key} onClick={() => setKind(item.key)}>{item.title}</button>)}</div>
    <div className="studio-chips" role="group" aria-label="ธีมของชิ้นงาน">{themeKeys.map((key) =>
      <button key={key} type="button" aria-pressed={theme === key} onClick={() => setTheme(key)}>{themes[key].name}</button>)}</div>
    {kind === 'sticker' && <p className="field-hint">{stickersLeft > 0 ? `วางได้อีก ${stickersLeft} ชิ้น · ลากไปวางบนภาพปก หรือแตะแล้วเลือกตำแหน่ง` : 'วางสติกเกอร์ครบ 8 ชิ้นแล้ว ลบอันเดิมก่อนจึงเพิ่มได้'}</p>}
    <ul className="studio-art">{pieces.map((piece) => {
      const pick = pickOf(piece.kind, piece.id, piece.theme);
      const sticker = piece.kind === 'sticker';
      const off = sticker && stickersLeft <= 0;
      // The picture, not the button, is what is dragged: a browser does not start a drag from inside a button.
      return <li key={piece.id} data-pf-lib={piece.id} className={`${sticker && placing === piece.id ? 'is-on' : ''}${off ? ' is-off' : ''}`}
        onClick={() => { if (!off) onPick(pick); }}>
        <img src={artUrl(piece.file)} alt="" loading="lazy" draggable={sticker && !off} />
        <button type="button" aria-pressed={sticker && placing === piece.id} disabled={off} data-pf-pick={piece.id}>{piece.label}</button></li>;
    })}</ul></section>;
}
