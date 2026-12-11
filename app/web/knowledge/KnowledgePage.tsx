// The knowledge library: a page of posts with its filters, and one post with its comments. The search form
// (`data-knowledge-search`), the topic map, related posts and attachments are the shell's, filled into empty leaves.
// Likes, saving, sharing and comments are the shell's buttons and form (`data-action`, `data-comment-form`).
import type { ReactNode } from 'react';
import { dateLabel, link, monthTitle } from '../shared/format';
import {
  Action, Description, Empty, EvidenceSlot, LoadingBlock, Options, Panel, Pill, PostMenu, TextLink, isManager, timeLabel, validMonth,
} from '../shared/kit';
import { ButtonLink, Icon } from '../shared/ui';
import { RichText } from '../shared/rich';
import type { KnowledgeComment, KnowledgeList, KnowledgePost, KnowledgePostSummary } from '../../shared/types/knowledge';

export type KnowledgePageName = 'knowledge' | 'aar' | 'my-knowledge';
export interface KnowledgePageProps {
  data: KnowledgeList | KnowledgePost; page: KnowledgePageName; query: string;
  user: { id: string; role: string }; members: Array<{ id: string; display_name: string }>;
  openPortfolios: string[]; personHref: (id: string) => string;
  originalSource: (url: string) => { href: string; label: string };
}

const types: Record<string, string> = { insight: 'Insight', research: 'Research', poc: 'POC', aar: 'AAR' };
const typeOptions = Object.entries(types);
const typeColors: Record<string, string> = { insight: 'green', research: 'blue', poc: 'orange' };
const statuses: Record<string, [string, string]> = { draft: ['ฉบับร่าง', 'orange'], archived: ['จัดเก็บแล้ว', 'gray'], published: ['เผยแพร่แล้ว', 'green'] };
const sources: Array<[string, string]> = [['ctc', 'CTC'], ['ndp', 'NDP']];

const withParams = (page: string, params: URLSearchParams, change: (next: URLSearchParams) => void): string => {
  const next = new URLSearchParams(params);
  change(next);
  return link(page, next);
};

const Tags = ({ tags }: { tags: string[] }) => tags.length ? <ul className="knowledge-tags" aria-label="แท็ก">{tags.map((tag) =>
  <li key={tag}><a href={link('knowledge', { tag })}>{tag}</a></li>)}</ul> : null;

const Person = ({ id, name }: { id: string | null; name: string }) => id ? <a href={link('knowledge', { author: id })}>{name}</a> : <>{name}</>;

const TypeLabels = ({ post, withStatus }: { post: KnowledgePostSummary; withStatus: boolean }) => <>
  <Pill label={types[post.type] ?? post.type} color={typeColors[post.type] ?? ''} />
  {post.source && <Pill label={post.source.toUpperCase()} />}
  {withStatus && <Pill label={statuses[post.status]?.[0] ?? post.status} color={statuses[post.status]?.[1] ?? ''} />}
</>;

function Card({ post, page, params, user }: { post: KnowledgePostSummary; page: string; params: URLSearchParams; user: KnowledgePageProps['user'] }) {
  return <article className="knowledge-card">
    <PostMenu type="knowledge" id={post.id} title={post.title} authorId={post.author_id} user={user} />
    <div className="knowledge-card-labels"><TypeLabels post={post} withStatus={post.status !== 'published'} /></div>
    <h2><a href={withParams(page, params, (next) => next.set('id', post.id))}>{post.title}</a></h2>
    {post.summary && <p className="knowledge-summary">{post.summary}</p>}
    <Tags tags={post.tags} />
    {(post.context || post.contact_name) && <p className="knowledge-lesson">{post.context && <span>{post.context}</span>}
      {post.contact_name && <span>ถามต่อ: <Person id={post.contact_id ?? null} name={post.contact_name} /></span>}</p>}
    <p className="knowledge-meta">โดย <Person id={post.author_id} name={post.author_name} />{` · แก้ไข ${dateLabel(post.updated_at)}`}</p>
  </article>;
}

export function SearchField({ query }: { query: string }) {
  const narrow = typeof matchMedia === 'function' && matchMedia('(max-width: 480px)').matches;
  return <div className="knowledge-query"><label htmlFor="knowledge-query">ค้นหาความรู้</label>
    <div className="knowledge-query-input"><Icon name="search" /><input type="search" id="knowledge-query" name="q" defaultValue={query} maxLength={120}
      placeholder={narrow ? 'ค้นจากปัญหาหรือเครื่องมือ' : 'ค้นจากปัญหา เครื่องมือ โปรเจกต์ หรือรหัสไซต์'} /></div></div>;
}

