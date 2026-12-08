// The "แต่งพอร์ต" editor. Changes stay in the draft until saved; the preview is the showcase drawn from it.
import { useRef, useState, useSyncExternalStore, type DragEvent, type ReactNode } from 'react';
import { Options } from '../shared/ui';
import { api, ApiError } from '../shared/api';
import type { PortfolioData, PortfolioSection, SaveLayoutBody } from '../../shared/types/portfolio';
import { readDraft, subscribeDraft, writeDraft, type Draft } from './draft';
import { accentNames, entries, focusNames, frameNames, sceneNames, sectionNames } from './names';
import { ShellButton, Showcase, type PortfolioShell } from './Showcase';

const MAX_IMAGE = 5 * 1024 * 1024;
const DISCARD = 'ออกจากฟอร์มโดยไม่บันทึกข้อมูลที่แก้ไขหรือไม่?';
type TextKey = 'intro' | 'skills' | 'ask_me';
type ImageKey = 'avatar_file_id' | 'cover_file_id';
type SelectKey = 'cover_mode' | 'scene' | 'focus' | 'accent' | 'frame' | 'audience' | 'featured';
type ListKey = 'order' | 'sections';

export interface EditorProps {
  data: PortfolioData;
  shell: PortfolioShell;
  /** Leaves the editor for the saved page and says `message`. */
  leave: (message?: string) => void;
  /** Drops the draft and loads the page again. */
  reload: () => void;
}

const Select = ({ id, title, choices, value, onChange }: { id: SelectKey; title: string; choices: ReactNode; value: string; onChange: (value: string) => void }) =>
  <div className="formgroup"><label htmlFor={`pf-${id}`}>{title}</label>
    <select id={`pf-${id}`} data-pf={id} value={value} onChange={(event) => onChange(event.target.value)}>{choices}</select></div>;

const Text = ({ id, title, max, hint = '', value, onChange }: { id: TextKey; title: string; max: number; hint?: string; value: string | null; onChange: (value: string) => void }) =>
  <div className="formgroup"><label htmlFor={`pf-${id}`}>{title}</label>
    <textarea id={`pf-${id}`} data-pf={id} maxLength={max} rows={2} placeholder={hint} value={value ?? ''} onChange={(event) => onChange(event.target.value)} /></div>;

const Named = ({ names }: { names: Record<string, string> }) =>
  <Options choices={entries(names).map(([value, title]) => ({ value, title }))} />;

interface RowProps {
  list: ListKey; id: string; title: string; shown: boolean; index: number; total: number; extra?: ReactNode;
  onShow: (checked: boolean) => void; onMove: (to: number) => void; onDrop: (event: DragEvent) => void; onDragStart: () => void;
}

function Row({ list, id, title, shown, index, total, extra, onShow, onMove, onDrop, onDragStart }: RowProps) {
  return <li draggable data-pf-list={list} data-id={id} onDragStart={onDragStart} onDragOver={(event) => event.preventDefault()} onDrop={onDrop}>
    <label className="check"><input type="checkbox" data-pf-show={list} data-id={id} checked={shown} onChange={(event) => onShow(event.target.checked)} />{title}</label>
    <span className="row-actions">
      <button type="button" className="textbtn" data-pf-act="up" data-list={list} data-id={id} aria-label={`เลื่อน ${title} ขึ้น`} disabled={!index}
        onClick={() => onMove(index - 1)}>ขึ้น</button>
      <button type="button" className="textbtn" data-pf-act="down" data-list={list} data-id={id} aria-label={`เลื่อน ${title} ลง`}
        disabled={index >= total - 1} onClick={() => onMove(index + 1)}>ลง</button>{extra}</span></li>;
}

const message = (failure: unknown): string => failure instanceof Error ? failure.message : String(failure);

