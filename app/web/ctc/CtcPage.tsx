// CTC site rounds: the list of rounds, one round with its report, a site's workspace, and the history table by month.
import type { ReactNode } from 'react';
import { addMonths, bangkokDay, dateLabel, link, longDay, monthTitle, today } from '../shared/format';
import { shellLabels } from '../shared/shell';
import {
  Action, Badge, Description, Empty, EvidenceSlot, FilterLinks, Heading, Illustration, Options, Panel, Pill, SearchBox, TextLink, TopicSlot, TrashButton,
  TrashSlot, WorkKnowledge, isManager, range, siteOptions, timeLabel, validMonth,
  SourceRequests,
} from '../shared/kit';
import { ButtonLink, Icon } from '../shared/ui';
import type { CtcPeriod, CtcSite, CtcState } from '../../shared/types/ctc';

export interface CtcPageProps { state: CtcState; query: string }

const roundGroups = ['overdue', 'pending', 'submitted', 'waived'] as const;
const dueMonth = (item: CtcPeriod): string => bangkokDay(item.due_at).slice(0, 7);
const waiting = (item: CtcPeriod): boolean => item.report_status === 'pending' || item.report_status === 'overdue';
const canAddSite = (state: CtcState): boolean => Boolean(state.user.team_open) || isManager(state.user.role);

function Select({ id, title, filter, value, values, placeholder }: {
  id: string; title: string; filter: string; value: string; values: Array<[string, string]>; placeholder?: string;
}) {
  return <div className="select-control"><label htmlFor={id}>{title}</label>
    <select id={id} data-filter={filter} defaultValue={value}><Options values={values} placeholder={placeholder} /></select></div>;
}

function PeriodDetail({ item, state }: { item: CtcPeriod; state: CtcState }) {
  const edits = Boolean(item.can_edit) && (!item.waived || Boolean(item.update_id));
  const changed = item.updated_at !== item.submitted_at ? timeLabel(item.updated_at) : '';
  return <div className="section-body" data-record={item.id}>
    <div className="itemtop"><h3>{`${item.site_name} · ${item.customer_name}`}</h3>
      <div className="badges"><Badge group="reports" value={item.report_status} />{item.work_status && <Badge group="work" value={item.work_status} />}</div></div>
    <dl className="metadata"><Description title="ช่วงที่รายงาน" text={range(item)} /><Description title="กำหนดส่ง (เวลาไทย)" text={timeLabel(item.due_at)} />
      <Description title="ส่งจริง" text={timeLabel(item.submitted_at) || 'ยังไม่มีรายงาน'} /><Description title="แก้ไขล่าสุด" text={changed} /></dl>
    {item.update_id ? <dl className="metadata"><Description title="ความคืบหน้า" text={item.summary} /><Description title="ปัญหาหรือผลกระทบ" text={item.impact} />
      <Description title="แผนถัดไป" text={item.next_action} /><Description title="ผู้ส่งรายงาน" text={item.author_name} />
      <Description title="ผู้รับผิดชอบติดตาม" text={item.followup_owner_name} /><Description title="วันติดตามลูกค้า" text={dateLabel(item.followup_on)} /></dl> :
      <div className="report-empty"><p className="sub">รอบนี้ยังไม่มีรายงาน</p><Illustration name="files" /></div>}
    {edits && <Action name="update" title={item.update_id ? 'แก้ไขรายงาน' : 'เขียนอัปเดต'} id={item.id} kind="primary" />}
    <div className="row-actions"><ButtonLink href={link('help', { from: `ctc:${item.id}` })}>หาคนช่วย</ButtonLink></div>
    <SourceRequests requests={state.requests} userId={state.user.id} kind="ctc" id={item.id} />
    <div className="row-actions"><TextLink href={link('ctc', { site: item.site_id })}>เปิดพื้นที่ทำงานของไซต์</TextLink>
      {item.update_id && isManager(state.user.role) && <TrashButton type="update" id={item.update_id} label="ลบรายงาน" />}
      {isManager(state.user.role) && <TrashButton type="period" id={item.id} label="ลบรอบนี้" />}</div>
    <EvidenceSlot kind="ctc" id={item.id} />
  </div>;
}

