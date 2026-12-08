// The sections of the learning page: my records and the team's, the sharing table, the timeline and the monthly view.
import { bangkokDay, dateLabel, link, longDay, monthTitle } from '../shared/format';
import { Action, Empty, Options, Panel, Pill, TextLink } from '../shared/kit';
import { ButtonLink } from '../shared/ui';
import type { ByType, LearningData, LearningRecord, MonthlyData, SharingData, TimelineData } from '../../shared/types/learning';
import type { KnowledgeType } from '../../shared/types/knowledge';

const typeNames: Array<[KnowledgeType, string]> = [['insight', 'Insight'], ['research', 'Research'], ['poc', 'POC'], ['aar', 'AAR']];
const typeName = (type: string): string => typeNames.find(([key]) => key === type)?.[1] ?? type;

function Record({ record, editable }: { record: LearningRecord; editable: boolean }) {
  return <article className="compact-item">
    <div className="itemtop record-top"><h3>{record.title}</h3><Pill label="สมาชิกแจ้งเอง · ยังไม่ยืนยัน" color="gray" /></div>
    <p>{`${record.issuer} · เรียนจบ ${dateLabel(record.completed_on)}`}</p>
    <div className="row-actions">{record.evidence_url && <a className="textbtn" target="_blank" rel="noopener noreferrer" href={record.evidence_url}>เปิดหลักฐาน</a>}
      {editable && <Action name="learning" title="แก้ไข" id={record.id} />}</div>
  </article>;
}

export function MyLearning({ data }: { data: LearningData }) {
  return <Panel title="พอร์ตของฉัน" symbol="self-assessment">{data.mine.length ? data.mine.map((record) => <Record key={record.id} record={record} editable />) :
    <Empty message="ยังไม่มีรายการ เลือกเพิ่มการเรียนรู้เพื่อเริ่มบันทึก" />}</Panel>;
}

/** Members with nothing recorded share one line, so the list stays short. */
export function TeamLearning({ data, userId }: { data: LearningData; userId: string }) {
  if (!data.team) return null;
  const recorded = data.team.filter((member) => member.records.length);
  const empties = data.team.filter((member) => !member.records.length).map((member) => member.display_name);
  return <Panel title="พอร์ตของทีม" symbol="team">{recorded.map((member) => <article key={member.user_id} className="compact-item">
    <div className="itemtop"><h3>{member.display_name}</h3><Pill label={`${member.records.length} รายการ`} /></div>
    {member.user_id !== userId && <TextLink href={link('learning', { member: member.user_id })}>ดูพอร์ตแบบโชว์เคส</TextLink>}
    {member.records.map((record) => <Record key={record.id} record={record} editable={false} />)}</article>)}
    {empties.length > 0 && <p className="section-body sub">{`ยังไม่ได้บันทึก (${empties.length} คน): ${empties.join(', ')}`}</p>}</Panel>;
}

export function SharingTable({ data }: { data: SharingData }) {
  return <div className="matrixwrap" tabIndex={0} role="region" aria-label="ตารางการแชร์รายคน"><table className="sharing">
    <thead><tr><th scope="col">สมาชิก</th><th scope="col">รวม</th>{typeNames.map(([key, name]) => <th key={key} scope="col">{name}</th>)}</tr></thead>
    <tbody>{data.members.map((row) => <tr key={row.user_id}>
      <th scope="row"><TextLink href={link('knowledge', { author: row.user_id })}>{row.display_name}</TextLink></th>
      <td><strong>{row.total}</strong></td>{typeNames.map(([key]) => <td key={key}>{row.by_type[key]}</td>)}</tr>)}</tbody></table></div>;
}

const counts = (byType: Partial<ByType>): string => typeNames.filter(([key]) => byType[key]).map(([key, name]) => `${name} ${byType[key]}`).join(' · ');

function TopicList({ topics }: { topics: MonthlyData['tags'] }) {
  if (!topics.length) return <Empty message="ยังไม่มีหัวข้อในช่วงนี้" />;
  return <ul className="topic-list">{topics.map((item) => <li key={item.tag}><a href={link('knowledge', { tag: item.tag })}><b>{item.tag}</b>{' '}<span>{counts(item.by_type)}</span></a></li>)}</ul>;
}

