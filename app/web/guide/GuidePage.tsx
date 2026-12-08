// The help centre: find help by job, by page or by the name on a button. The articles and lessons are the shell's copy;
// the start buttons (`data-tour`) and the search box (`data-search-input`) are answered by the shell.
import type { ReactNode } from 'react';
import { link } from '../shared/format';
import { Action, Description, Empty, Heading, Panel, Pill, SearchBox } from '../shared/kit';
import { ButtonLink } from '../shared/ui';
import type { GuideLesson, GuideTopic, TourPref } from '../../shared/types/guide';

export interface GuidePageProps {
  query: string; topics: GuideTopic[]; pageNames: Record<string, string>; routes: Record<string, string>; lessons: GuideLesson[]; pref: TourPref;
  firstTasks: Array<[string, string]>; commonTasks: string[]; pagesWithSpace: string[]; pageIds: string[];
  /** What this person may use: the role notes of the articles. */
  can: { manager: boolean; admin: boolean; lead: boolean };
  teamHelp: { intro?: string; contact?: string } | null; support: string;
}

const roleNotes = { manager: 'เฉพาะหัวหน้าทีมและผู้ดูแล', admin: 'เฉพาะผู้ดูแล', lead: 'เฉพาะหัวหน้าทีม' } as const;

const StartButton = ({ id, title, kind = 'secondary', tour = 'start' }: { id: string; title: string; kind?: string; tour?: string }) =>
  <button type="button" className={`btn ${kind}`} data-tour={tour} data-id={id}>{title}</button>;

/** Only an address inside this app is offered as the way back. */
function returnTo(query: URLSearchParams, pageIds: string[]): string {
  const from = query.get('from') ?? '';
  const page = /^#([a-z-]+)(\?|$)/.exec(from)?.[1];
  return page !== 'guide' && page && pageIds.includes(page) ? from : '';
}

function Article({ topic, props, open = false }: { topic: GuideTopic; props: GuidePageProps; open?: boolean }) {
  const roleNote = topic.who ? roleNotes[topic.who] : '';
  const allowed = topic.who ? props.can[topic.who] : true;
  const lesson = props.lessons.find((item) => item.topics?.includes(topic.id));
  const route = props.routes[topic.page];
  const pageName = props.pageNames[topic.page] ?? '';
  const search = [topic.title, pageName, topic.when, topic.buttons.replaceAll('|', ' '), topic.also].join(' ');
  const goes = route && (!roleNote || allowed) && (topic.page !== 'admin' || props.can.manager) && (topic.page !== 'settings' || props.can.manager);
  return <details className="help-topic" id={`topic-${topic.id}`} data-search-text={search} open={open}>
    <summary><span>{topic.title}</span>{roleNote && <Pill label={roleNote} color="blue" />}{' '}<small className="sub">{pageName}</small></summary>
    <div className="lesson-body">{roleNote && !allowed && <p className="work-permission">บัญชีของคุณยังใช้ปุ่มในหัวข้อนี้ไม่ได้ อ่านไว้เพื่อรู้ว่าต้องขอใคร</p>}
      <p><b>ใช้เมื่อ:</b> {topic.when}</p>
      <ol>{topic.steps.map((step, index) => <li key={index}>{step}</li>)}</ol>
      <p><b>หลังทำ:</b> {topic.after}</p>
      <p><b>ถ้าไม่เห็นปุ่มหรือทำต่อไม่ได้:</b> {topic.missing}</p>
      <p><b>ปุ่มและช่องในหัวข้อนี้</b></p>
      <ul className="help-buttons">{topic.buttons.split('|').map((name, index) => <li key={index}>{name.replaceAll('*', '…')}</li>)}</ul>
      <div className="row-actions">{lesson && <StartButton id={lesson.id} title={'สอนฉันทำ: ' + lesson.title} kind="primary" />}
        {goes && <ButtonLink href={route}>{'ไปหน้า ' + pageName}</ButtonLink>}</div></div></details>;
}

