// The Admin Center's read views: home, the lists of each module, the audit trail and the system status. The buttons that
// change something (`data-adm`, `data-action`) and the filter forms (`data-adm-form`) are answered by the shell.
import type { ReactNode } from 'react';
import { link } from '../shared/format';
import { Action, Empty, Options, Panel, Pill, TextLink, timeLabel } from '../shared/kit';
import { TrashButton } from '../shared/kit';
import { ButtonLink, Icon } from '../shared/ui';
import type { AdminAudit, AdminList, AdminListRow, AdminOverview, AdminResult, AdminSearch, AdminStatus, AdminStatusItem } from '../../shared/types/admin';

export interface AdminCopy {
  /** [view, [title, symbol]] for the views this person may open. */
  views: Array<[string, [string, string]]>; viewTitles: Record<string, [string, string]>; rowActions: Record<string, string>; exportable: string[];
}
export interface AdminProps {
  copy: AdminCopy; isAdmin: boolean; hasActiveSite: boolean; query: string;
  part: { kind: 'home'; data: AdminOverview; results: AdminSearch | null } | { kind: 'list'; view: string; data: AdminList; result: AdminResult | null } |
    { kind: 'audit'; data: AdminAudit } | { kind: 'system'; data: AdminStatus };
}

const admLink = (view: string, extra: Record<string, string> = {}): string => link('admin', { view, ...extra });
const states: Record<AdminStatusItem['state'], [string, string]> = { ok: ['ปกติ', 'green'], attention: ['ต้องดู', 'orange'], unchecked: ['ยังไม่ได้ตรวจ', 'gray'] };

const StatusRows = ({ items }: { items: AdminStatusItem[] }) => <>{items.map((item, index) => <article key={index} className="compact-item">
  <div className="itemtop"><h3>{item.label}</h3><Pill label={states[item.state][0]} color={states[item.state][1]} /></div><p>{item.detail}</p>
  <p className="field-hint">{item.checked_at ? 'ตรวจล่าสุด ' + timeLabel(item.checked_at) : 'ยังไม่มีเวลาตรวจ'}</p></article>)}</>;

function Home({ props, part }: { props: AdminProps; part: Extract<AdminProps['part'], { kind: 'home' }> }) {
  const params = new URLSearchParams(props.query);
  const search = params.get('search') || '';
  const { data, results } = part;
  const attention = data.status?.items.filter((item) => item.state !== 'ok') ?? [];
  return <>
    <form className="adm-search" data-adm-form="search" role="search">
      <label htmlFor="adm-q">{`ค้น${props.isAdmin ? 'สมาชิก ' : ''}ไซต์ ข้อเสนอ โพสต์ และบันทึก`}</label>
      <div className="adm-search-row"><input id="adm-q" name="search" type="search" maxLength={120} defaultValue={search} required />
        <button type="submit" className="btn primary">ค้นหา</button></div></form>
    {results && <Panel title={`ผลค้นหา “${results.q}”`} symbol="filter">{results.groups.length ? results.groups.map((group, index) => <div key={index} className="section-body">
      <h3>{`${group.label} (${group.total})`}</h3>
      <ul>{group.rows.map((row, at) => <li key={at}>{row.href ? <TextLink href={row.href}>{row.title}</TextLink> : row.title}{' '}<span className="field-hint">{row.sub}</span></li>)}</ul>
      {group.section && group.total > group.rows.length ? <TextLink href={admLink(group.section, { q: results.q })}>ดูทั้งหมด</TextLink> : null}</div>) :
      <Empty message="ไม่พบรายการที่ตรงกับคำค้น" />}</Panel>}
    <Panel title="ต้องจัดการตอนนี้" symbol="status-warning" right={<span className="field-hint">{`ตรวจเมื่อ ${timeLabel(data.checked_at)}`}</span>}>
      {data.cards.length ? <div className="adm-cards section-body">{data.cards.map((card) => <a key={card.key} className="adm-card" href={admLink(card.section, { filter: card.filter })} data-card={card.key}>
        <strong className="adm-count">{card.count}</strong><span>{card.label}</span><span className="adm-go">เปิดรายการเพื่อจัดการ</span></a>)}</div> :
        <Empty message="ไม่มีรายการค้างที่ระบบตรวจพบ" />}</Panel>
    <Panel title="งานที่ทำบ่อย" symbol="add"><div className="section-body"><div className="row-actions">{props.isAdmin && <Action name="member" title="เพิ่มสมาชิก" kind="primary" />}
      <ButtonLink href={admLink('sites')}>จัดการไซต์</ButtonLink>{props.isAdmin && <ButtonLink href={admLink('audit')}>ดูประวัติ</ButtonLink>}
      <ButtonLink href={link('overview', { settings: '1' })}>ตั้งค่าทีม</ButtonLink></div></div></Panel>
    {data.status && <Panel title="สถานะระบบ" symbol="status-success" right={<TextLink href={admLink('system')}>ดูทั้งหมด</TextLink>}>
      {attention.length ? <StatusRows items={attention} /> : <Empty message="รายการที่ระบบตรวจได้ปกติทั้งหมด" />}</Panel>}
    <Panel title="การจัดการข้อมูล" symbol="dashboard"><nav className="adm-modules section-body" aria-label="โมดูลของ Admin Center">
      {props.copy.views.map(([view, [label, symbol]]) => <a key={view} className="btn secondary" href={admLink(view)}><Icon name={symbol} />{label}</a>)}
      <a className="btn secondary" href={link('leaderboard')}><Icon name="status-success" />อันดับและกติกาคะแนน</a></nav></Panel>
  </>;
}

