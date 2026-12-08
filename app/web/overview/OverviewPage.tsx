// The overview: a hero of what is next for me, the knowledge search, and the blocks of the team's work in the order the
// person chose. The recent posts and the metrics are the shell's, filled into empty places (`#knowledge-recent`,
// `#knowledge-metrics`); the first-run card's buttons (`data-tour`) and the search form are the shell's too.
import type { ReactNode } from 'react';
import { link, longDay } from '../shared/format';
import { Action, Badge, Empty, KnowledgeLoading, Panel, TextLink, range, timeLabel } from '../shared/kit';
import { ButtonLink, Icon, Mascot } from '../shared/ui';
import { SearchField } from '../knowledge/KnowledgePage';
import { Row as CommunityRow } from '../community/CommunityPage';
import { Summary as SkillSummary } from '../skills/SkillsPage';
import { ProposalSummary } from '../ndp/NdpPage';
import type { HomeLayout, OverviewState } from '../../shared/types/overview';

export interface NextItem { date: string; kind: string; title: string; url: string; late?: boolean }
export interface OverviewProps {
  state: OverviewState; layout: HomeLayout | null; showWelcome: boolean; firstTasks: Array<[string, string]>; todayLabel: string; next: NextItem[];
  /** People who answered or asked for details are counted by the shell, which holds the requests. */
  helpBanner: { incoming: number; answers: number };
}

const waiting = (status: string): boolean => status === 'pending' || status === 'overdue';
const canWriteProposals = (user: OverviewState['user']): boolean => Boolean(user.team_open) || Boolean(user.can_propose);

function HelpBanner({ incoming, answers }: OverviewProps['helpBanner']) {
  if (!incoming && !answers) return null;
  return <p className="help-banner">{incoming > 0 && <TextLink href={link('help', { tab: 'inbox' })}>{`คำขอและงานที่รอคุณ ${incoming}`}</TextLink>}{' '}
    {answers > 0 && <TextLink href={link('help', { tab: 'sent' })}>{`ผู้รับขอรายละเอียดเพิ่ม ${answers}`}</TextLink>}</p>;
}

function Welcome({ tasks }: { tasks: Array<[string, string]> }) {
  return <section className="welcome-card" aria-labelledby="welcome-title"><Mascot name="welcome" eager /><div><h2 id="welcome-title">เริ่มตรงนี้ อยากทำอะไรก่อน?</h2>
    <div className="row-actions" id="first-tasks">{tasks.map(([id, title], index) =>
      <button key={id} type="button" className={`btn ${index ? 'secondary' : 'primary'}`} data-tour="start" data-id={id}>{title}</button>)}</div>
    <button type="button" className="textbtn" data-tour="later">ไว้ทำทีหลัง</button></div></section>;
}

function NextWork({ items }: { items: NextItem[] }) {
  return <>{items.length ? <ul className="next-list">{items.slice(0, 6).map((item, index) => <li key={index} className={`next-item${item.late ? ' late' : ''}`}>
    <a href={item.url}><b>{longDay(item.date)}</b>{' '}<span>{`${item.kind} · ${item.title}`}</span></a></li>)}</ul> :
    <div className="next-empty"><Mascot name="empty" /><p>ไม่มีงานที่ครบกำหนดใน 7 วันนี้</p></div>}
    <p>{items.length > 6 ? `อีก ${items.length - 6} รายการ · ` : ''}<a href={link('calendar', { scope: 'mine' })}>เปิดปฏิทินเต็ม</a></p></>;
}