const chipOrder = ['aar', 'insight', 'research', 'poc'];

// The type is chosen with links, so the choice is in the address and survives going back.
function TypeChips({ page, params }: { page: string; params: URLSearchParams }) {
  const current = params.get('type') ?? '';
  const chip = (value: string, label: string) => <a key={value || 'all'} aria-current={current === value ? 'true' : undefined}
    href={withParams(page, params, (next) => { if (value) next.set('type', value); else next.delete('type'); next.delete('page'); })}>{label}</a>;
  return <nav className="knowledge-chips" aria-label="ประเภทเนื้อหา">{chip('', 'ทั้งหมด')}{chipOrder.map((value) => chip(value, types[value] ?? value))}</nav>;
}

function Filter({ name, title, value, choices, placeholder }: { name: string; title: string; value: string | null; choices: Array<[string, string]>; placeholder: string }) {
  return <div className="knowledge-filter"><label htmlFor={`knowledge-${name}`}>{title}</label>
    <select id={`knowledge-${name}`} name={name} defaultValue={value ?? ''}><Options values={choices} placeholder={placeholder} /></select></div>;
}

function Filters({ data, page, params, members }: { data: KnowledgeList; page: string; params: URLSearchParams; members: KnowledgePageProps['members'] }) {
  const archived = params.get('status') === 'archived';
  const clear: Record<string, string> = archived ? { status: 'archived' } : params.has('saved') ? { saved: '1' } : {};
  const tags = [...data.tags];
  const selectedTag = params.get('tag');
  if (selectedTag && !tags.includes(selectedTag)) tags.push(selectedTag);
  const authors: Array<[string, string]> = members.map((member) => [member.id, member.display_name]);
  const selectedAuthor = params.get('author');
  if (selectedAuthor && !authors.some(([id]) => id === selectedAuthor)) {
    authors.push([selectedAuthor, data.posts.find((post) => post.author_id === selectedAuthor)?.author_name || 'ผู้แชร์ที่เลือก']);
  }
  const pieces = ([
    ['q', 'คำค้น', params.get('q')],
    ['type', 'ประเภท', page === 'aar' ? null : types[params.get('type') ?? '']],
    ['tag', 'แท็ก', selectedTag],
    ['source', 'ที่มา', sources.find(([key]) => key === params.get('source'))?.[1]],
    ['author', 'ผู้แชร์', authors.find(([id]) => id === selectedAuthor)?.[1]],
    ['month', 'เดือนที่เผยแพร่', validMonth(params.get('month')) && monthTitle(params.get('month') ?? '')],
  ] as Array<[string, string, string | null | undefined | false]>).filter(([, , value]) => value);
  return <form className="knowledge-filters" data-knowledge-search={page} role="search">
    <div className="knowledge-search-row"><SearchField query={params.get('q') ?? ''} /><button type="submit" className="btn primary">ค้นหา</button></div>
    {page === 'aar' ? <p className="knowledge-fixed-type">ประเภท <strong>AAR</strong></p> : <TypeChips page={page} params={params} />}
    {page !== 'aar' && params.has('type') && <input type="hidden" name="type" defaultValue={params.get('type') ?? ''} />}
 
    <details className="knowledge-secondary-filters" open={params.has('tag') || params.has('source') || Boolean(selectedAuthor) ? true : undefined}>
      <summary>ตัวกรองเพิ่มเติม</summary>
      <div className="knowledge-filter-row">
        <Filter name="tag" title="แท็ก" value={selectedTag} choices={tags.map((tag): [string, string] => [tag, tag])} placeholder="ทุกแท็ก" />
        <Filter name="source" title="ที่มา" value={params.get('source')} choices={sources} placeholder="ทุกที่มา" />
        {page !== 'my-knowledge' && <Filter name="author" title="ผู้แชร์" value={selectedAuthor} choices={authors} placeholder="ทุกคน" />}</div>
      <button type="submit" className="btn secondary">ใช้ตัวกรอง</button>
    </details>
    {archived && <input type="hidden" name="status" defaultValue="archived" />}
    {params.has('month') && <input type="hidden" name="month" defaultValue={params.get('month') ?? ''} />}
    {params.has('saved') && <input type="hidden" name="saved" defaultValue="1" />}
    {pieces.length > 0 && <div className="knowledge-filter-actions">
      <ul className="knowledge-active-filters" aria-label="ตัวกรองที่ใช้อยู่">{pieces.map(([key, name, value]) =>
        <li key={key}><a href={withParams(page, params, (next) => { next.delete(key); next.delete('page'); })} aria-label={`ลบ${name} ${value}`}>
          {`${name} ${value} `}<span aria-hidden="true">×</span></a></li>)}<li><TextLink href={link(page, clear)}>ล้างตัวกรอง</TextLink></li></ul></div>}
  </form>;
}

