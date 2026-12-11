// "หาคนช่วย": the tabs, my incoming and sent requests, and the place where the people found for a search are drawn.
// The moves on a request (`help-move`) and the forms are the shell's, so they work as on the old screen.
import { link, longDay } from '../shared/format';
import { shellLabels } from '../shared/shell';
import { Action, Description, Empty, Heading, LoadingBlock, PageTabs, Panel, Pill, TextLink, timeLabel } from '../shared/kit';
import type { HelpRequestRow, HelpState } from '../../shared/types/help';

export interface HelpPageProps { state: HelpState; query: string }

export const readinessNames: Record<string, string> = { available: 'พร้อมช่วย', limited: 'ช่วยได้บางส่วน', busy: 'ไม่ว่าง' };
const openHelp = (item: HelpRequestRow): boolean => ['waiting', 'info', 'active'].includes(item.status);

const pages: Record<string, string> = { ndp: 'ndp', community: 'community', skill: 'skills' };
export const helpSourceUrl = (source: NonNullable<HelpRequestRow['source']>): string => source.kind === 'ctc' ?
  link('ctc', { site: source.parent ?? '', id: source.id }) : link(pages[source.kind] ?? source.kind, { id: source.id });

function Step({ item, move, title, kind = 'btn secondary' }: { item: HelpRequestRow; move: string; title: string; kind?: string }) {
  return <button type="button" className={kind} data-action="help-move" data-id={`${item.id}:${move}`}>{title}</button>;
}

// Same wording as ui/help/help.js (the shell's forms).
const helpEfforts = { quick: 'ไม่เกิน 15 นาที', hours: 'ไม่กี่ชั่วโมง', day: 'ราวหนึ่งวัน', days: 'หลายวัน' } as const;
const helpModes = { remote: 'ทำทางไกล', onsite: 'ต้องไปที่หน้างาน', either: 'ได้ทั้งสองแบบ' } as const;

function Card({ item, mine }: { item: HelpRequestRow; mine: string }) {
  const { helpKinds, helpStatus } = shellLabels();
  const received = item.recipient_id === mine;
  const [statusLabel, statusColor] = helpStatus[item.status] ?? [item.status, ''];
  return <article className="compact-item help-item" data-request={item.id}>
    <div className="itemtop"><h3>{item.title}</h3><div className="badges"><Pill label={helpKinds[item.kind] ?? item.kind} /><Pill label={statusLabel} color={statusColor} /></div></div>
    <p className="sub">{(received ? 'จาก ' + item.requester_name : 'ถึง ' + item.recipient_name) + ' · ' +
      (item.due_on ? (item.kind === 'assign' ? 'กำหนดส่ง ' : 'อยากได้คำตอบ ') + longDay(item.due_on) : 'ไม่ระบุวัน')}</p>
    <dl className="metadata"><Description title={item.kind === 'assign' ? 'เป้าหมาย' : 'ปัญหา'} text={item.problem} />
      <Description title="สิ่งที่ลองแล้ว" text={item.tried} /><Description title="ทักษะที่ต้องการ" text={item.skills} />
      <Description title="โปรเจกต์หรือลูกค้า" text={item.project} /><Description title="แรงที่ใช้" text={item.effort ? helpEfforts[item.effort] : null} />
      <Description title="รูปแบบงาน" text={item.work_mode ? helpModes[item.work_mode] : null} /><Description title="สถานที่" text={item.place} /></dl>
    {item.source && <p>งานต้นทาง: <TextLink href={helpSourceUrl(item.source)}>{item.source.title}</TextLink></p>}
    <details><summary>{`ประวัติ ${item.events.length} รายการ`}</summary><ul className="help-history">{item.events.map((event, index) =>
      <li key={index}><b>{helpStatus[event.status]?.[0] ?? event.status}</b>{` · ${event.actor_name} · ${timeLabel(event.created_at)}`}{event.note && <p>{event.note}</p>}</li>)}</ul></details>
    <div className="row-actions">{received ? <>
      {['waiting', 'info'].includes(item.status) && <><Step item={item} move="accept" title="รับเรื่อง" kind="btn primary" /><Step item={item} move="decline" title="ปฏิเสธ" /></>}
      {item.status === 'waiting' && <Step item={item} move="ask" title="ขอรายละเอียดเพิ่ม" />}
      {item.status === 'active' && <Step item={item} move="finish" title="เสร็จแล้ว" kind="btn primary" />}</> : <>
      {item.status === 'info' && <Step item={item} move="reply" title="ตอบรายละเอียด" kind="btn primary" />}
      {openHelp(item) && <Step item={item} move="cancel" title="ยกเลิกคำขอ" />}
      {item.status === 'done' && item.kind === 'consult' && !item.confirmed_at && <Step item={item} move="confirm" title="ยืนยันว่าเสร็จตามที่ตกลง" kind="btn primary" />}</>}</div></article>;
}

function List({ items, nothing, mine }: { items: HelpRequestRow[]; nothing: string; mine: string }) {
  const sorted = [...items].sort((a, b) => Number(openHelp(b)) - Number(openHelp(a)) || String(a.due_on || '9').localeCompare(String(b.due_on || '9')));
  return sorted.length ? <>{sorted.map((item) => <Card key={item.id} item={item} mine={mine} />)}</> : <Empty message={nothing} />;
}

export function HelpPage({ state, query: queryText }: HelpPageProps) {
  const query = new URLSearchParams(queryText);
  const requested = query.get('tab');
  const tab = requested === 'inbox' || requested === 'sent' ? requested : '';
  const mine = state.user.id;
  const incoming = state.requests.filter((item) => item.recipient_id === mine);
  const sent = state.requests.filter((item) => item.requester_id === mine);
  const waiting = incoming.filter((item) => ['waiting', 'active'].includes(item.status)).length;
  return <>
    <Heading title="หาคนช่วย" description="ค้นคนจากโจทย์งานและผลงานที่เกี่ยวข้อง แล้วติดตามคำขอได้ในที่เดียว" right={<Action name="help-availability" title="ความพร้อมของฉัน" />} />
    <PageTabs page="help" query={query} label="มุมมองคำขอ" tabs={[['', 'ค้นหาคน'], ['inbox', `คำขอเข้าและงานของฉัน (${waiting})`], ['sent', `คำขอที่ส่ง (${sent.length})`]]} />
    {tab === 'inbox' ? <Panel title="คำขอเข้าและงานของฉัน" symbol="team"><List items={incoming} mine={mine} nothing="ยังไม่มีคำขอหรืองานที่ส่งถึงคุณ" /></Panel> :
      tab === 'sent' ? <Panel title="คำขอที่ส่ง" symbol="discussion"><List items={sent} mine={mine} nothing="คุณยังไม่ได้ส่งคำขอ" /></Panel> :
        <div id="finder" aria-live="polite"><LoadingBlock label="กำลังค้นหา…" /></div>}
  </>;
}