function RoundSummary({ month, siteId, state }: { month: string; siteId: string; state: CtcState }) {
  const active = new Set(state.sites.filter((site) => site.active).map((site) => site.id));
  const inScope = state.periods.filter((item) => active.has(item.site_id) && (!siteId || item.site_id === siteId));
  const required = inScope.filter((item) => dueMonth(item) === month && item.report_status !== 'waived');
  const sent = required.filter((item) => item.report_status === 'submitted');
  const sites = [...new Set(required.map((item) => item.site_id))];
  const complete = sites.filter((id) => required.every((item) => item.site_id !== id || item.report_status === 'submitted'));
  const older = inScope.filter((item) => item.report_status === 'overdue' && dueMonth(item) < month).length;
  return <p className="round-summary"><strong>{monthTitle(month)}</strong>{' '}
    {required.length ? `ส่งแล้ว ${sent.length} จาก ${required.length} รอบ · ครบ ${complete.length} จาก ${sites.length} ไซต์` : 'ไม่มีรอบที่กำหนดส่ง'}
    {older > 0 && <>{' · '}<span className="late">{`ค้างจากเดือนก่อน ${older} รอบ`}</span></>}
    {' · '}<TextLink href={link('ctc', { tab: 'history' })}>ดูตารางตามรอบ</TextLink></p>;
}

function RoundList({ periods, row, noItems }: { periods: CtcPeriod[]; row: (item: CtcPeriod) => ReactNode; noItems: string }) {
  const groups = roundGroups.map((status) => {
    const items = periods.filter((item) => item.report_status === status);
    return items.length ? <div key={status} className={`round-group round-${status}`}><h3><Badge group="reports" value={status} />{` ${items.length} รอบ`}</h3>{items.map(row)}</div> : null;
  }).filter(Boolean);
  return <div id="search-results"><p className="result-count" data-result-count role="status">{periods.length} รายการ</p>
    {groups.length ? groups : <Empty message={noItems} illustrated />}
    {periods.length > 0 && <div data-no-match hidden><Empty message="ไม่พบรายการที่ตรงกับคำค้น" illustrated /><div className="empty-action"><Action name="clear-search" title="ล้างคำค้น" /></div></div>}</div>;
}

function SitesWithoutRound({ siteId, state }: { siteId: string; state: CtcState }) {
  const { labels } = shellLabels();
  const sites = state.sites.filter((site) => site.active && (!siteId || site.id === siteId) && !state.periods.some((item) => item.site_id === site.id));
  if (!sites.length) return null;
  return <div className="no-round"><h3>{`ยังไม่กำหนดวัน · ${sites.length} ไซต์`}</h3><ul>{sites.map((site) => <li key={site.id}>
    <TextLink href={link('ctc', { site: site.id })}>{`${site.site_code} · ${site.name}`}</TextLink>{' '}{labels.cadence[site.cadence]} · ยังไม่มีรอบ</li>)}</ul></div>;
}

