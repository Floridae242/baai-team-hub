// Skills the team needs and the self-assessment: the list, one topic, and (for leads and admins) readiness by period.
import type { ReactNode } from 'react';
import { addDays, dateLabel, link, today } from '../shared/format';
import { shellLabels } from '../shared/shell';
import {
  Action, Badge, Description, Empty, EvidenceSlot, ExternalLink, FilterLinks, Heading, LoadingBlock, Options, PageTabs, Panel, Pill,
  SearchableRows, SearchBox, TextLink, TopicSlot, TrashButton, TrashSlot, isManager, range, siteOptions, validDay,
  SourceRequests,
} from '../shared/kit';
import { ButtonLink } from '../shared/ui';
import type { SkillDemandRow, SkillsState } from '../../shared/types/skills';

export interface SkillsPageProps {
  state: SkillsState;
  query: string;
}

const demandSite = (item: SkillDemandRow): string => item.site_name ?? 'ไม่ระบุไซต์';
const Stage = ({ item }: { item: SkillDemandRow }) => item.confirmed_at ? <Pill label="ยืนยันแล้ว" color="green" symbol="status-success" /> :
  <Pill label="เสนอแล้ว" color="orange" symbol="status-pending" />;

export function Summary({ item, listing, teamSize }: { item: SkillDemandRow; listing: URLSearchParams | null; teamSize: number }) {
  const context = new URLSearchParams(listing ?? undefined);
  context.set('id', item.id);
  const response = item.my_level === null ? 'ยังไม่ประเมิน' : `ระดับ ${item.my_level}`;
  const search = listing ? [item.title, item.site_name, item.description].filter(Boolean).join(' ') : null;
  return <article className="compact-item" {...(search !== null ? { 'data-search-text': search } : {})}>
    <div className="itemtop"><h3>{item.title}</h3><div className="badges">
      <Stage item={item} /><Badge group="priority" value={item.priority} />{item.status === 'closed' && <Pill label="ปิดแล้ว" />}</div></div>
    <p>{`${demandSite(item)} · ${item.confirmed_at ? 'ช่วงยืนยัน' : 'ช่วงที่คาดว่าจะใช้'} ${range(item)}`}</p>
    <div className="itemfoot"><span><Pill label={response} color={item.my_level === null ? 'gray' : 'green'} symbol={item.my_level === null ? 'status-pending' : ''} />
      {' '}<span>{`ทีมตอบ ${item.answered}/${teamSize} คน`}</span></span>
      <TextLink href={link('skills', context)} keepSearch={Boolean(listing)}>เปิดหัวข้อ</TextLink></div>
  </article>;
}

