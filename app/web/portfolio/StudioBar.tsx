// The short command bar above the page: it names the chosen piece and offers what can be done to it.
import { useRef, type ReactNode } from 'react';
import type { SaveLayoutBody } from '../../shared/types/portfolio';
import { ShellButton, type TextBlock } from './Showcase';
import { sectionNames } from './names';
import * as ops from './studioOps';

export interface Command {
  kind: string;
  id: string;
  layout: SaveLayoutBody;
  titles: Map<string, string>;
  uploads: boolean;
  editingText: TextBlock | null;
  setEditingText: (block: TextBlock | null) => void;
  upload: (key: 'cover_file_id' | 'avatar_file_id', file: File | undefined) => Promise<void>;
  moveCardTo: (id: string, to: number) => void;
  pin: (id: string) => void;
  commit: (next: SaveLayoutBody, group?: string) => void;
  announce: (text: string) => void;
  select: (key: string | null) => void;
  /** Choosing the focus point of the cover: the next click on the cover sets it. */
  focusing: boolean;
  setFocusing: (on: boolean) => void;
}

const textNames: Record<TextBlock, string> = { intro: 'คำแนะนำตัว', skills: 'ทักษะ', ask_me: 'เรื่องที่ถามฉันได้' };
const Btn = ({ act, children, onClick, disabled, label }: { act: string; children: ReactNode; onClick: () => void; disabled?: boolean; label?: string }) =>
  <button type="button" className="btn secondary" data-pf-cmd={act} disabled={disabled} aria-label={label} onClick={onClick}>{children}</button>;

function Upload({ id, title, uploads, onFile }: { id: string; title: string; uploads: boolean; onFile: (file: File | undefined) => void }) {
  const input = useRef<HTMLInputElement>(null);
  if (!uploads) return <span className="sub">ยังไม่เปิดอัปโหลดรูป ใช้ภาพจากคลังด้านข้างแทนได้</span>;
  return <><Btn act={id} onClick={() => input.current?.click()}>{title}</Btn>
    <input ref={input} type="file" className="sr-only" data-pf-image={id} accept=".png,.jpg,.jpeg,.webp" tabIndex={-1} aria-label={title}
      onChange={(event) => { onFile(event.target.files?.[0]); event.target.value = ''; }} /></>;
}