const Command = ({ command, label, attrs = {}, kind = 'secondary' }: { command: string; label: string; attrs?: Record<string, string>; kind?: string }) =>
  <button type="button" className={`btn ${kind}`} data-adm={command} {...attrs}>{label}</button>;

function Row({ row, bulk, view, copy }: { row: AdminListRow; bulk: boolean; view: string; copy: AdminCopy }) {
  return <article className="compact-item adm-row" data-row={row.id}><div className="itemtop">
    <h3>{bulk ? <label className="check"><input type="checkbox" data-adm-pick value={row.id} /><span>{row.title}</span></label> : row.title}</h3>
    <div className="badges">{row.badges.map(([text, color], index) => <Pill key={index} label={text} color={color} />)}</div></div>
    <p>{row.sub}</p><div className="row-actions">{row.href && <a className="btn secondary" href={row.href}>เปิดรายการ</a>}
      {(row.links ?? []).map((item, index) => <a key={index} className="btn secondary" href={item.href}>{item.label}</a>)}
      {view === 'members' && <a className="btn secondary" href={admLink('audit', { target: row.id })}>ประวัติสิทธิ์</a>}
      {row.actions.map((name) => <Command key={name} command="act" label={copy.rowActions[name] ?? name} attrs={{ 'data-name': name, 'data-id': row.id }} />)}
      {row.trash && <TrashButton type={row.trash.split(':')[0] ?? ''} id={row.trash.split(':')[1] ?? ''} />}</div></article>;
}

function List({ props, part }: { props: AdminProps; part: Extract<AdminProps['part'], { kind: 'list' }> }) {
  const params = new URLSearchParams(props.query);
  const { view, data, result } = part;
  const { copy } = props;
  const [title, symbol] = copy.viewTitles[view] ?? ['', ''];
  const filtered = [...params.keys()].some((key) => key !== 'view');
  const head: Record<string, ReactNode> = {
    members: <Action name="member" title="เพิ่มสมาชิก" kind="primary" />, sites: <Action name="site" title="เพิ่มไซต์" kind="primary" />,
    periods: <>{props.hasActiveSite && <Action name="period" title="เพิ่มรอบรายงาน" kind="primary" />}<ButtonLink href={link('overview', { settings: '1' })}>สร้างรอบถัดไป</ButtonLink></>,
    proposals: <Action name="proposal" title="เพิ่มข้อเสนอ" kind="primary" />, skills: <Action name="demand" title="เสนอทักษะ" kind="primary" />,
    knowledge: <Action name="knowledge-merge" title="รวมแท็กที่ซ้ำ" />,
  };
  return <>
    {result && <div className="latest-version adm-result" role="status"><p><b>{`บันทึกแล้ว ${result.changed} รายการ`}</b>{` · ${result.label}`}</p>
      <ul>{result.rows.map((row, index) => <li key={index}>{row.href ? <TextLink href={row.href}>{'เปิด ' + row.title}</TextLink> : row.title}</li>)}</ul>
      <TextLink href={admLink('audit')}>ดูในประวัติการเปลี่ยนแปลง</TextLink></div>}
    <form className="adm-filters" data-adm-form="filter" role="search">
      <div className="formgroup"><label htmlFor="adm-list-q">ค้นหา</label><input id="adm-list-q" name="q" type="search" maxLength={120} defaultValue={params.get('q') || ''} /></div>
      {data.filters.map((filter) => <div key={filter.key} className="formgroup"><label htmlFor={`adm-f-${filter.key}`}>{filter.label}</label>
        <select id={`adm-f-${filter.key}`} data-filter={filter.key} defaultValue={params.get(filter.key) || ''}>
          <Options values={filter.options.map((item): [string, string] => [item.value, item.label])} placeholder="ทั้งหมด" /></select></div>)}
      <button type="submit" className="btn secondary">ค้นหา</button>{filtered && <TextLink href={admLink(view)}>ล้างตัวกรอง</TextLink>}</form>
    <Panel title={`${title} · ${data.total} รายการ`} symbol={symbol} right={<div className="row-actions">{head[view]}
      {props.isAdmin && copy.exportable.includes(view) && <Command command="export" label="ส่งออก CSV" attrs={{ 'data-section': view }} />}</div>}>
      {data.bulk.length > 0 && <div className="adm-bulk row-actions"><span className="field-hint">ทำกับรายการที่ติ๊กเลือก:</span>
        {data.bulk.map((name) => <Command key={name} command="bulk" label={(copy.rowActions[name] ?? name) + 'ที่เลือก'} attrs={{ 'data-name': name }} />)}</div>}
      {data.rows.length ? data.rows.map((row) => <Row key={row.id} row={row} bulk={data.bulk.length > 0} view={view} copy={copy} />) :
        <Empty message={filtered ? 'ไม่พบรายการที่ตรงกับตัวกรอง' : 'ยังไม่มีรายการ'} />}</Panel></>;
}