function Pagination({ data, page, params }: { data: KnowledgeList; page: string; params: URLSearchParams }) {
  const current = data.page;
  const last = Math.ceil(data.total / data.per_page);
  if (current <= 1 && last <= 1) return null;
  const to = (value: number) => withParams(page, params, (next) => next.set('page', String(value)));
  return <nav className="knowledge-pagination" aria-label="หน้าผลค้นหา">
    {current > 1 && <ButtonLink href={to(Math.min(current - 1, last || 1))}>หน้าก่อน</ButtonLink>}<span>{`หน้า ${current}`}</span>
    {current < last && <ButtonLink href={to(current + 1)}>หน้าถัดไป</ButtonLink>}</nav>;
}

// Facts about my own lessons, in words. Counts only; nothing here ranks anyone.
function Facts({ data, page }: { data: KnowledgeList; page: string }) {
  const facts = page === 'my-knowledge' ? data.facts : undefined;
  if (!facts || !(facts.applied || facts.flagged_posts)) return null;
  const parts = [facts.applied ? `นำไปใช้แล้ว ${facts.applied} ครั้ง` : null, facts.flagged_posts ? `มีผู้แจ้งว่าควรแก้ ${facts.flagged_posts} โพสต์` : null].filter(Boolean);
  return <p className="knowledge-facts" role="status">{`บทเรียนของคุณ: ${parts.join(' · ')}`}</p>;
}

function Listing({ data, page, params, props }: { data: KnowledgeList; page: string; params: URLSearchParams; props: KnowledgePageProps }) {
  const active = ['q', 'type', 'tag', 'source', 'author', 'month'].some((key) => params.has(key));
  const archived = params.get('status') === 'archived';
  const query = params.get('q');
  const saved = params.has('saved');
  const emptyMessage = active ? (query ? `ไม่พบโพสต์สำหรับ “${query}”` : 'ไม่พบโพสต์ที่ตรงกับตัวกรอง') :
    saved ? 'ยังไม่มีโพสต์ที่บันทึกไว้ เปิดโพสต์แล้วเลือกบันทึกไว้อ่าน' : archived ? 'ยังไม่มีโพสต์ที่จัดเก็บ' :
      page === 'aar' ? 'ยังไม่มีบทเรียน AAR ลองแชร์บทเรียนจากงานล่าสุดของคุณ' : 'ยังไม่มีโพสต์ในรายการนี้ ลองแชร์เรื่องแรกของคุณ';
  const browsing = page === 'knowledge' && !active && !archived && !saved && data.page <= 1;
  return <>
    <Filters data={data} page={page} params={params} members={props.members} />
    {browsing && <nav className="knowledge-entries" aria-label="ทางเข้าด่วน">
      <a href={link('aar')}><strong>บทเรียนจากงานที่ผ่านมา</strong><span>อ่าน AAR จากโปรเจกต์และไซต์ก่อนหน้า</span></a>
      <a href={link('knowledge', { saved: '1' })}><strong>บันทึกไว้อ่าน</strong><span>เรื่องที่คุณเก็บไว้ดูทีหลัง</span></a></nav>}
    {isManager(props.user.role) && page === 'knowledge' && <div className="row-actions knowledge-admin">
      {archived ? <TextLink href={link('knowledge')}>ดูโพสต์ที่เผยแพร่</TextLink> : <TextLink href={link('knowledge', { status: 'archived' })}>ดูโพสต์ที่จัดเก็บ</TextLink>}
      <Action name="knowledge-merge" title="รวมแท็ก" /></div>}
    <Facts data={data} page={page} />
    <div className="knowledge-list-heading">
      {archived ? <h2>โพสต์ที่จัดเก็บ</h2> : saved ? <h2>โพสต์ที่บันทึกไว้</h2> : null}
      <p className="result-count" role="status">{`${data.total} รายการ`}</p>
      {page !== 'knowledge' || archived ? null : saved ? <TextLink href={link('knowledge')}>ดูโพสต์ทั้งหมด</TextLink> : <TextLink href={link('knowledge', { saved: '1' })}>ดูที่บันทึกไว้</TextLink>}
    </div>
    {data.posts.length ? <div className="knowledge-list">{data.posts.map((post) => <Card key={post.id} post={post} page={page} params={params} user={props.user} />)}</div> :
      <div className="knowledge-empty"><Empty message={emptyMessage} illustrated />
        {active && data.tags.length > 0 && <p className="knowledge-suggest">ลองดูแท็กเหล่านี้: {data.tags.slice(0, 6).map((tag) =>
          <a key={tag} href={link('knowledge', { tag })}>{tag}</a>)}</p>}</div>}
    <Pagination data={data} page={page} params={params} />
    {page === 'knowledge' && !archived && !saved && <details className="topic-map"><summary>สำรวจตามหัวข้อ</summary>
      <div id="topic-map" aria-live="polite"><LoadingBlock label="กำลังโหลดหัวข้อ…" /></div></details>}
    {data.recommended.length > 0 && <section className="panel knowledge-recommendations" aria-labelledby="knowledge-recommendations-title">
      <header className="panelhead"><h2 id="knowledge-recommendations-title"><Icon name="team" />คนที่น่าลองสอบถาม</h2></header>
      <ul>{data.recommended.map((person) => <li key={person.id}><strong><Person id={person.id} name={person.name} /></strong><p>{person.reason}</p></li>)}</ul></section>}
  </>;
}

