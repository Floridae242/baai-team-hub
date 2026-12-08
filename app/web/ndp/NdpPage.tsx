// NDP proposals: a board by kind (or a list), one proposal with its shared parts, and the lessons shared from this work.
import { dateLabel, link } from '../shared/format';
import { shellLabels } from '../shared/shell';
import {
  Action, Description, Empty, EvidenceSlot, Heading, Panel, Pill, SearchBox, TextLink, TopicSlot, TrashButton, TrashSlot, WorkKnowledge,
  isManager, timeLabel,
  SourceRequests,
} from '../shared/kit';
import { ButtonLink, Icon } from '../shared/ui';
import type { NdpState, ProposalRow } from '../../shared/types/proposals';

export interface NdpPageProps { state: NdpState; query: string }

const canWrite = (user: NdpState['user']): boolean => Boolean(user.team_open) || Boolean(user.can_propose);

export function ProposalSummary({ item }: { item: ProposalRow }) {
  const { type } = shellLabels();
  return <article className="compact-item" data-record={item.id}>
    <div className="itemtop"><h3>{item.title}</h3><Pill label={type[item.type] ?? item.type} color="blue" /></div>
    <p className="excerpt">{item.team_use}</p>
    <div className="itemfoot"><span>{`${item.author_name} · ${dateLabel(item.updated_at)}`}</span><TextLink href={link('ndp', { id: item.id })}>อ่านข้อเสนอ</TextLink></div>
  </article>;
}

function Detail({ item, state }: { item: ProposalRow; state: NdpState }) {
  const kind = shellLabels().type[item.type] ?? item.type;
  return <div className="section-body">
    <div className="itemtop"><span className="sub">{`สร้างโดย ${item.author_name} · แก้ล่าสุด ${item.updated_by_name ? 'โดย ' + item.updated_by_name + ' ' : ''}${timeLabel(item.updated_at)}`}</span>
      <div className="badges">{item.archived_at && <Pill label="เก็บถาวร" />}<Pill label={kind} color="blue" /></div></div>
    <dl className="metadata"><Description title="สิ่งที่ช่วยแก้หรือปรับปรุง" text={item.problem} />
      <Description title="วิธีนำมาใช้กับทีม" text={item.team_use} /><Description title="สิ่งที่จะทดลอง" text={item.next_action} />
      {item.owner_name && <Description title="ผู้รับผิดชอบ" text={item.owner_name} />}<Description title="กลุ่มลูกค้าเป้าหมาย" text={item.target_customers} />
      <Description title="ไอเดียต่อยอดขาย" text={item.sales_note} /></dl>
    <div className="row-actions">{item.reference_url && <a className="btn secondary" target="_blank" rel="noopener noreferrer" href={item.reference_url}><Icon name="external-link" />เปิดลิงก์อ้างอิง</a>}
      {!item.archived_at && (isManager(state.user.role) || canWrite(state.user)) && <Action name="proposal" title="แก้ไขข้อเสนอ" id={item.id} />}
      {isManager(state.user.role) && <TrashButton type="proposal" id={item.id} label="ลบข้อเสนอ" />}</div>
    <div className="row-actions"><ButtonLink href={link('help', { from: `ndp:${item.id}` })}>หาคนช่วย</ButtonLink></div>
    <SourceRequests requests={state.requests} userId={state.user.id} kind="ndp" id={item.id} /><EvidenceSlot kind="ndp" id={item.id} />
  </div>;
}