export function Editor({ data, shell, leave, reload }: EditorProps) {
  const draft = useSyncExternalStore(subscribeDraft, readDraft) as Draft;
  const [notice, setNotice] = useState<ReactNode>('');
  const [busy, setBusy] = useState(false);
  const dragged = useRef<{ list: string; id: string } | null>(null);
  const titles = new Map(data.cards.map((card) => [card.id, card.title]));
  const change = (next: Partial<Draft>) => writeDraft({ ...draft, ...next, dirty: true });
  const keyOf = (item: string | PortfolioSection) => typeof item === 'string' ? item : item.key;
  const indexOf = (list: ListKey, id: string) => (draft[list] as Array<string | PortfolioSection>).findIndex((item) => keyOf(item) === id);
  const move = (list: ListKey, from: number, to: number) => {
    const items = [...draft[list]] as Array<string | PortfolioSection>;
    if (from < 0 || to < 0 || to >= items.length) return;
    items.splice(to, 0, ...items.splice(from, 1));
    change({ [list]: items } as Partial<Draft>);
  };
  const rowProps = (list: ListKey, id: string) => ({
    list, id, onMove: (to: number) => move(list, indexOf(list, id), to),
    onDragStart: () => { dragged.current = { list, id }; },
    onDrop: (event: DragEvent) => {
      const from = dragged.current;
      if (!from || from.list !== list) return;
      event.preventDefault();
      move(list, indexOf(list, from.id), indexOf(list, id));
      dragged.current = null;
    },
  });
  const choose = (key: SelectKey) => (value: string) => change({ [key]: value } as Partial<Draft>);

  const upload = async (key: ImageKey, file: File | undefined) => {
    if (!file) return;
    setNotice('กำลังอัปโหลดรูป…');
    try {
      if (file.size > MAX_IMAGE) throw new Error('รูปใหญ่เกิน 5 MB');
      const result = await api.upload(file);
      if (!result.mime.startsWith('image/')) throw new Error('เลือกไฟล์รูปภาพ');
      change({ [key]: result.id, ...(key === 'cover_file_id' ? { cover_mode: 'image' as const } : {}) });
      setNotice('');
    } catch (failure) {
      setNotice(message(failure));
    }
  };
  const image = (id: ImageKey, title: string) => <div className="formgroup">{shell.uploads ? <>
    <label htmlFor={`pf-file-${id}`}>{title} <span className="sub">PNG, JPG, WEBP ไม่เกิน 5 MB</span></label>
    <input type="file" id={`pf-file-${id}`} data-pf-image={id} accept=".png,.jpg,.jpeg,.webp"
      onChange={(event) => { void upload(id, event.target.files?.[0]); event.target.value = ''; }} /></> :
    <><p><b>{title}</b></p><p className="uploads-off">ยังไม่ได้เปิดใช้การอัปโหลดไฟล์ ใช้ภาพฉากของ Hub แทนได้</p></>}
    {draft[id] && <button type="button" className="textbtn" data-pf-act="clear-image" data-id={id}
      onClick={() => change({ [id]: null, ...(id === 'cover_file_id' ? { cover_mode: 'scene' as const } : {}) })}>เอารูปออก</button>}</div>;

  const layout = (): SaveLayoutBody => {
    const { dirty, preview, ...saved } = draft;
    void dirty; void preview;
    return saved;
  };
  const send = async (reset: boolean) => {
    if (reset && !window.confirm('คืนค่าสี ฉาก กรอบ และการเรียงส่วนเป็นค่าเริ่มต้นหรือไม่? ผลงานและไฟล์ยังอยู่ครบ')) return;
    setBusy(true);
    setNotice('');
    try {
      if (reset) await api.post('/api/portfolio/reset', { version: draft.version });
      else await api.post('/api/portfolio', layout());
      writeDraft(null);
      leave(reset ? 'คืนค่าการตกแต่งเริ่มต้นแล้ว' : 'บันทึกการจัดวางพอร์ตแล้ว');
    } catch (failure) {
      setBusy(false);
      setNotice(<>{message(failure)}{failure instanceof ApiError && failure.status === 409 && <>{' '}
        <button type="button" className="textbtn" data-pf-act="reload" onClick={() => { writeDraft(null); reload(); }}>ใช้ข้อมูลล่าสุด (ทิ้งการแต่งที่ยังไม่บันทึก)</button></>}</>);
    }
  };
  const cancel = () => {
    if (draft.dirty && !window.confirm(DISCARD)) return;
    writeDraft(null);
    leave();
  };

  return <div className="pf-editor"><div className="pf-controls" aria-label="ตัวแต่งพอร์ต">
    <div className="pf-save row-actions"><button type="button" className="btn primary" data-pf-act="save" disabled={busy} onClick={() => void send(false)}>บันทึกการจัดวาง</button>
      <button type="button" className="btn secondary" data-pf-act="cancel" onClick={cancel}>ยกเลิก</button>
      <button type="button" className="textbtn" data-pf-act="reset" disabled={busy} onClick={() => void send(true)}>คืนค่าการตกแต่งเริ่มต้น</button></div>
    <p className="field-error" id="pf-error" role="alert">{notice}</p>
    <p className="field-hint">การตกแต่งยังไม่มีผลจนกว่าจะบันทึก ส่วนการเพิ่มหรือแก้ผลงานบันทึกทันที คืนค่าเริ่มต้นไม่ลบผลงาน ไฟล์ หรือบันทึกการเรียนรู้</p>
    <details open><summary>ภาพและสี</summary>{image('avatar_file_id', 'รูปโปรไฟล์')}
      <Select id="cover_mode" title="ภาพปก" value={draft.cover_mode} onChange={choose('cover_mode')}
        choices={<Options choices={[{ value: 'scene', title: 'ฉากจากชุดภาพ' }, { value: 'image', title: 'รูปที่อัปโหลด' }]} />} />
      {image('cover_file_id', 'อัปโหลดภาพปก')}
      <Select id="scene" title="ฉาก" value={draft.scene} onChange={choose('scene')} choices={<Named names={sceneNames} />} />
      <Select id="focus" title="ตำแหน่งการครอบภาพ" value={draft.focus} onChange={choose('focus')} choices={<Named names={focusNames} />} />
      <Select id="accent" title="สีเน้น" value={draft.accent} onChange={choose('accent')} choices={<Named names={accentNames} />} />
      <Select id="frame" title="กรอบ" value={draft.frame} onChange={choose('frame')} choices={<Named names={frameNames} />} /></details>
    <details open><summary>ใครเปิดพอร์ตได้</summary>
      <Select id="audience" title="ผู้ชมพอร์ต" value={draft.audience} onChange={choose('audience')}
        choices={<Options choices={[{ value: 'team', title: 'ทุกคนในทีม' }, { value: 'lead', title: 'ฉันและหัวหน้าทีม' }]} />} />
      <p className="field-hint">การ์ดที่ซ่อน บันทึกการเรียนรู้ และการประเมินตนเองไม่แสดงให้เพื่อนร่วมทีม</p></details>
    <details open><summary>แนะนำตัว</summary>
      <Text id="intro" title="คำแนะนำตัว" max={500} value={draft.intro} onChange={(value) => change({ intro: value })} />
      <Text id="skills" title="ทักษะที่อยากโชว์" max={300} hint="คั่นด้วยจุลภาค" value={draft.skills} onChange={(value) => change({ skills: value })} />
      <Text id="ask_me" title="เรื่องที่ถามฉันได้" max={300} value={draft.ask_me} onChange={(value) => change({ ask_me: value })} /></details>
    <details open><summary>ผลงาน ({draft.order.length})</summary>
      <Select id="featured" title="ผลงานเด่น" value={draft.featured} onChange={choose('featured')}
        choices={<Options placeholder="ไม่เลือก" choices={draft.order.map((id) => ({ value: id, title: titles.get(id) ?? '' }))} />} />
      <ul className="pf-order">{draft.order.map((id, index) => <Row key={id} {...rowProps('order', id)} title={titles.get(id) ?? ''}
        shown={!draft.hidden.includes(id)} index={index} total={draft.order.length}
        onShow={(checked) => change({ hidden: checked ? draft.hidden.filter((item) => item !== id) : [...draft.hidden, id] })}
        extra={<ShellButton name="portfolio-card" title="แก้ไข" id={id} />} />)}</ul>
      <ShellButton name="portfolio-card" title="+ เพิ่มผลงาน" /></details>
    <details><summary>ส่วนบนหน้าพอร์ต</summary><ul className="pf-order">{draft.sections.map((section, index) =>
      <Row key={section.key} {...rowProps('sections', section.key)} title={sectionNames[section.key]} shown={section.shown} index={index}
        total={draft.sections.length}
        onShow={(checked) => change({ sections: draft.sections.map((item) => item.key === section.key ? { ...item, shown: checked } : item) })} />)}</ul></details>
  </div>
  <div className="pf-preview"><nav className="filter-links" aria-label="ตัวอย่าง">{([['desktop', 'Desktop'], ['mobile', 'Mobile']] as const).map(([key, title]) =>
    <button key={key} type="button" data-pf-act="preview" data-id={key} aria-pressed={draft.preview === key}
      onClick={() => writeDraft({ ...draft, preview: key })}>{title}</button>)}</nav>
    <div className={`pf-frame preview-${draft.preview}`} id="pf-preview"><Showcase data={data} layout={draft} editing shell={shell} /></div></div></div>;
}
