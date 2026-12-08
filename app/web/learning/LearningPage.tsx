// The learning page: its tabs and frame, then the places the sections below are drawn into. The portfolio, my records,
// the sharing table, the timeline and the monthly view are fetched by the shell and drawn into these places.
import { link } from '../shared/format';
import { Action, Heading, LoadingBlock, Options, PageTabs, Panel } from '../shared/kit';
import { ButtonLink } from '../shared/ui';

export interface LearningPageProps {
  query: string; user: { id: string; role: string }; months: Array<[string, string]>; thisMonth: string;
}

const Loading = ({ label }: { label: string }) => <LoadingBlock label={label} />;

export function LearningPage({ query: queryText, user, months, thisMonth }: LearningPageProps) {
  const query = new URLSearchParams(queryText);
  const canSeeSharing = user.role !== 'member';
  const month = query.get('month') || thisMonth;
  const tab = query.get('tab');
  const member = query.get('member');
  if (!tab && member && member !== user.id && user.role !== 'lead') {
    return <><Heading title="พอร์ตของเพื่อนร่วมทีม" description="ผลงานเด่น ทักษะ และเรื่องที่สอบถามได้" art="skills" />
      <div id="portfolio" aria-live="polite"><Loading label="กำลังโหลดพอร์ต…" /></div></>;
  }
  const top = <>
    <Heading title="การแชร์และการเรียนรู้" description="บันทึกหลักสูตรหรือใบรับรองของคุณ และดูผลงานที่ทีมแชร์เพื่อหาคนสอบถาม"
      right={<Action name="learning" title="เพิ่มการเรียนรู้" kind="primary" />} art="skills" />
    <p><ButtonLink href={link('members')} icon="team">ดูพอร์ตเพื่อนร่วมทีม</ButtonLink></p>
    <PageTabs page="learning" query={query} label="มุมมองการเรียนรู้" tabs={[['', 'พอร์ต'], ['timeline', 'Timeline'], ...(canSeeSharing ? [['monthly', 'ภาพรวมรายเดือน'] as [string, string]] : [])]} />
  </>;
  if (tab === 'timeline') {
    return <>{top}<Panel title="Timeline รายเดือน"><div className="section-body" id="timeline-results" aria-live="polite"><Loading label="กำลังโหลดกิจกรรม…" /></div></Panel></>;
  }
  if (canSeeSharing && tab === 'monthly') {
    return <>{top}<Panel title="ภาพรวมการแชร์รายเดือน"><div className="section-body" id="monthly-results" aria-live="polite"><Loading label="กำลังโหลดจำนวนรายเดือน…" /></div></Panel></>;
  }
  return <>{top}
    <div id="portfolio" aria-live="polite"><Loading label="กำลังโหลดพอร์ต…" /></div>
    {!query.get('edit') && <>
      <div id="learning-results" aria-live="polite"><Loading label="กำลังโหลดพอร์ตการเรียนรู้…" /></div>
      {canSeeSharing && <>
        <Panel title="การแชร์รายคน" symbol="dashboard"><div className="section-body">
          <div className="select-control"><label htmlFor="select-month">เดือน (เวลาไทย)</label>
            <select id="select-month" data-filter="month" defaultValue={month}><Options values={months} /></select></div>
          <p className="field-hint">นับเฉพาะโพสต์ที่เผยแพร่อยู่ ไม่รวมฉบับร่างและโพสต์ที่จัดเก็บ เรียงตามชื่อ</p>
          <div id="sharing-results" aria-live="polite"><Loading label="กำลังโหลดจำนวนการแชร์…" /></div></div></Panel>
        <div id="learning-team" aria-live="polite" /></>}</>}
  </>;
}