function Shell({ title, intro, tab, props, children }: { title: string; intro: string; tab: string; props: GuidePageProps; children: ReactNode }) {
  const query = new URLSearchParams(props.query);
  const from = returnTo(query, props.pageIds);
  const kept: Record<string, string> = from ? { from } : {};
  const tabs: Array<[string, string]> = [['', 'อยากทำอะไร'], ['pages', 'วิธีใช้แต่ละหน้า'], ['buttons', 'ค้นชื่อปุ่ม']];
  return <>
    <Heading title={title} description={intro} art="welcome" right={from ? <ButtonLink href={from} kind="primary">กลับไปงานเดิม</ButtonLink> : undefined} />
    <nav className="filter-links" aria-label="วิธีหาคำตอบ">{tabs.map(([id, name]) =>
      <a key={id} href={link('guide', id ? { tab: id, ...kept } : kept)} aria-current={id === tab ? 'true' : undefined}>{name}</a>)}</nav>
    {children}</>;
}

const topicsOf = (props: GuidePageProps, page: string): GuideTopic[] => props.topics.filter((topic) => topic.page === page);

function ByPage({ page, props }: { page: string; props: GuidePageProps }) {
  const own = [...new Set([...topicsOf(props, page), ...(props.pagesWithSpace.includes(page) ? topicsOf(props, 'space') : []),
    ...props.topics.filter((topic) => topic.pages?.includes(page))])];
  return <Shell title={'วิธีใช้: ' + props.pageNames[page]} intro="เปิดหัวข้อที่ตรงกับสิ่งที่อยากทำ" tab="pages" props={props}>
    <Panel title="ในหน้านี้" symbol="document">{own.map((topic, index) => <Article key={topic.id} topic={topic} props={props} open={index === 0} />)}</Panel>
    {page !== 'common' && <Panel title={props.pageNames.common ?? ''} symbol="info">{topicsOf(props, 'common').map((topic) => <Article key={topic.id} topic={topic} props={props} />)}</Panel>}
  </Shell>;
}

function PageList({ props }: { props: GuidePageProps }) {
  const from = returnTo(new URLSearchParams(props.query), props.pageIds);
  return <Shell title="วิธีใช้" intro="เลือกหน้าที่อยากรู้ว่ามีปุ่มอะไรบ้าง" tab="pages" props={props}>
    <Panel title="เลือกหน้า" symbol="document"><div className="section-body help-pages">{Object.entries(props.pageNames).map(([id, name]) =>
      <ButtonLink key={id} href={link('guide', from ? { page: id, from } : { page: id })}>{name}</ButtonLink>)}</div></Panel></Shell>;
}

function ButtonSearch({ props }: { props: GuidePageProps }) {
  const query = new URLSearchParams(props.query);
  return <Shell title="วิธีใช้" intro="พิมพ์ชื่อปุ่มที่เห็นบนจอ หรือสิ่งที่อยากทำ" tab="buttons" props={props}>
    <div className="page-tools"><SearchBox label="ค้นชื่อปุ่มหรือสิ่งที่อยากทำ" placeholder="เช่น ลบ กู้คืน เดือนถัดไป ดูงานของเพื่อน" value={query.get('q') ?? ''} /></div>
    <p className="sub" role="status" data-result-count></p>
    <div id="search-results" className="help-results">{props.topics.map((topic) => <Article key={topic.id} topic={topic} props={props} />)}
      <div data-no-match hidden><Empty message="ไม่พบหัวข้อ ลองคำสั้นลง หรือกด “แจ้งปัญหา” บอกชื่อปุ่มที่หา" illustrated />
        <div className="empty-action"><Action name="clear-search" title="ล้างคำค้น" /><ButtonLink href={link('report', { from: 'guide' })}>แจ้งปัญหา</ButtonLink></div></div></div>
  </Shell>;
}

