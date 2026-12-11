// The settings that are not "click it on the page": who may open the portfolio, colours, frame, section order and the text fields.
import type { ReactNode } from 'react';
import { Options } from '../shared/ui';
import type { SaveLayoutBody } from '../../shared/types/portfolio';
import { accentNames, entries, focusNames, frameNames, sceneNames, sectionNames } from './names';
import { moveSection, setSectionShown } from './studioOps';

type Choose = (change: Partial<SaveLayoutBody>, group?: string) => void;
const Named = ({ names }: { names: Record<string, string> }) => <Options choices={entries(names).map(([value, title]) => ({ value, title }))} />;

function Pick({ id, title, value, choices, onChange }: { id: string; title: string; value: string; choices: ReactNode; onChange: (value: string) => void }) {
  return <div className="formgroup"><label htmlFor={`pf-${id}`}>{title}</label>
    <select id={`pf-${id}`} data-pf={id} value={value} onChange={(event) => onChange(event.target.value)}>{choices}</select></div>;
}

export function PageSettings({ layout, choose, replace }: { layout: SaveLayoutBody; choose: Choose; replace: (next: SaveLayoutBody) => void }) {
  return <details className="studio-panel"><summary>ตั้งค่าหน้าพอร์ต</summary>
    <Pick id="audience" title="ผู้ชมพอร์ต" value={layout.audience} onChange={(audience) => choose({ audience: audience as SaveLayoutBody['audience'] })}
      choices={<Options choices={[{ value: 'team', title: 'ทุกคนในทีม' }, { value: 'lead', title: 'ฉันและหัวหน้าทีม' }]} />} />
    <p className="field-hint">การ์ดที่ซ่อน บันทึกการเรียนรู้ และการประเมินตนเองไม่แสดงให้เพื่อนร่วมทีม</p>
    <Pick id="cover_mode" title="ภาพปก" value={layout.cover_mode} onChange={(mode) => choose({ cover_mode: mode as SaveLayoutBody['cover_mode'] })}
      choices={<Options choices={[{ value: 'scene', title: 'ฉากจากชุดภาพเดิม' }, { value: 'art', title: 'ภาพปกพิกเซล' }, { value: 'image', title: 'รูปที่อัปโหลด' }]} />} />
    <Pick id="scene" title="ฉาก (ชุดภาพเดิม)" value={layout.scene} onChange={(scene) => choose({ scene: scene as SaveLayoutBody['scene'] })} choices={<Named names={sceneNames} />} />
    <Pick id="focus" title="การครอบภาพ" value={layout.focus} onChange={(focus) => choose({ focus: focus as SaveLayoutBody['focus'], focus_x: null, focus_y: null })} choices={<Named names={focusNames} />} />
    <Pick id="accent" title="สีเน้น" value={layout.accent} onChange={(accent) => choose({ accent: accent as SaveLayoutBody['accent'] })} choices={<Named names={accentNames} />} />
    <Pick id="frame" title="กรอบ" value={layout.frame} onChange={(frame) => choose({ frame: frame as SaveLayoutBody['frame'] })} choices={<Named names={frameNames} />} />
    <h4>ลำดับส่วนบนหน้าพอร์ต</h4>
    <ul className="pf-order">{layout.sections.map((section, index) => <li key={section.key} data-pf-list="sections" data-id={section.key}>
      <label className="check"><input type="checkbox" data-pf-show="sections" data-id={section.key} checked={section.shown}
        onChange={(event) => replace(setSectionShown(layout, section.key, event.target.checked))} />{sectionNames[section.key]}</label>
      <span className="row-actions">
        <button type="button" className="textbtn" aria-label={`เลื่อน ${sectionNames[section.key]} ขึ้น`} disabled={!index}
          onClick={() => replace(moveSection(layout, section.key, index - 1))}>ขึ้น</button>
        <button type="button" className="textbtn" aria-label={`เลื่อน ${sectionNames[section.key]} ลง`} disabled={index >= layout.sections.length - 1}
          onClick={() => replace(moveSection(layout, section.key, index + 1))}>ลง</button></span></li>)}</ul></details>;
}