function List({ state, query }: { state: CtcState; query: URLSearchParams }) {
  const { labels } = shellLabels();
  const siteId = query.get('site') ?? '';
  const view = query.get('view');
  const selected = state.sites.find((site) => site.id === siteId);
  const due = validMonth(query.get('due'));
  const periods = state.periods.filter((item) => (!siteId || item.site_id === siteId) && (view !== 'waiting' || waiting(item)) &&
    (view !== 'mine' || (Boolean(item.assigned) && waiting(item))) && (view !== 'submitted' || item.report_status === 'submitted') && (!due || dueMonth(item) === due));
  if (view === 'waiting' || view === 'mine') periods.sort((a, b) => a.due_at.localeCompare(b.due_at));
  const chosen = query.get('id');
  const detail = state.periods.find((item) => item.id === chosen && (!siteId || item.site_id === siteId));
  const listing = new URLSearchParams(query);
  listing.delete('id');
  const row = (item: CtcPeriod) => {
    const context = new URLSearchParams(listing);
    context.set('id', item.id);
    return <article key={item.id} className="compact-item record-row" data-record={item.id}
      data-search-text={[item.site_name, item.site_code, item.customer_name, item.customer_code, item.summary, range(item)].filter(Boolean).join(' ')}>
      <div className="itemtop"><div><h3>{selected ? range(item) : item.site_name}</h3>
        {!selected && <p className="record-context">{`${item.site_code} · ${item.customer_name} · ${range(item)}`}</p>}</div>
        <Badge group="reports" value={item.report_status} /></div>
      <p>กำหนดส่ง <strong>{timeLabel(item.due_at)}</strong>{item.update_id ? ' · ' + (labels.work[item.work_status ?? '']?.[0] ?? '') : ''}</p>
      <div className="row-actions">
        {Boolean(item.can_edit) && (!item.waived || Boolean(item.update_id)) && <Action name="update" title={item.update_id ? 'แก้ไขรายงาน' : 'เขียนอัปเดต'} id={item.id} />}
        <TextLink href={link('ctc', context)} keepSearch>ดูรายละเอียด</TextLink>
      </div>
      <p className="sub">{(item.assigned ? 'ฉันดูแล' : item.author_name ? 'ผู้ส่ง ' + item.author_name : 'ยังไม่มีผู้ส่ง') + ' · วันติดตาม ' + (item.followup_on ? longDay(item.followup_on) : 'ยังไม่ระบุ')}</p>
    </article>;
  };
  const knowledgeSite = selected ?? state.sites.find((site) => site.id === detail?.site_id);
  const add = canAddSite(state);
  const months = [...new Set([today().slice(0, 7), ...state.periods.map(dueMonth)])].sort().reverse();
  const noItems = !state.sites.length ? `ยังไม่มีไซต์ในทีม ${add ? 'เริ่มจากกด “เพิ่มไซต์”' : 'ผู้ดูแลทีมจะเป็นคนเพิ่มไซต์'}` :
    !state.periods.length ? 'ยังไม่มีรอบรายงาน ผู้ดูแลเพิ่มได้ที่ “ตั้งค่าทีม”' :
      view === 'mine' ? 'ไม่มีรอบที่คุณต้องส่งในรายการนี้' : 'ไม่มีรอบรายงานที่ตรงกับตัวกรอง';
  return <>
    <Heading title="อัปเดตไซต์ CTC" description="ดูแลไซต์ลูกค้าเดิม และส่งต่อวิธีแก้ปัญหาหรือบทเรียนที่ทีมใช้ซ้ำได้" right={add ? <Action name="site" title="เพิ่มไซต์" kind="primary" /> : null} art="ctc" scene="ctc" />
    {!add && <p className="work-permission sub">หากต้องการเพิ่มไซต์ใหม่ ให้ติดต่อผู้ดูแลทีม</p>}
    {detail ? <Panel title="รายละเอียดรอบรายงาน" symbol="document" right={<TextLink href={link('ctc', listing)} keepSearch>กลับรายการ</TextLink>}><PeriodDetail item={detail} state={state} /></Panel> :
      chosen ? <Panel title="รายละเอียดรอบรายงาน"><TrashSlot type="period" id={chosen}><Empty message="ไม่พบรอบรายงานนี้" /></TrashSlot></Panel> : null}
    {siteId && !selected && <TrashSlot type="site" id={siteId}><Empty message="ไม่พบไซต์นี้" /></TrashSlot>}
    <div className="page-tools">
      <FilterLinks page="ctc" query={listing} entries={[['', 'ทุกรอบ'], ['mine', 'รอบที่ฉันต้องส่ง'], ['waiting', 'ทีมยังไม่ส่ง'], ['submitted', 'ส่งแล้ว']]} label="กรองสถานะรายงาน" />
      <div className="tool-fields round-fields">
        <SearchBox label="ค้นหาไซต์หรือรอบ" placeholder="ชื่อไซต์ รหัส หรือชื่อลูกค้า" value={query.get('q')} />
        <Select id="select-due" title="เดือนที่กำหนดส่ง" filter="due" value={query.get('due') ?? ''} values={months.map((month) => [month, monthTitle(month)])} placeholder="ทุกเดือน" />
        <Select id="select-site" title="ไซต์" filter="site" value={siteId} values={siteOptions(state.sites)} placeholder="ทุกไซต์" />
      </div>
    </div>
    {selected && <><div className="site-context"><div className="iconbox"><Icon name="site" /></div><div>
      <h2>{selected.name}</h2><p>{`${selected.site_code} · ลูกค้า ${selected.customer_name}${selected.customer_code ? ' · ' + selected.customer_code : ''} · ${labels.cadence[selected.cadence]}`}</p>
      <div className="row-actions">{isManager(state.user.role) && <TrashButton type="site" id={selected.id} label="ลบไซต์" />}</div></div></div>
      {!chosen && <TopicSlot kind="site" id={selected.id} />}</>}
    <Panel title="รอบรายงานและประวัติ">
      {!view && <RoundSummary month={due || today().slice(0, 7)} siteId={siteId} state={state} />}
      <RoundList periods={periods} row={row} noItems={noItems} />
      {!state.sites.length && add && <div className="empty-action"><Action name="site" title="เพิ่มไซต์" /></div>}
      {!view && !query.get('due') && <SitesWithoutRound siteId={siteId} state={state} />}
    </Panel>
    {!selected && state.sites.length > 0 && <Panel title="พื้นที่ทำงานของแต่ละไซต์" symbol="site"><nav className="site-links" aria-label="เปิดพื้นที่ทำงานของไซต์">
      {state.sites.map((site) => <ButtonLink key={site.id} href={link('ctc', { site: site.id })} icon="site">{`${site.site_code} · ${site.name}`}</ButtonLink>)}</nav></Panel>}
    <WorkKnowledge source="ctc" site={knowledgeSite as CtcSite | undefined} />
  </>;
}

