// The community list and one topic. The "⋯" menu, the delete and reply buttons, the helpful vote and the search form are
// the shell's (`data-action`, `#community-search`), so they work here as on the old screen.
import { link } from '../shared/format';
import { Action, Empty, Panel, Pill, PostMenu, SourceRequests, TextLink, TrashButton, isManager, timeLabel } from '../shared/kit';
import { ButtonLink, Icon } from '../shared/ui';
import type { HelpRequest } from '../../shared/types/state';
import type { CommunityList, CommunityReply, CommunityThread, CommunityTopic } from '../../shared/types/community';

export interface CommunityPageProps {
  data: CommunityList | CommunityThread; query: string; user: { id: string; role: string };
  requests: HelpRequest[]; openPortfolios: string[]; personHref: (id: string) => string;
}

const categories: Record<string, { title: string; description: string; icon: string }> = {
  question: { title: 'ถาม–ตอบ', description: 'ขอคำแนะนำจากเพื่อนร่วมทีม', icon: 'discussion' },
  knowledge: { title: 'แชร์ความรู้', description: 'เล่าวิธีทำงานและบทเรียนที่นำไปใช้ได้', icon: 'document' },
  idea: { title: 'ไอเดีย', description: 'ชวนคุยเรื่องที่จะลองทำด้วยกัน', icon: 'idea' },
};

const withParams = (params: URLSearchParams, change: (next: URLSearchParams) => void): string => {
  const next = new URLSearchParams(params);
  change(next);
  return link('community', next);
};

function Pagination({ params, page, hasMore, name }: { params: URLSearchParams; page: number; hasMore: boolean; name: string }) {
  if (page === 1 && !hasMore) return null;
  const to = (value: number) => withParams(params, (next) => value === 1 ? next.delete(name) : next.set(name, String(value)));
  return <nav className="forum-pages" aria-label="เปลี่ยนหน้า">
    {page > 1 && <ButtonLink href={to(page - 1)}>หน้าก่อน</ButtonLink>}<span>{`หน้า ${page}`}</span>
    {hasMore && <ButtonLink href={to(page + 1)}>หน้าถัดไป</ButtonLink>}</nav>;
}

export function Row({ topic, params = new URLSearchParams(), user, withSolutionLink = true }: { topic: CommunityTopic; params?: URLSearchParams; user: CommunityPageProps['user']; withSolutionLink?: boolean }) {
  const category = categories[topic.category];
  return <article className="forum-row">
    <span className="forum-avatar" aria-hidden="true">{Array.from(topic.author_name)[0] ?? ''}</span>
    <PostMenu type="topic" id={topic.id} title={topic.title} authorId={topic.author_id} user={user} />
    <div className="forum-summary">
      <div className="forum-labels"><Pill label={category?.title ?? topic.category} color={topic.category} />
        {topic.solution_reply_id && <Pill label="มีคำตอบที่ช่วยได้" color="green" symbol="status-success" />}
        {topic.status === 'closed' && <Pill label="ปิดรับคำตอบ" />}{topic.pinned_at && <Pill label="ปักหมุด" color="blue" />}
        {topic.hidden_at && <Pill label="ซ่อนอยู่ · เห็นเฉพาะผู้ดูแลและหัวหน้าทีม" color="red" />}</div>
      <h3><a href={withParams(params, (next) => { next.set('id', topic.id); next.delete('replies'); })}>{topic.title}</a></h3>
      {topic.body && <p className="forum-excerpt">{topic.body}</p>}
      <div className="forum-meta"><span>{topic.author_name}</span><span>{timeLabel(topic.last_activity_at)}</span></div>
    </div>
    <div className="forum-counts">
      <span><Icon name="discussion" />{`${topic.reply_count} คำตอบ`}</span>
      {withSolutionLink && topic.solution_reply_id && <TextLink href={link('community', { id: topic.id, focus: 'solution' })}>ไปที่คำตอบที่เลือก</TextLink>}
      {topic.helpful_count > 0 && <span><Icon name="status-success" />{`${topic.helpful_count} เป็นประโยชน์`}</span>}
    </div>
  </article>;
}