function Audit({ props, part }: { props: AdminProps; part: Extract<AdminProps['part'], { kind: 'audit' }> }) {
  const params = new URLSearchParams(props.query);
  const { data } = part;
  const pick = (key: string, label: string, list: Array<[string, string]>) => <div className="formgroup"><label htmlFor={`adm-a-${key}`}>{label}</label>
    <select id={`adm-a-${key}`} data-filter={key} defaultValue={params.get(key) ?? ''}><option value="">ทั้งหมด</option>{list.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></div>;
  const date = (key: string, label: string) => <div className="formgroup"><label htmlFor={`adm-a-${key}`}>{label}</label><input id={`adm-a-${key}`} type="date" data-filter={key} defaultValue={params.get(key) || ''} /></div>;
  const page = (number: number, label: string) => <TextLink href={link('admin', { ...Object.fromEntries(params), page: String(number) })}>{label}</TextLink>;
  return <>
    <div className="adm-filters">{pick('person', 'คน', data.people.map((row): [string, string] => [row.id, row.display_name]))}
      {pick('module', 'โมดูล', data.modules.map((row): [string, string] => [row.value, row.label]))}{date('from', 'ตั้งแต่')}{date('to', 'ถึง')}
      {[...params.keys()].some((key) => !['view', 'tab'].includes(key)) && <TextLink href={admLink('audit')}>ล้างตัวกรอง</TextLink>}</div>
    <Panel title="รายการล่าสุดก่อน" symbol="info">{data.items.length ? data.items.map((item, index) => <article key={index} className="compact-item">
      <div className="itemtop"><h3>{`${item.action} · ${item.target}`}</h3><div className="badges"><Pill label={item.module_name} />{item.as_admin && <Pill label="ในนามผู้ดูแล" color="blue" />}</div></div>
      <p>{`${item.actor} · ${timeLabel(item.at)}`}</p>
      {item.reason && <p>{`เหตุผล: ${item.reason}`}</p>}
      {item.before && <p className="adm-value">{`ก่อน: ${item.before}`}</p>}{item.after && <p className="adm-value">{`หลัง: ${item.after}`}</p>}
      {item.href && <div className="row-actions"><a className="btn secondary" href={item.href}>เปิดรายการ</a></div>}</article>) : <Empty message="ไม่พบประวัติในช่วงที่เลือก" />}</Panel>
    <div className="row-actions">{data.page > 1 && page(data.page - 1, 'หน้าก่อนหน้า')}{data.has_more && page(data.page + 1, 'หน้าถัดไป')}</div></>;
}

function System({ part }: { part: Extract<AdminProps['part'], { kind: 'system' }> }) {
  const { data } = part;
  return <>
    <Panel title="ผลตรวจ" symbol="status-success" right={<Action name="render" title="ตรวจอีกครั้ง" />}><StatusRows items={data.items} /></Panel>
    <Panel title="รุ่นและสภาพแวดล้อม" symbol="info"><div className="section-body"><p>รุ่นแอป <b>{data.version}</b></p><p>Environment <b>{data.environment}</b></p>
      <p>Secret, Microsoft Entra, DNS และฐานข้อมูล Azure ดูแลโดย DevSecOps หน้านี้บอกเพียงว่าตั้งค่าแล้วหรือยัง ไม่แสดงค่า</p>
      <p>ช่องทางประสานงาน: <b>{data.contact || 'ยังไม่ได้ตั้ง BAAI_SUPPORT_CONTACT'}</b></p>
      <p>งานฐานข้อมูล สำรอง และกู้คืนทั้งระบบ ให้ทำตามขั้นตอนของ DevSecOps</p></div></Panel></>;
}

export function AdminViews(props: AdminProps) {
  const { part } = props;
  if (part.kind === 'home') return <Home props={props} part={part} />;
  if (part.kind === 'list') return <List props={props} part={part} />;
  if (part.kind === 'audit') return <Audit props={props} part={part} />;
  return <System part={part} />;
}