function Mine({ state, next }: { state: OverviewState; next: NextItem[] }) {
  const mine = state.periods.filter((item) => waiting(item.report_status) && item.assigned);
  const open = state.demands.filter((item) => item.status === 'open' && item.my_level === null);
  const overdue = mine.filter((item) => item.report_status === 'overdue').length;
  const actions: Array<[string, string, number, string]> = [
    ['reporting-period', 'รอบของไซต์ที่ฉันดูแล', mine.length, link('ctc', { view: 'mine' })],
    ['self-assessment', 'ทักษะที่ฉันยังไม่ประเมิน', open.length, link('skills', { view: 'mine' })],
  ];
  return <>
    <p className="pending-strip">{mine.length + open.length ? <>งานค้างของฉัน:{' '}
      <a href={link('ctc', { view: 'mine' })}>{`รายงานไซต์ ${mine.length}`}</a>{' '}<a href={link('skills', { view: 'mine' })}>{`ประเมินทักษะ ${open.length}`}</a></> : 'ไม่มีงานค้าง (0)'}</p>
    <section className="hero" aria-labelledby="today-title">
      <div className="hero-copy"><h2 id="today-title">งานถัดไปของฉัน</h2>
        <p>{overdue ? `มี ${overdue} รอบของไซต์ที่คุณดูแลเลยกำหนดส่ง` : mine.length + open.length ? 'เลือกรายการเพื่อส่งรายงานหรือประเมินทักษะ' : 'คุณทำงานที่ต้องส่งครบแล้ว'}</p></div>
      <div className="hero-actions">{actions.map(([symbol, title, count, url]) => <a key={symbol} className="hero-task" href={url}>
        <span className="task-icon"><Icon name={symbol} /></span><span>{title}</span><strong>{count}</strong><span aria-hidden="true" className="task-arrow">›</span></a>)}</div>
      <div className="hero-next"><NextWork items={next} /></div></section>
  </>;
}

function Search() {
  return <section className="knowledge-welcome" aria-labelledby="knowledge-welcome-title">
    <div className="knowledge-welcome-copy"><h2 id="knowledge-welcome-title">ค้นบทเรียนและวิธีทำงานของทีม</h2>
      <form data-knowledge-search="knowledge" role="search"><SearchField query="" /><button type="submit" className="btn primary">ค้นหา</button></form>
      <div className="row-actions"><Action name="knowledge-write" title="แชร์ความรู้" kind="primary" /><ButtonLink href={link('aar')} icon="reporting-period">อ่านบทเรียน AAR</ButtonLink></div></div>
    <div className="knowledge-welcome-art"><img className="knowledge-welcome-scene" src="/assets/baai/pixel/artwork/bee-twilight-office.webp" width="1440" height="960" alt="" decoding="async" fetchPriority="low" /></div>
  </section>;
}

const Recent = ({ role }: { role: string }) => <>
  <div className="knowledge-recent" id="knowledge-recent"><KnowledgeLoading message="กำลังโหลดความรู้ล่าสุด…" /></div>
  {role !== 'member' && <div id="knowledge-metrics" />}
</>;