export function MonthlySharing({ data }: { data: MonthlyData }) {
  const peak = Math.max(1, ...data.months.flatMap((item) => typeNames.map(([key]) => item.by_type[key])));
  return <>
    <p className="sub">{`นับโพสต์ที่ยังเผยแพร่อยู่ ตามเดือนที่เผยแพร่ (เวลาไทย) ${monthTitle(data.from)} – ${monthTitle(data.to)} เป็นปริมาณการแชร์ ไม่ใช่การนำไปใช้ซ้ำ`}</p>
    <div className="matrixwrap" tabIndex={0} role="region" aria-label="ตารางการแชร์รายเดือน"><table className="stack monthly">
      <thead><tr><th scope="col">เดือน</th>{typeNames.map(([key, name]) => <th key={key} scope="col">{name}</th>)}<th scope="col">รวม</th></tr></thead>
      <tbody>{data.months.map((item) => <tr key={item.month} className={item.total ? undefined : 'no-data'}>
        <th scope="row">{monthTitle(item.month)}{!item.total && <span className="sub"> · ไม่มีข้อมูล</span>}</th>
        {typeNames.map(([key, name]) => {
          const total = item.by_type[key];
          return <td key={key} data-label={name}>{total ? <a href={link('knowledge', { month: item.month, type: key })} aria-label={`${monthTitle(item.month)} ${name} ${total} โพสต์`}>
            <progress max={peak} value={total} /><b>{total}</b></a> : <span className="sub">0</span>}</td>;
        })}<td data-label="รวม"><b>{item.total}</b></td></tr>)}</tbody></table></div>
    <h3>หัวข้อที่แชร์บ่อยในช่วงนี้</h3><p className="sub">หนึ่งโพสต์มีได้หลายแท็ก จึงนับได้ในหลายหัวข้อ</p>
    <TopicList topics={data.tags} />
  </>;
}

interface TimelineItem { date: string; kind: string; tags: string[]; title: string; label: string; url?: string; evidence?: string | null; note?: string }

export function Timeline({ data, query, role, members }: { data: TimelineData; query: string; role: string; members: Array<{ id: string; display_name: string }> }) {
  const params = new URLSearchParams(query);
  const kind = params.get('kind') ?? '';
  const tag = params.get('tag') ?? '';
  const items: TimelineItem[] = [
    ...data.posts.map((post): TimelineItem => ({ date: bangkokDay(post.published_at), kind: post.type, tags: post.tags, title: post.title,
      label: 'แชร์ ' + typeName(post.type), url: link('knowledge', { id: post.id }) })),
    ...data.records.map((record): TimelineItem => ({ date: record.completed_on, kind: 'learning', tags: [], title: record.title,
      label: 'บันทึกการเรียนรู้ · บันทึกด้วยตนเอง ยังไม่ยืนยัน', evidence: record.evidence_url, note: record.issuer })),
  ].sort((a, b) => b.date.localeCompare(a.date));
  const tags = [...new Set(items.flatMap((item) => item.tags))].sort((a, b) => a.localeCompare(b, 'th'));
  const shown = items.filter((item) => (!kind || item.kind === kind) && (!tag || item.tags.includes(tag)));
  const byTopic = params.get('group') === 'topic';
  const keysOf = (item: TimelineItem): string[] => byTopic ? (item.tags.length ? item.tags : ['ไม่ระบุหัวข้อ']) : [item.date.slice(0, 7)];
  const months = [...new Set(shown.flatMap(keysOf))];
  const choose = (id: string, title: string, value: string, choices: Array<[string, string]>, placeholder: string) =>
    <div className="select-control"><label htmlFor={`line-${id}`}>{title}</label>
      <select id={`line-${id}`} data-filter={id} defaultValue={value}><Options values={choices} placeholder={placeholder} /></select></div>;
  return <>
    <div className="cal-filters">
      {role === 'lead' && choose('member', 'สมาชิก', data.member, members.map((member): [string, string] => [member.id, member.display_name]), '')}
      {choose('kind', 'กิจกรรม', kind, [...typeNames, ['learning', 'การเรียนรู้'] as [string, string]], 'ทุกกิจกรรม')}
      {choose('tag', 'หัวข้อ', tag, tags.map((item): [string, string] => [item, item]), 'ทุกหัวข้อ')}
      {choose('group', 'จัดกลุ่มตาม', byTopic ? 'topic' : '', [['topic', 'หัวข้อ']], 'เดือน')}</div>
    {shown.length ? months.map((month) => <section key={month} className="timeline-month"><h3>{byTopic ? month : monthTitle(month)}</h3><ul>
      {shown.filter((item) => keysOf(item).includes(month)).map((item, index) => <li key={index}><b>{longDay(item.date)}</b>{' '}
        <span className="sub">{item.label}{item.note ? ' · ' + item.note : ''}</span>{' '}
        {item.url ? <TextLink href={item.url}>{item.title}</TextLink> : <span>{item.title}</span>}
        {item.evidence && <a className="textbtn" target="_blank" rel="noopener noreferrer" href={item.evidence}>เปิดหลักฐาน</a>}</li>)}</ul></section>) :
      <><Empty message={items.length ? 'ไม่พบกิจกรรมตามตัวกรองนี้' : 'ยังไม่มีกิจกรรมที่บันทึกไว้'} illustrated />
        {items.length > 0 && <div className="empty-action"><ButtonLink href={link('learning', { tab: 'timeline' })}>ล้างตัวกรอง</ButtonLink></div>}</>}
  </>;
}