function Detail({ item, state }: { item: SkillDemandRow; state: SkillsState }) {
  const { rubric } = shellLabels();
  const manager = isManager(state.user.role);
  const text = item.my_level === null ? 'ยังไม่ประเมิน' : `ระดับ ${item.my_level} · ${rubric[item.my_level]}`;
  const links: Array<[string, string | null]> = [['เปิดลิงก์ประกอบ', item.link_url], ['หลักฐานของฉัน', item.my_evidence_url]];
  return <div className="section-body">
    <div className="itemtop"><span>{`${demandSite(item)} · ${range(item)}`}</span><div className="badges">
      <Stage item={item} /><Badge group="priority" value={item.priority} /><Pill label={item.status === 'open' ? 'เปิดรับคำตอบ' : 'ปิดแล้ว'} /></div></div>
    <dl className="metadata"><Description title="เหตุผลที่ทีมต้องการ" text={item.description} /><Description title="ตัวอย่างงานหรือไซต์" text={item.work_example} />
      <Description title="เสนอโดย" text={item.created_by_name} /><Description title="แก้ล่าสุดโดย" text={item.updated_by_name} />
      <Description title="การประเมินตนเองของฉัน" text={text} /><Description title="ตัวอย่างงานของฉัน" text={item.my_evidence} />
      <Description title="การตอบของทีม" text={`ตอบแล้ว ${item.answered}/${state.members.length} คน`} /></dl>
    <div className="row-actions">{item.status === 'open' && <Action name="assessment" title={item.my_level === null ? 'ประเมินทักษะของฉัน' : 'แก้ไขการประเมิน'} id={item.id} kind="primary" />}
      <Action name="demand" title={manager ? 'แก้ไขหัวข้อ / สถานะ' : 'แก้ไขหัวข้อ'} id={item.id} />
      {manager && <Action name="demand-confirm" title={item.confirmed_at ? 'แก้ช่วงที่ยืนยัน' : 'ยืนยันช่วงใช้จริง'} id={item.id} />}
      <ButtonLink href={link('help', { from: `skill:${item.id}` })}>หาคนที่มีทักษะนี้</ButtonLink>
      {manager && <TrashButton type="skill" id={item.id} label="ลบหัวข้อ" />}</div>
    <div className="row-actions">{links.filter(([, url]) => url).map(([title, url]) => <ExternalLink key={title} href={url as string}>{title}</ExternalLink>)}</div>
    <SourceRequests requests={state.requests} userId={state.user.id} kind="skill" id={item.id} /><EvidenceSlot kind="demand" id={item.id} />
    {state.user.role === 'lead' && <div id="skill-results" aria-live="polite"><LoadingBlock label="กำลังโหลดผลรายคน…" /></div>}
  </div>;
}

function Readiness({ state, query }: { state: SkillsState; query: URLSearchParams }) {
  const from = validDay(query.get('from')) || today();
  const to = validDay(query.get('to')) || addDays(from, 90);
  const site = query.get('site') || '';
  const rows = state.demands.filter((item) => item.status === 'open' && item.starts_on <= to && item.ends_on >= from && (!site || item.site_id === site))
    .sort((a, b) => a.starts_on.localeCompare(b.starts_on));
  const total = state.members.length;
  const lead = state.user.role === 'lead';
  const spread = (item: SkillDemandRow): string => (item.levels ?? []).some(Boolean) ?
    (item.levels ?? []).map((count, level) => count ? `ระดับ ${level}: ${count} คน` : '').filter(Boolean).join(' · ') : 'ยังไม่มีการประเมิน';
  return <>
    <div className="page-tools"><div className="cal-filters">
      <div className="select-control"><label htmlFor="ready-from">ตั้งแต่วันที่</label><input type="date" id="ready-from" data-filter="from" defaultValue={from} /></div>
      <div className="select-control"><label htmlFor="ready-to">ถึงวันที่</label><input type="date" id="ready-to" data-filter="to" defaultValue={to} /></div>
      <div className="select-control"><label htmlFor="ready-site">ไซต์</label><select id="ready-site" data-filter="site" defaultValue={site}>
        <Options values={siteOptions(state.sites)} placeholder="ทุกไซต์" /></select></div>
    </div><p className="sub">ระดับเป็นการประเมินตนเอง · ยังไม่มีข้อมูลความพร้อมลงไซต์ (ระบบไม่เก็บเวลาว่าง) และยังไม่มีเกณฑ์ระดับขั้นต่ำ</p></div>
    <Panel title="ความต้องการทักษะในช่วงที่เลือก" symbol="skill-matrix">{rows.length ? <div className="matrixwrap"><table className="stack"><thead><tr>
      <th scope="col">ทักษะ</th><th scope="col">ช่วงที่ต้องใช้</th><th scope="col">ระดับความต้องการ</th><th scope="col">การตอบ</th>
      {lead && <><th scope="col">ระดับที่ประเมินตนเอง</th><th scope="col">ประเมินล่าสุด</th></>}</tr></thead><tbody>{rows.map((item) => <tr key={item.id}>
      <th scope="row"><TextLink href={link('skills', { id: item.id })}>{item.title}</TextLink><br /><span className="sub">{item.site_name}</span></th>
      <td data-label="ช่วงที่ต้องใช้">{range(item)}</td><td data-label="ระดับความต้องการ"><Badge group="priority" value={item.priority} /></td>
      <td data-label="การตอบ">{`ตอบแล้ว ${item.answered} จาก ${total} คน`}<br />{`ยังไม่ประเมิน ${total - item.answered} คน`}</td>
      {lead && <><td data-label="ระดับที่ประเมินตนเอง">{spread(item)}</td><td data-label="ประเมินล่าสุด">{dateLabel(item.last_assessed_at ?? null) || 'ยังไม่มี'}</td></>}</tr>)}</tbody></table></div> :
      <><Empty message="ไม่มีความต้องการทักษะในช่วงนี้" illustrated /><div className="empty-action"><ButtonLink href={link('skills', { tab: 'ready' })}>กลับไป 90 วันข้างหน้า</ButtonLink></div></>}</Panel>
  </>;
}