const prose = (copy: string, key?: number) => <p key={key} className="knowledge-prose">{copy}</p>;
const rich = (copy: string, key?: number) => <RichText key={key} copy={copy} />;
// What a reader can reuse and what to watch for are lifted above the story, in every type.
const liftedHeadings = /^(?:## )?(นำไปใช้ต่อได้อย่างไร|ข้อควรระวัง)(?:[ \t]*[:：][ \t]*|\n)([\s\S]+)$/u;
const nextTimeMarker = /(?:^|[ \t]+)(ครั้งต่อไป(?:ให้|จะ|ควร)|ครั้งหน้า(?:ให้|จะ|ควร))/u;
const readingTitles: Record<string, string> = {
  aar: 'บทเรียนจากการทบทวนงาน', insight: 'พบอะไร และนำไปใช้ต่อได้ตรงไหน',
  research: 'ค้นเรื่องอะไร พบอะไร และข้อจำกัด', poc: 'ทดลองอะไร ผลเป็นอย่างไร และใช้ได้เมื่อใด',
};
const nextStep = (copy: string, key: number, title = 'สิ่งที่ควรทำครั้งหน้า', plain = false) =>
  <section key={key} className="knowledge-next-step"><h3>{title}</h3>{plain ? prose(copy) : rich(copy)}</section>;

function Reading({ post }: { post: KnowledgePost }) {
  if (!post.body) return <p className="sub">ฉบับร่างนี้ยังไม่มีเนื้อหา</p>;
  const paragraphs = post.body.trim().split(/\n\s*\n/u);
  // What to do next time comes first, so a reader meets the reusable lesson before the story.
  const next: ReactNode[] = [];
  const content = paragraphs.map((paragraph, index): ReactNode => {
    const lifted = liftedHeadings.exec(paragraph);
    if (lifted) {
      const text = (lifted[2] ?? '').trim();
      // An older AAR may end its caution with the "next time" sentence; that sentence keeps its own block.
      const tail = post.type === 'aar' && index === paragraphs.length - 1 ? nextTimeMarker.exec(text) : null;
      if (tail) {
        const start = tail.index + tail[0].length - (tail[1] ?? '').length;
        if (text.slice(0, start).trim()) next.push(nextStep(text.slice(0, start).trim(), index, lifted[1]));
        next.push(nextStep(text.slice(start).trim(), index + 0.5));
      } else next.push(nextStep(text, index, lifted[1], post.type !== 'aar'));
      return null;
    }
    if (post.type !== 'aar') return prose(paragraph, index);
    const heading = /^สิ่งที่ควรทำครั้งหน้า(?:[ \t]*[:：][ \t]*|\n)([\s\S]+)$/u.exec(paragraph);
    if (heading) {
      next.push(nextStep((heading[1] ?? '').trim(), index));
      return null;
    }
    // Older AARs may end with an action sentence rather than a separate heading.
    if (index === paragraphs.length - 1) {
      const marker = /(?:^|[ \t]+)(ครั้งต่อไป(?:ให้|จะ|ควร)|ครั้งหน้า(?:ให้|จะ|ควร))/u.exec(paragraph);
      if (marker) {
        const start = marker.index + marker[0].length - (marker[1] ?? '').length;
        const preceding = paragraph.slice(0, start).trim();
        next.push(nextStep(paragraph.slice(start).trim(), index));
        return preceding ? rich(preceding, index) : null;
      }
    }
    return rich(paragraph, index);
  });
  return <>{next}<section className="knowledge-detail-section"><h2>{readingTitles[post.type] ?? 'เนื้อหา'}</h2>{content}</section></>;
}

function OriginalLinks({ links, originalSource }: { links: string[]; originalSource: KnowledgePageProps['originalSource'] }) {
  const entries = links.filter((url) => {
    try { return ['https:', 'http:'].includes(new URL(url).protocol); } catch { return false; }
  });
  if (!entries.length) return null;
  return <section className="knowledge-detail-section"><h2>ลิงก์ต้นฉบับ</h2><ul className="knowledge-originals">{entries.map((url, index) => {
    const { href, label } = originalSource(url);
    return <li key={url + index}><a href={href} target="_blank" rel="noopener noreferrer"><Icon name="external-link" />
      <span>{`เปิดเอกสารต้นฉบับ${entries.length > 1 ? ` ${index + 1}` : ''}`}<small>{`${label} · เปิดในแท็บใหม่`}</small></span></a></li>;
  })}</ul></section>;
}

function Route({ post, userId }: { post: KnowledgePost; userId: string }) {
  const direct = post.published_at && post.published_at === post.created_at;
  const archived = post.status === 'archived';
  const steps: Array<[string, string, string]> = [
    ['ฉบับร่าง', post.status === 'draft' ? 'current' : 'done', direct ? 'เผยแพร่ตั้งแต่บันทึกครั้งแรก' : `สร้าง ${timeLabel(post.created_at)} · ${post.author_name}`],
    ['เผยแพร่', post.status === 'published' ? 'current' : post.published_at ? 'done' : 'next',
      post.published_at ? `เผยแพร่ ${timeLabel(post.published_at)} · ${post.author_name}` :
        post.author_id === userId ? 'ขั้นถัดไป: แก้ไขโพสต์แล้วเลือกเผยแพร่' : 'รอผู้แชร์เผยแพร่'],
    ...(archived ? [['จัดเก็บแล้ว', 'current', `${timeLabel(post.updated_at)}${post.archive_reason ? ' · ' + post.archive_reason : ''}`] as [string, string, string]] : []),
  ];
  const words: Record<string, [string, string]> = { done: ['ผ่านแล้ว', 'status-success'], current: ['ขั้นปัจจุบัน', 'status-pending'], next: ['ยังไม่ถึง', 'document'] };
  return <ol className="route-map" aria-label="เส้นทางการเผยแพร่">{steps.map(([title, key, detail]) =>
    <li key={title} className={`route-${key}`} aria-current={key === 'current' ? 'step' : undefined}>
      <details open={key === 'current' ? true : undefined}><summary><Icon name={words[key]?.[1] ?? ''} /><b>{title}</b>{' '}<span>{words[key]?.[0]}</span></summary><p>{detail}</p></details></li>)}</ol>;
}

function Comment({ comment, open, props }: { comment: KnowledgeComment; open: boolean; props: KnowledgePageProps }) {
  const own = comment.author_id === props.user.id;
  const removable = own || isManager(props.user.role);
  const person = props.openPortfolios.includes(comment.author_id) ? <a className="textbtn" href={props.personHref(comment.author_id)}>{comment.author_name}</a> : <>{comment.author_name}</>;
  return <li className="comment">
    <p className="knowledge-meta"><strong>{person}</strong>{` · ${timeLabel(comment.created_at)}${comment.updated_at === comment.created_at ? '' : ' · แก้ไขแล้ว'}`}</p>
    <p className="knowledge-prose">{comment.body}</p>
    {open && removable && <div className="row-actions">
      {own && <Action name="comment-edit" title="แก้ไขความคิดเห็น" id={comment.id} />}
      {own ? <Action name="comment-delete" title="ลบความคิดเห็น" id={comment.id} /> :
        <button type="button" className="btn secondary" data-action="trash" data-id={`knowledge_comment:${comment.id}`}>ลบความคิดเห็น</button>}</div>}
  </li>;
}

function Comments({ post, props }: { post: KnowledgePost; props: KnowledgePageProps }) {
  const open = post.status === 'published';
  if (!open && !post.comments.length) return null;
  return <section className="panel knowledge-comments" aria-labelledby="comments-title">
    <h2 id="comments-title" tabIndex={-1}>{`ความคิดเห็น (${post.comments.length})`}</h2>
    {post.comments.length ? <ul>{post.comments.map((comment) => <Comment key={comment.id} comment={comment} open={open} props={props} />)}</ul> :
      <p className="sub">ยังไม่มีความคิดเห็น ถามหรือแชร์ประสบการณ์เป็นคนแรกได้เลย</p>}
    {open && <form data-comment-form={post.id}><label htmlFor="comment-body">เพิ่มความคิดเห็น</label>
      <textarea id="comment-body" name="body" maxLength={2000} required />
      <div className="row-actions"><button type="submit" className="btn primary">ส่งความคิดเห็น</button></div></form>}
  </section>;
}

// Only the author and managers get the reasons, and the reasons carry no name.
function FlagReasons({ post }: { post: KnowledgePost }) {
  if (post.status !== 'published' || !post.flag_reasons.length) return null;
  return <section className="panel knowledge-flags" aria-labelledby="flags-title">
    <h2 id="flags-title">{`ผู้อ่านแจ้งว่าควรแก้ (${post.flag_reasons.length})`}</h2>
    <ul>{post.flag_reasons.map((item) => <li key={item.created_at + item.reason}><p className="knowledge-prose">{item.reason}</p>
      <p className="sub">{timeLabel(item.created_at)}</p></li>)}</ul>
    <p className="sub">ไม่แสดงชื่อผู้แจ้ง</p>
  </section>;
}

// The author and managers read how people used the lesson.
function AppliedNotes({ post }: { post: KnowledgePost }) {
  if (post.status !== 'published' || !post.applied_notes.length) return null;
  return <section className="panel knowledge-applied" aria-labelledby="applied-title">
    <h2 id="applied-title">{`เพื่อนนำไปใช้อย่างไร (${post.applied_notes.length})`}</h2>
    <ul>{post.applied_notes.map((item) => <li key={item.created_at + item.author_name}><p className="knowledge-prose">{item.note}</p>
      <p className="sub">{`${item.author_name} · ${timeLabel(item.created_at)}`}</p></li>)}</ul>
  </section>;
}

function Toggle({ name, pressed, symbol, label, id }: { name: string; pressed: boolean; symbol: string; label: string; id: string }) {
  return <button type="button" className="btn secondary" data-action={name} data-id={id} aria-pressed={pressed}><Icon name={symbol} /><span>{label}</span></button>;
}

function Detail({ post, page, params, props }: { post: KnowledgePost; page: string; params: URLSearchParams; props: KnowledgePageProps }) {
  const { user } = props;
  const editable = post.status !== 'archived' && (post.author_id === user.id || (isManager(user.role) && post.status === 'published'));
  const archivable = isManager(user.role) && post.status === 'published';
  const author = <Person id={post.author_id} name={post.author_name} />;
  const back = withParams(page, params, (next) => next.delete('id'));
  return <>
    <TextLink href={back}>← กลับไปยังรายการ</TextLink>
    <article className="knowledge-detail">
      <header className="knowledge-detail-header">
        <PostMenu type="knowledge" id={post.id} title={post.title} authorId={post.author_id} user={user} />
        <div className="knowledge-card-labels"><TypeLabels post={post} withStatus /></div>
        <h1 tabIndex={-1}>{post.title}</h1>
        {post.context && <p className="knowledge-detail-context">{post.context}</p>}
        {post.summary && <p className="knowledge-detail-summary">{post.summary}</p>}
        <div className="knowledge-quick-info">
          <section className="knowledge-detail-section"><h2>ผู้ติดต่อที่แนะนำ</h2>
            <p>{post.contact_name ? <Person id={post.contact_id} name={post.contact_name} /> : author}</p>{' '}
            <small>{post.contact_id === post.author_id ? 'ผู้แชร์โพสต์นี้' : post.contact_name ? <>ผู้แชร์ {author}</> : 'เริ่มสอบถามจากผู้แชร์'}</small>{' '}
            {post.status === 'published' && <Action name="ask-author" title="ถามผู้แชร์ในความคิดเห็น" />}</section>
          <OriginalLinks links={post.links} originalSource={props.originalSource} />
        </div>
        <Tags tags={post.tags} />
        {post.status === 'published' && <>
          <div className="row-actions knowledge-reactions">
            <Toggle name="post-like" pressed={post.liked} symbol="idea" label={`ถูกใจ ${post.like_count}`} id={post.id} />
            {post.author_id === user.id
              ? <span className="sub knowledge-applied-count">{`นำไปใช้แล้ว ${post.applied_count}`}</span>
              : <Toggle name="post-applied" pressed={post.applied} symbol="status-success" label={`นำไปใช้แล้ว ${post.applied_count}`} id={post.id} />}
            {post.author_id !== user.id && <button type="button" className="btn secondary" data-action="post-applied-note" data-id={post.id}><Icon name="document" /><span>{post.my_applied_note ? 'แก้เรื่องที่นำไปใช้' : 'เล่าว่านำไปใช้อย่างไร'}</span></button>}
            {post.author_id !== user.id && <button type="button" className="btn secondary" data-action="post-flag" data-id={post.id}><Icon name="status-warning" /><span>{post.flagged ? 'ควรแก้ · แจ้งแล้ว' : 'ควรแก้'}</span></button>}
            {post.author_id === user.id && <Action name="post-to-portfolio" title="เพิ่มเข้าพอร์ต" id={post.id} />}
            <Toggle name="post-bookmark" pressed={post.bookmarked} symbol="document" label={post.bookmarked ? 'บันทึกไว้แล้ว' : 'บันทึกไว้อ่าน'} id={post.id} />
            <button type="button" className="btn secondary" data-action="post-share" data-id={post.id}><Icon name="external-link" />คัดลอกลิงก์</button></div>
          <div className="share-fallback" hidden><label htmlFor="share-url">คัดลอกลิงก์นี้ เปิดได้เฉพาะสมาชิกทีมที่ลงชื่อเข้าใช้</label>
            <input id="share-url" type="text" readOnly /></div></>}
        <Route post={post} userId={user.id} />
        <EvidenceSlot kind="knowledge" id={post.id} />
        {(editable || archivable) && <div className="row-actions">
          {editable && <Action name="knowledge-edit" title="แก้ไขโพสต์" id={post.id} />}{archivable && <Action name="knowledge-archive" title="จัดเก็บโพสต์" id={post.id} />}</div>}
      </header>
      <div className="knowledge-detail-layout">
        <div className="knowledge-detail-body">
          <Reading post={post} />
          {post.business_idea && <section className="knowledge-detail-section"><h2>ไอเดียต่อยอดเชิงธุรกิจ</h2><p className="knowledge-prose">{post.business_idea}</p></section>}
          {post.archive_reason && <section className="knowledge-detail-section"><h2>เหตุผลที่จัดเก็บ</h2><p className="knowledge-prose">{post.archive_reason}</p></section>}
        </div>
        <aside className="knowledge-detail-people" aria-label="ข้อมูลการเผยแพร่"><section className="knowledge-detail-section"><h2>ข้อมูลการเผยแพร่</h2>
          <dl className="knowledge-dates"><Description title="สร้างเมื่อ" text={timeLabel(post.created_at)} /><Description title="เผยแพร่เมื่อ" text={timeLabel(post.published_at)} />
            <Description title="แก้ไขล่าสุด" text={timeLabel(post.updated_at)} /></dl></section></aside>
      </div>
    </article>
    <AppliedNotes post={post} /><FlagReasons post={post} />
    <Comments post={post} props={props} />
    {post.status === 'published' && post.tags.length > 0 && <div id="knowledge-related" />}
  </>;
}

export function KnowledgePage(props: KnowledgePageProps) {
  const params = new URLSearchParams(props.query);
  return 'posts' in props.data ? <Listing data={props.data} page={props.page} params={params} props={props} /> :
    <Detail post={props.data} page={props.page} params={params} props={props} />;
}