function Home({ props }: { props: GuidePageProps }) {
  const { pref, lessons, teamHelp } = props;
  const resume = pref.lesson ? lessons.find((lesson) => lesson.id === pref.lesson) : undefined;
  return <Shell title="วิธีใช้" intro="อ่านเอง หรือกด “สอนฉันทำ” ให้พาไปทีละขั้น" tab="" props={props}>
    {(teamHelp?.intro || teamHelp?.contact) && <Panel title="ข้อความจากทีม" symbol="info"><div className="section-body">
      {teamHelp.intro && <p className="evidence">{teamHelp.intro}</p>}{teamHelp.contact && <p>{`ถามได้ที่ ${teamHelp.contact}`}</p>}</div></Panel>}
    {resume && <p className="work-permission">{`ค้างอยู่ที่ “${resume.title}” ขั้นที่ ${pref.step + 1}`}{' '}<StartButton id={resume.id} title="กลับมาเรียนต่อ" kind="primary" tour="resume" /></p>}
    <Panel title="เริ่มจากงานไหนดี" symbol="info"><div className="section-body"><div className="row-actions" id="first-tasks">{props.firstTasks.map(([id, title], index) =>
      <StartButton key={id} id={id} title={title} kind={index ? 'secondary' : 'primary'} />)}</div></div></Panel>
    <Panel title="งานที่ใช้บ่อย" symbol="document">{props.commonTasks.map((id) => props.topics.find((topic) => topic.id === id)).filter((topic): topic is GuideTopic => Boolean(topic))
      .map((topic) => <Article key={topic.id} topic={topic} props={props} />)}</Panel>
    <Panel title="บทเรียนทั้งหมด" symbol="document">{lessons.map((lesson) => <details key={lesson.id} className="lesson" id={`lesson-${lesson.id}`}>
      <summary><span>{lesson.title}</span>{pref.done.includes(lesson.id) && <Pill label="เรียนแล้ว" color="green" symbol="status-success" />}{' '}<small className="sub">{lesson.about}</small></summary>
      <div className="lesson-body"><p><b>ต้องเตรียม:</b> {lesson.prepare}</p>
        <ol>{lesson.steps.map((step, index) => <li key={index}><b>{step.title}</b>{' — '}{step.text}</li>)}</ol>
        <p><b>ทำเสร็จจะเห็น:</b> {lesson.result}</p><p><b>ไปต่อไม่ได้:</b> {lesson.stuck}</p>
        <StartButton id={lesson.id} title={'สอนฉันทำ: ' + lesson.title} kind="primary" /></div></details>)}</Panel>
    <Panel title="คำที่เจอบ่อย" symbol="info"><dl className="metadata section-body">
      <Description title="CTC" text="งานดูแลไซต์ลูกค้าเดิม" /><Description title="NDP" text="ข้อเสนอและการทดลองเพื่อพัฒนางานใหม่" />
      <Description title="AAR" text="After Action Review คือสรุปบทเรียนหลังจบงาน" /><Description title="POC" text="Proof of Concept คือการทดลองว่าแนวคิดใช้ได้จริงไหม" />
      <Description title="Insight" text="ข้อสังเกตหรือเคล็ดลับจากการทำงาน" /><Description title="Agenda" text="ปฏิทินแบบเรียงเป็นรายการตามวัน" /></dl></Panel>
    <Panel title="ยังติดอยู่" symbol="discussion"><div className="section-body"><p>{`ติดต่อ: ${props.support || 'ผู้ดูแลทีม BAAI'}`}</p>
      <ButtonLink href={link('report', { from: 'guide' })}>แจ้งปัญหา</ButtonLink></div></Panel>
  </Shell>;
}

export function GuidePage(props: GuidePageProps) {
  const query = new URLSearchParams(props.query);
  const topic = props.topics.find((item) => item.id === query.get('topic'));
  if (topic) {
    return <Shell title={'วิธีใช้: ' + topic.title} intro="ทำตามทีละข้อ" tab="" props={props}>
      <Panel title={props.pageNames[topic.page] ?? ''} symbol="document"><Article topic={topic} props={props} open /></Panel></Shell>;
  }
  const page = query.get('page');
  if (page && Object.hasOwn(props.pageNames, page)) return <ByPage page={page} props={props} />;
  if (query.get('tab') === 'pages') return <PageList props={props} />;
  if (query.get('tab') === 'buttons') return <ButtonSearch props={props} />;
  return <Home props={props} />;
}