function Board({ state, listing }: { state: NdpState; listing: URLSearchParams }) {
  const { type } = shellLabels();
  const card = (item: ProposalRow) => {
    const context = new URLSearchParams(listing);
    context.set('id', item.id);
    return <article key={item.id} className="compact-item"
      data-search-text={[item.title, item.team_use, item.problem, item.author_name, type[item.type]].filter(Boolean).join(' ')}>
      <h4>{item.title}</h4><p className="excerpt">{item.problem}</p>
      <div className="itemfoot"><span>{`ผู้เสนอ ${item.author_name} · แก้ไขล่าสุด ${dateLabel(item.updated_at)}`}</span>
        <TextLink href={link('ndp', context)} keepSearch>อ่านข้อเสนอ</TextLink>
        {item.reference_url && <a className="textbtn" target="_blank" rel="noopener noreferrer" href={item.reference_url}>เปิดลิงก์อ้างอิง</a>}</div></article>;
  };
  const items = state.proposals.filter((item) => !item.archived_at);
  const asList = listing.get('layout') === 'list';
  const layoutLink = (value: string): string => {
    const next = new URLSearchParams(listing);
    if (value) next.set('layout', value);
    else next.delete('layout');
    return link('ndp', next);
  };
  const noMatch = <div data-no-match hidden><Empty message="ไม่พบรายการที่ตรงกับคำค้น" illustrated /><div className="empty-action"><Action name="clear-search" title="ล้างคำค้น" /></div></div>;
  return <>
    <nav className="filter-links" aria-label="รูปแบบการแสดง"><a href={layoutLink('')} aria-current={asList ? undefined : 'true'}>กระดาน</a>
      <a href={layoutLink('list')} aria-current={asList ? 'true' : undefined}>รายการ</a></nav>
    <div id="search-results"><p className="result-count" data-result-count role="status">{items.length} รายการ</p>
      {!items.length ? <Empty message={canWrite(state.user) ? 'ยังไม่มีข้อเสนอ NDP เลือกเพิ่มข้อเสนอเพื่อเริ่มได้เลย' : 'ยังไม่มีข้อเสนอ NDP'} illustrated /> :
        asList ? <>{items.map(card)}{noMatch}</> : <>
          <div className="board">{Object.entries(type).map(([kind, name]) => {
            const mine = items.filter((item) => item.type === kind);
            return <section key={kind} aria-label={`ข้อเสนอประเภท${name}`}><h3>{`${name} · ${mine.length}`}</h3>
              {mine.length ? mine.map(card) : <p className="sub board-empty">ยังไม่มีข้อเสนอ</p>}</section>;
          })}</div>
          <p className="section-body sub">สถานะ: ยังไม่ระบุ · ระบบยังไม่เก็บสถานะข้อเสนอหรือการเชื่อมกับ Research/POC</p>{noMatch}</>}
    </div></>;
}

export function NdpPage({ state, query: queryText }: NdpPageProps) {
  const query = new URLSearchParams(queryText);
  const id = query.get('id');
  const item = state.proposals.find((proposal) => proposal.id === id);
  const listing = new URLSearchParams(query);
  listing.delete('id');
  const write = canWrite(state.user);
  const right = write ? <Action name="proposal" title="เพิ่มข้อเสนอ" kind="primary" /> :
    state.user.role === 'admin' ? <ButtonLink href={link('overview', { settings: '1' })}>จัดการสิทธิ์ส่งข้อเสนอ NDP</ButtonLink> : null;
  return <>
    <Heading title="ข้อเสนอ NDP" description="ค้นคว้า ทดลองทักษะหรือเทคโนโลยีใหม่ แล้วแชร์ผลที่ทีมใช้หรือต่อยอดกับลูกค้าได้" right={right} art="ndp" scene="ndp" />
    {!write && <p className="work-permission sub">ขอสิทธิ์เพิ่มข้อเสนอ NDP ได้จากผู้ดูแลทีม</p>}
    {item ? <><Panel title={item.title} right={<TextLink href={link('ndp', listing)} keepSearch>กลับรายการ</TextLink>}><Detail item={item} state={state} /></Panel>
      <TopicSlot kind="ndp" id={item.id} /></> :
      id ? <Panel title="รายละเอียดข้อเสนอ"><TrashSlot type="proposal" id={id}><Empty message="ไม่พบข้อเสนอนี้" /></TrashSlot></Panel> : null}
    <div className="page-tools"><SearchBox label="ค้นหาข้อเสนอ" placeholder="ชื่อข้อเสนอหรือชื่อผู้เสนอ" value={query.get('q')} /></div>
    <Panel title="ข้อเสนอทั้งหมด"><Board state={state} listing={listing} /></Panel>
    <WorkKnowledge source="ndp" />
  </>;
}