function Blocks({ props }: { props: OverviewProps }) {
  const { state } = props;
  const latest = state.periods.filter((item) => item.update_id).sort((a, b) => (b.submitted_at ?? '').localeCompare(a.submitted_at ?? ''));
  const late = state.periods.filter((item) => waiting(item.report_status)).sort((a, b) => a.due_at.localeCompare(b.due_at));
  const open = state.demands.filter((item) => item.status === 'open' && item.my_level === null);
  const proposals = state.proposals.filter((item) => !item.archived_at);
  const requestUser = { id: state.user.id, role: state.user.role };
  const blocks: Record<string, ReactNode> = {
    community: <Panel title="ความเคลื่อนไหวในชุมชน" symbol="discussion" right={<TextLink href={link('community')}>ไปที่ชุมชน</TextLink>}>
      {state.recent_topics.length ? state.recent_topics.map((topic) => <CommunityRow key={topic.id} topic={topic} user={requestUser} withSolutionLink={false} />) :
        <><Empty message="ยังไม่มีกระทู้ในชุมชน" /><div className="empty-action"><Action name="topic" title="ตั้งกระทู้แรก" /></div></>}</Panel>,
    waiting: <Panel title="รอบรายงานที่ยังไม่ส่ง" right={<TextLink href={link('ctc', { view: 'waiting' })}>ดูรอบทั้งหมด</TextLink>}>
      {late.length ? late.slice(0, 5).map((item) => <article key={item.id} className="compact-item">
        <div className="itemtop"><h3>{item.site_name}</h3><Badge group="reports" value={item.report_status} /></div>
        <p>{`${range(item)} · ส่งภายใน ${timeLabel(item.due_at)}`}</p>
        <TextLink href={link('ctc', { site: item.site_id, id: item.id })}>{item.can_edit ? 'เปิดรอบเพื่อส่งรายงาน' : 'ดูรายละเอียดรอบ'}</TextLink></article>) : <Empty message="ไม่มีรอบรายงานที่ค้าง" />}</Panel>,
    skills: <Panel title="ทักษะที่ฉันยังไม่ประเมิน" right={<TextLink href={link('skills')}>ดูทักษะทั้งหมด</TextLink>}>
      {open.length ? open.slice(0, 4).map((item) => <SkillSummary key={item.id} item={item} listing={null} teamSize={state.members.length} />) :
        state.demands.some((item) => item.status === 'open') ? <Empty message="คุณประเมินทักษะครบแล้ว" /> :
          <><Empty message="ยังไม่มีหัวข้อทักษะที่ทีมต้องการ" /><div className="empty-action"><Action name="demand" title="เสนอทักษะแรก" /></div></>}</Panel>,
    updates: <Panel title="อัปเดตไซต์ล่าสุด" right={<TextLink href={link('ctc', { view: 'submitted' })}>ดูประวัติ</TextLink>}>
      {latest.length ? latest.slice(0, 4).map((item) => <article key={item.id} className="siteitem">
        <div className="itemtop"><div className="sitetitle"><div className="iconbox"><Icon name="site" /></div><div>
          <h3>{item.site_name}</h3><small>{`${item.customer_name} · ${range(item)}`}</small></div></div>{item.work_status && <Badge group="work" value={item.work_status} />}</div>
        <p className="excerpt">{item.summary}</p>
        <div className="itemfoot"><span>{`${item.author_name} · ${timeLabel(item.submitted_at)}`}</span>
          <TextLink href={link('ctc', { site: item.site_id, id: item.id })}>เปิดรายงาน</TextLink></div></article>) :
        <><Empty message="ยังไม่มีอัปเดตไซต์" /><div className="empty-action"><ButtonLink href={link('ctc')}>ไปหน้าอัปเดตไซต์</ButtonLink></div></>}</Panel>,
    ndp: <Panel title="ข้อเสนอ NDP ล่าสุด" right={<div className="row-actions">{canWriteProposals(state.user) && <Action name="proposal" title="เพิ่มข้อเสนอ NDP" />}
      <TextLink href={link('ndp')}>ดูข้อเสนอทั้งหมด</TextLink></div>}>
      {proposals.length ? proposals.slice(0, 3).map((item) => <ProposalSummary key={item.id} item={item} />) : <Empty message="ยังไม่มีข้อเสนอ" />}</Panel>,
  };
  const pending = <Mine state={state} next={props.next} />;
  if (!props.layout) return <>
    <Search />{pending}<Recent role={state.user.role} />
    <div className="overview-community">{blocks.community}</div>
    <div className="grid overview-grid">{blocks.waiting}{blocks.skills}{blocks.updates}{blocks.ndp}</div></>;
  const parts: Record<string, ReactNode> = { ...blocks, next: pending, recent: <Recent role={state.user.role} /> };
  return <><Search />{props.layout.order.filter((key) => !props.layout?.hidden.includes(key)).map((key) =>
    <div key={key} className={`home-block home-${key}`}>{parts[key]}</div>)}</>;
}

export function OverviewPage(props: OverviewProps) {
  return <>
    <header className="heading"><div className="heading-copy"><h1 tabIndex={-1}>ภาพรวมทีม</h1><p className="sub">{`วันนี้ ${props.todayLabel} · เวลาไทย`}</p></div>
      <div className="heading-action"><a className="btn primary guide-open" href="#guide"><Icon name="info" />สอนฉันทำ</a></div></header>
    {props.showWelcome && <Welcome tasks={props.firstTasks} />}
    <HelpBanner {...props.helpBanner} />
    <Blocks props={props} />
  </>;
}