export function SkillsPage({ state, query: queryText }: SkillsPageProps) {
  const query = new URLSearchParams(queryText);
  const readiness = state.user.role === 'lead' || state.user.role === 'admin';
  const tabs = readiness ? <PageTabs page="skills" query={query} tabs={[['', 'รายการทักษะ'], ['ready', 'ความพร้อมตามช่วงเวลา']]} label="มุมมองทักษะ" /> : null;
  if (readiness && query.get('tab') === 'ready') {
    return <><Heading title="ทักษะที่ทีมต้องการ" description="ดูความต้องการก่อนถึงวันลงไซต์และข้อมูลประเมินที่ยังขาด" art="skills" />{tabs}<Readiness state={state} query={query} /></>;
  }
  const view = query.get('view');
  const id = query.get('id');
  const item = state.demands.find((demand) => demand.id === id);
  const listing = new URLSearchParams(query);
  listing.delete('id');
  const entries = state.demands.filter((demand) => {
    if (view === 'mine') return demand.status === 'open' && demand.my_level === null;
    if (view === 'answered') return demand.my_level !== null;
    if (view === 'closed' || view === 'open') return demand.status === view;
    return true;
  });
  const noItems = !state.demands.length ? 'ยังไม่มีหัวข้อทักษะ กด “เสนอทักษะที่ทีมต้องการ” เพื่อเริ่ม' :
    view === 'mine' ? 'คุณประเมินทักษะครบแล้ว' : 'ไม่มีหัวข้อที่ตรงกับตัวกรอง';
  let selected: ReactNode = null;
  if (item) selected = <><Panel title={item.title} right={<TextLink href={link('skills', listing)} keepSearch>กลับรายการ</TextLink>}><Detail item={item} state={state} /></Panel>
    <TopicSlot kind="skill" id={item.id} /></>;
  else if (id) selected = <Panel title="รายละเอียดหัวข้อ"><TrashSlot type="skill" id={id}><Empty message="ไม่พบหัวข้อนี้" /></TrashSlot></Panel>;
  return <>
    <Heading title="ทักษะที่ทีมต้องการ" description="ดูทักษะที่ไซต์ต้องใช้และประเมินระดับปัจจุบันของคุณ"
      right={<Action name="demand" title="เสนอทักษะที่ทีมต้องการ" kind="primary" />} art="skills" />
    {selected}{tabs}
    <div className="page-tools">
      <FilterLinks page="skills" query={listing} entries={[['', 'ทั้งหมด'], ['mine', 'ฉันยังไม่ประเมิน'], ['answered', 'ฉันประเมินแล้ว'], ['closed', 'ปิดแล้ว']]} label="กรองหัวข้อทักษะ" />
      <SearchBox label="ค้นหาทักษะ" placeholder="ชื่อทักษะหรือไซต์" value={query.get('q')} />
    </div>
    <Panel title="รายการทักษะ"><SearchableRows items={entries} row={(demand) => <Summary key={demand.id} item={demand} listing={listing} teamSize={state.members.length} />} noItems={noItems} /></Panel>
  </>;
}