function AnswerFilters({ data, params }: { data: CommunityList; params: URLSearchParams }) {
  const current = params.get('answers') ?? '';
  const entries: Array<[string, string, keyof CommunityList['answer_counts']]> = [['', 'ทั้งหมด', 'all'], ['none', 'ยังไม่มีคำตอบ', 'none'], ['replied', 'มีคนตอบแล้ว', 'replied'], ['solved', 'พบคำตอบแล้ว', 'solved']];
  return <nav className="filter-links" aria-label="การตอบ">{entries.map(([key, label, count]) =>
    <a key={key} href={withParams(params, (next) => { next.delete('page'); if (key) next.set('answers', key); else next.delete('answers'); })}
      aria-current={key === current ? 'true' : undefined}>{`${label} ${data.answer_counts[count]}`}</a>)}</nav>;
}

function Listing({ data, params, user }: { data: CommunityList; params: URLSearchParams; user: CommunityPageProps['user'] }) {
  const current = params.get('category') ?? '';
  const resolution = params.get('resolution') ?? '';
  const rail: Array<[string, { title: string; description?: string; icon: string }]> = [['', { title: 'ทุกหมวด', icon: 'dashboard' }], ...Object.entries(categories)];
  const states: Array<[string, string]> = [['', 'คำถามทั้งหมด'], ['unresolved', 'รอคำตอบที่ช่วยได้'], ['resolved', 'มีคำตอบที่ช่วยได้']];
  return <div className="community-layout">
    <div className="community-feed">
      <form className="forum-search" id="community-search"><div><label htmlFor="community-q">ค้นหากระทู้</label>
        <input id="community-q" type="search" name="q" maxLength={120} defaultValue={params.get('q') ?? ''} placeholder="หัวข้อหรือข้อความในกระทู้" /></div>
        <button type="submit" className="btn secondary"><Icon name="search" />ค้นหา</button></form>
      <AnswerFilters data={data} params={params} />
      {current === 'question' && <nav className="filter-links forum-resolution" aria-label="สถานะคำตอบ">{states.map(([key, label]) =>
        <a key={key} href={withParams(params, (next) => { next.delete('page'); if (key) next.set('resolution', key); else next.delete('resolution'); })}
          aria-current={key === resolution ? 'true' : undefined}>{label}</a>)}</nav>}
      <Panel title="กระทู้ล่าสุด" symbol="discussion">
        {data.topics.length ? data.topics.map((topic) => <Row key={topic.id} topic={topic} params={params} user={user} />) :
          <Empty message={params.toString() ? 'ไม่พบกระทู้ตามตัวกรองนี้' : 'ยังไม่มีกระทู้ กด “ตั้งกระทู้ใหม่” เพื่อเริ่ม'} illustrated />}
        <Pagination params={params} page={data.page} hasMore={data.has_more} name="page" /></Panel>
    </div>
    <aside className="forum-rail panel"><header className="panelhead"><h2>หมวดกระทู้</h2></header><nav aria-label="หมวดกระทู้">{rail.map(([key, category]) =>
      <a key={key} href={withParams(params, (next) => { next.delete('page'); if (key !== 'question') next.delete('resolution'); if (key) next.set('category', key); else next.delete('category'); })}
        aria-current={key === current ? 'true' : undefined}><Icon name={category.icon} />
        <span><strong>{category.title}</strong>{category.description && <small>{category.description}</small>}</span></a>)}</nav></aside>
  </div>;
}

function Person({ id, name, props }: { id: string; name: string; props: CommunityPageProps }) {
  return props.openPortfolios.includes(id) ? <a className="textbtn" href={props.personHref(id)}>{name}</a> : <>{name}</>;
}