function History({ state, query }: { state: CtcState; query: URLSearchParams }) {
  const { labels } = shellLabels();
  const current = today().slice(0, 7);
  const to = validMonth(query.get('to')) || current;
  const asked = validMonth(query.get('from')) || addMonths(to, -3);
  const from = asked > to ? to : asked < addMonths(to, -5) ? addMonths(to, -5) : asked;
  const months: string[] = [];
  for (let month = from; month <= to; month = addMonths(month, 1)) months.push(month);
  const owner = query.get('owner') || '';
  const attention = query.get('attention') === '1';
  const matches = (item: CtcPeriod) => (!owner || (owner === 'mine' ? Boolean(item.assigned) : item.author_id === owner)) && (!attention || waiting(item));
  const inRange = state.periods.filter((item) => dueMonth(item) >= from && dueMonth(item) <= to && matches(item));
  const sites = state.sites.filter((site) => site.active && (!(owner || attention) || inRange.some((item) => item.site_id === site.id)));
  const authors = [...new Map(state.periods.filter((item) => item.author_id).map((item) => [item.author_id as string, item.author_name as string]))];
  const known = [...new Set([current, ...state.periods.map(dueMonth)])].sort();
  const monthChoices = (value: string): Array<[string, string]> => [...new Set([...known, value])].sort().map((month) => [month, monthTitle(month)]);
  const next = new URLSearchParams(query);
  if (attention) next.delete('attention');
  else next.set('attention', '1');
  const emptyText = owner || attention ? 'ไม่มีรายการตามตัวกรอง' : 'ไม่มีรอบที่กำหนด';
  return <>
    <div className="page-tools"><div className="cal-filters">
      <Select id="history-from" title="ตั้งแต่เดือน" filter="from" value={from} values={monthChoices(from)} />
      <Select id="history-to" title="ถึงเดือน" filter="to" value={to} values={monthChoices(to)} />
      <Select id="history-owner" title="ผู้รับผิดชอบ" filter="owner" value={owner} placeholder="ทุกคน"
        values={[['mine', 'ไซต์ที่ฉันดูแล'], ...authors.map(([id, name]): [string, string] => [id, 'ผู้ส่ง: ' + name])]} /></div>
      <nav className="filter-links" aria-label="รายการที่ต้องติดตาม"><a href={link('ctc', next)} aria-current={attention ? 'true' : undefined}>เฉพาะที่ยังไม่ส่ง</a></nav></div>
    <Panel title="ตารางอัปเดตไซต์ตามรอบ" symbol="site" right={<TextLink href={link('ctc')}>กลับรายการรอบ</TextLink>}>{sites.length ? <>
      <p className="section-body sub">คอลัมน์คือเดือนของวันกำหนดส่ง</p>
      <div className="matrixwrap" tabIndex={0} role="region" aria-label="ตารางอัปเดตไซต์ตามรอบ"><table className="stack history">
        <thead><tr><th scope="col">ไซต์</th>{months.map((month) => <th key={month} scope="col">{monthTitle(month)}</th>)}</tr></thead>
        <tbody>{sites.map((site) => <tr key={site.id}><th scope="row"><TextLink href={link('ctc', { site: site.id })}>{`${site.site_code} · ${site.name}`}</TextLink>
          <br /><span className="sub">{labels.cadence[site.cadence]}</span></th>{months.map((month) => {
          const rounds = inRange.filter((item) => item.site_id === site.id && dueMonth(item) === month);
          return rounds.length ? <td key={month} data-label={monthTitle(month)}>{rounds.map((item) => <a key={item.id} className="round-chip" href={link('ctc', { site: item.site_id, id: item.id })}>
            <Badge group="reports" value={item.report_status} />{' '}<span>{`ส่งภายใน ${longDay(bangkokDay(item.due_at))}`}</span></a>)}</td> :
            <td key={month} className="no-data" data-label={monthTitle(month)}><span className="sub">{emptyText}</span></td>;
        })}</tr>)}</tbody></table></div></> :
      <><Empty message="ไม่พบไซต์ตามตัวกรองนี้" illustrated /><div className="empty-action"><ButtonLink href={link('ctc', { tab: 'history' })}>ล้างตัวกรอง</ButtonLink></div></>}</Panel>
  </>;
}

export function CtcPage({ state, query: queryText }: CtcPageProps) {
  const query = new URLSearchParams(queryText);
  if (query.get('tab') === 'history') {
    return <><Heading title="อัปเดตไซต์ CTC" description="ดูความต่อเนื่องของรอบรายงานแต่ละไซต์" art="ctc" scene="ctc" /><History state={state} query={query} /></>;
  }
  return <List state={state} query={query} />;
}