export function CommandBar(props: Command) {
  const { kind, id, layout, titles, uploads, editingText, setEditingText, upload, moveCardTo, pin, commit, announce, select, focusing, setFocusing } = props;
  let name = 'ยังไม่ได้เลือกอะไร';
  let tools: ReactNode = <span className="sub">คลิกสิ่งที่อยากแก้บนหน้าพอร์ตได้เลย เช่น ภาพปก การ์ด รูปโปรไฟล์ หรือข้อความ</span>;
  if (kind === 'card') {
    const at = layout.order.indexOf(id);
    const hidden = layout.hidden.includes(id);
    name = `การ์ด “${titles.get(id) ?? ''}”`;
    tools = <>
      <Btn act="up" disabled={at <= 0} onClick={() => moveCardTo(id, at - 1)}>เลื่อนขึ้น</Btn>
      <Btn act="down" disabled={at >= layout.order.length - 1} onClick={() => moveCardTo(id, at + 1)}>เลื่อนลง</Btn>
      <Btn act="pin" onClick={() => pin(layout.featured === id ? '' : id)}>{layout.featured === id ? 'เลิกปักผลงานเด่น' : 'ปักผลงานเด่น'}</Btn>
      <Btn act="hide" onClick={() => { commit(ops.setHidden(layout, id, !hidden)); announce(hidden ? 'แสดงการ์ดแล้ว' : 'ซ่อนการ์ดแล้ว'); }}>{hidden ? 'แสดง' : 'ซ่อน'}</Btn>
      <ShellButton name="portfolio-card" title="เปลี่ยนภาพ / แก้ไขการ์ด" id={id} /></>;
  } else if (kind === 'cover') {
    name = 'ภาพปก';
    const at = (dx: number, dy: number) => commit(ops.setFocusPoint(layout, (layout.focus_x ?? 50) + dx, (layout.focus_y ?? 50) + dy), 'focus');
    tools = <><Upload id="cover_file_id" title="เปลี่ยนภาพ" uploads={uploads} onFile={(file) => void upload('cover_file_id', file)} />
      <Btn act="focus" onClick={() => { setFocusing(!focusing); announce(focusing ? 'เลิกตั้งจุดโฟกัส' : 'คลิกบนภาพปกเพื่อตั้งจุดโฟกัส'); }}>{focusing ? 'เสร็จแล้ว' : 'ตั้งจุดโฟกัส'}</Btn>
      {focusing && <><Btn act="focus-left" onClick={() => at(-10, 0)}>โฟกัสซ้าย</Btn><Btn act="focus-right" onClick={() => at(10, 0)}>โฟกัสขวา</Btn>
        <Btn act="focus-up" onClick={() => at(0, -10)}>โฟกัสขึ้น</Btn><Btn act="focus-down" onClick={() => at(0, 10)}>โฟกัสลง</Btn></>}
      <span className="sub">{focusing ? `จุดโฟกัส ${layout.focus_x ?? 50}%, ${layout.focus_y ?? 50}%` : 'เลือกภาพปกพิกเซลได้ที่แผงด้านข้าง'}</span></>;
  } else if (kind === 'avatar') {
    name = 'รูปโปรไฟล์และกรอบ';
    tools = <Upload id="avatar_file_id" title="เปลี่ยนรูป" uploads={uploads} onFile={(file) => void upload('avatar_file_id', file)} />;
  } else if (kind === 'sticker') {
    name = 'สติกเกอร์';
    const step = (dx: number, dy: number) => commit(ops.nudgeSticker(layout, id, dx, dy), 'nudge:' + id);
    tools = <>
      <Btn act="left" label="ย้ายซ้าย" onClick={() => step(-ops.MIN_SIZE / 3, 0)}>ซ้าย</Btn><Btn act="right" label="ย้ายขวา" onClick={() => step(ops.MIN_SIZE / 3, 0)}>ขวา</Btn>
      <Btn act="above" label="ย้ายขึ้น" onClick={() => step(0, -ops.MIN_SIZE / 3)}>ขึ้น</Btn><Btn act="below" label="ย้ายลง" onClick={() => step(0, ops.MIN_SIZE / 3)}>ลง</Btn>
      <Btn act="bigger" onClick={() => commit(ops.resizeSticker(layout, id, 4), 'size:' + id)}>ใหญ่ขึ้น</Btn>
      <Btn act="smaller" onClick={() => commit(ops.resizeSticker(layout, id, -4), 'size:' + id)}>เล็กลง</Btn>
      <Btn act="front" onClick={() => commit(ops.raiseSticker(layout, id))}>เอาไว้ด้านหน้า</Btn>
      <Btn act="remove" onClick={() => { commit(ops.removeSticker(layout, id)); select(null); announce('ลบสติกเกอร์แล้ว'); }}>ลบ</Btn></>;
  } else if (kind === 'intro' || kind === 'skills' || kind === 'ask_me') {
    name = textNames[kind];
    tools = <Btn act="text" onClick={() => setEditingText(editingText === kind ? null : kind)}>{editingText === kind ? 'เสร็จแล้ว' : 'แก้ข้อความ'}</Btn>;
  } else if (kind === 'section') {
    const at = layout.sections.findIndex((section) => section.key === id);
    const shown = layout.sections[at]?.shown ?? true;
    name = `ส่วน ${sectionNames[id as keyof typeof sectionNames] ?? id}`;
    tools = <><Btn act="up" disabled={at <= 0} onClick={() => commit(ops.moveSection(layout, id, at - 1))}>เลื่อนขึ้น</Btn>
      <Btn act="down" disabled={at >= layout.sections.length - 1} onClick={() => commit(ops.moveSection(layout, id, at + 1))}>เลื่อนลง</Btn>
      <Btn act="shown" onClick={() => commit(ops.setSectionShown(layout, id, !shown))}>{shown ? 'ซ่อนส่วนนี้' : 'แสดงส่วนนี้'}</Btn></>;
  }
  return <div className="studio-bar" role="toolbar" aria-label={`คำสั่งสำหรับ ${name}`}><b className="studio-bar-name">{name}</b>{tools}</div>;
}