function Thread({ data, params, props }: { data: CommunityThread; params: URLSearchParams; props: CommunityPageProps }) {
  const { topic, replies, solution } = data;
  const { user } = props;
  const back = withParams(params, (next) => { next.delete('id'); next.delete('replies'); });
  const nextStatus = topic.status === 'open' ? 'closed' : 'open';
  const canChoose = topic.category === 'question' && topic.author_id === user.id;
  const Reply = ({ reply, marked = false }: { reply: CommunityReply; marked?: boolean }) => <article className={`forum-reply${marked ? ' forum-reply-solution' : ''}`}>
    <div className="forum-meta"><strong><Person id={reply.author_id} name={reply.author_name} props={props} /></strong><span>{timeLabel(reply.created_at)}</span></div>
    <p className="forum-body">{reply.body}</p>
    {canChoose && <div className="row-actions"><button type="button" className="btn secondary" data-action="topic-solution" data-id={topic.id} data-reply-id={reply.id} data-accepted={String(!marked)}>
      {marked ? 'ยกเลิกการเลือกคำตอบ' : 'เลือกเป็นคำตอบที่ช่วยได้'}</button></div>}
    <div className="row-actions">{isManager(user.role) && <TrashButton type="reply" id={reply.id} label="ลบคำตอบ" />}</div></article>;
  const others = replies.filter((reply) => reply.id !== solution?.id);
  return <div className="forum-thread">
    <ButtonLink href={back}>กลับไปยังกระทู้ทั้งหมด</ButtonLink>
    <Panel title={topic.title} symbol="discussion"><div className="section-body">
      <PostMenu type="topic" id={topic.id} title={topic.title} authorId={topic.author_id} user={user} />
      <div className="forum-labels"><Pill label={categories[topic.category]?.title ?? topic.category} color={topic.category} /></div>
      <div className="forum-meta"><strong><Person id={topic.author_id} name={topic.author_name} props={props} /></strong><span>{timeLabel(topic.created_at)}</span></div>
      <p className="forum-body">{topic.body}</p>
      <div className="row-actions forum-actions">
        <button type="button" className="btn secondary" data-action="topic-helpful" data-id={topic.id} aria-pressed={Boolean(topic.helpful_by_me)}>
          <Icon name="status-success" />เป็นประโยชน์ <span>{topic.helpful_count}</span></button>
        {topic.status === 'open' ? <Action name="reply" title="เขียนคำตอบ" id={topic.id} kind="primary" /> : <Pill label="ปิดรับคำตอบแล้ว" />}
        <ButtonLink href={link('help', { from: `community:${topic.id}` })}>หาคนช่วย</ButtonLink>
        {isManager(user.role) && <button type="button" className="btn secondary" data-action="topic-status" data-id={topic.id} data-status={nextStatus}>
          {nextStatus === 'closed' ? 'ปิดรับคำตอบ' : 'เปิดรับคำตอบอีกครั้ง'}</button>}
      </div>
      <SourceRequests requests={props.requests} userId={user.id} kind="community" id={topic.id} /></div></Panel>
    {solution && <Panel title="คำตอบที่เจ้าของกระทู้เลือก" symbol="status-success"><Reply reply={solution} marked /></Panel>}
    <Panel title={`คำตอบล่าสุด · ${topic.reply_count}`}>
      {others.length ? others.map((reply) => <Reply key={reply.id} reply={reply} />) : <Empty message={solution ? 'ไม่มีคำตอบอื่นในหน้านี้' : 'ยังไม่มีคำตอบในกระทู้นี้'} />}
      <Pagination params={params} page={data.page} hasMore={data.has_more} name="replies" /></Panel>
  </div>;
}

export function CommunityPage(props: CommunityPageProps) {
  const params = new URLSearchParams(props.query);
  return 'topics' in props.data ? <Listing data={props.data} params={params} user={props.user} /> : <Thread data={props.data} params={params} props={props} />;
}
