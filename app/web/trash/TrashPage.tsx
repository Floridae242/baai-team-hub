// The trash: filters, then what was deleted with the way to restore it. The filter form and the restore buttons are the
// shell's (`data-trash-filter`, `data-action="trash-restore"`), so searching and restoring work as on the old screen.
import { Empty, Options, Panel, Pill, timeLabel } from '../shared/kit';
import type { TrashData, TrashItem } from '../../shared/types/trash';

export interface TrashPageProps { data: TrashData; scope: 'mine' | 'team'; query: string }

const facts = (item: TrashItem): string => `ลบโดย ${item.deleted_by_name ?? 'ไม่ทราบ'} · ${timeLabel(item.deleted_at)}${item.reason ? ' · เหตุผล: ' + item.reason : ''}`;

function Row({ item }: { item: TrashItem }) {
  return <article className="compact-item trash-row">
    <div className="itemtop"><h3>{item.title}</h3><Pill label={item.type_label} color="blue" /></div>
    <p className="sub">{(item.creator_name ? 'ผู้สร้าง ' + item.creator_name + ' · ' : '') + facts(item)}</p>
    {item.blocked && <p className="field-hint">{item.blocked}</p>}
    <div className="row-actions">{item.can_restore ?
      <button type="button" className="btn primary" data-action="trash-restore" data-id={`${item.type}:${item.id}`}>กู้คืน</button> :
      <span className="field-hint">ผู้ดูแลหรือหัวหน้าทีมเป็นผู้กู้คืน</span>}</div></article>;
}

export function TrashPage({ data, scope, query: queryText }: TrashPageProps) {
  const query = new URLSearchParams(queryText);
  const chosen = (key: string): string => query.get(key) ?? '';
  const pick = (name: string, label: string, items: Array<[string, string]>, any: string) => <div className="formgroup"><label htmlFor={`trash-${name}`}>{label}</label>
    <select id={`trash-${name}`} name={name} defaultValue={chosen(name)}><Options values={items} placeholder={any} /></select></div>;
  const input = (name: string, label: string, type: string) => <div className="formgroup"><label htmlFor={`trash-${name}`}>{label}</label>
    <input id={`trash-${name}`} name={name} type={type} maxLength={120} defaultValue={chosen(name)} /></div>;
  return <>
    <form className="adm-filters" data-trash-filter={scope} role="search">
      {input('q', 'ค้นชื่อรายการ', 'search')}{pick('type', 'ประเภท', data.types.map((item): [string, string] => [item.value, item.label]), 'ทุกประเภท')}
      {scope === 'team' && pick('by', 'ผู้ลบ', data.people.map((item): [string, string] => [item.id, item.display_name]), 'ทุกคน')}
      {input('from', 'ลบตั้งแต่วันที่', 'date')}{input('to', 'ถึงวันที่', 'date')}
      <button type="submit" className="btn secondary">ค้นหา</button></form>
    {scope === 'mine' && <p className="field-hint">{`กู้คืนเองได้ภายใน ${data.days} วันนับจากวันที่ลบ`}</p>}
    <Panel title={`${data.total} รายการ`} symbol="document">{data.items.length ? data.items.map((item) => <Row key={`${item.type}:${item.id}`} item={item} />) :
      <Empty message="ไม่มีรายการในถังขยะ" />}</Panel>
  </>;
}
