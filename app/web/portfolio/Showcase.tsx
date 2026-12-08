// What the portfolio looks like to a reader; the editor draws it again from the unsaved layout as its preview.
import { Fragment, type ReactNode } from 'react';
import { bangkokDay, dateLabel, link, longDay } from '../shared/format';
import { Icon, Mascot, TextLink } from '../shared/ui';
import type { EvidenceRow, PortfolioCard, PortfolioData, SaveLayoutBody } from '../../shared/types/portfolio';
import { cardTypeNames, sectionNames, sectionTypes } from './names';

/** What the page needs from the shell: who is looking, and the shell's own words for things. */
export interface PortfolioShell {
  userId: string;
  userRole: 'member' | 'lead' | 'admin';
  uploads: boolean;
  roleLabel: (role: string) => string;
  typeLabel: (type: string) => string;
}

const fileUrl = (id: string) => '/api/files/' + encodeURIComponent(id);
const sizeLabel = (size: number) => size > 1048576 ? (size / 1048576).toFixed(1) + ' MB' : Math.ceil(size / 1024) + ' KB';
const isImage = (item: EvidenceRow) => Boolean(item.mime?.startsWith('image/'));

const Pill = ({ children, color = '' }: { children: ReactNode; color?: string }) => <span className={`pill ${color}`}>{children}</span>;

function EvidenceList({ items, shell }: { items: EvidenceRow[]; shell: PortfolioShell }) {
  if (!items.length) return <p className="sub">ยังไม่มีหลักฐานแนบ</p>;
  return <ul className="evidence-list">{items.map((item) => {
    const title = item.label || item.file_name || item.post_title || item.url || '';
    const fileId = item.file_id ?? '';
    return <li key={item.id}>
      {isImage(item) ? <img className="evidence-thumb" src={fileUrl(fileId)} alt="" loading="lazy" /> :
        <Icon name={item.kind === 'file' ? 'document' : 'external-link'} />}
      <div>
        {item.kind === 'file' ? <>
          <a className="textbtn" target="_blank" rel="noopener" href={fileUrl(fileId)}>{title}</a>{' '}
          <span className="sub">{item.mime === 'application/pdf' || isImage(item) ? 'เปิดดู' : 'ดาวน์โหลด'} · {sizeLabel(item.size ?? 0)}</span></> :
          item.kind === 'link' ? <>
            <a className="textbtn" target="_blank" rel="noopener noreferrer" href={item.url ?? ''}>{title}</a>{' '}
            <span className="sub">ลิงก์ภายนอก ใช้สิทธิ์ของต้นทาง</span></> :
            <><TextLink href={link('knowledge', { id: item.post_id ?? '' })}>{title}</TextLink>
              <span className="sub">{shell.typeLabel(item.post_type ?? '')} ใน Hub</span></>}
        {item.note && <p>{item.note}</p>}
      </div></li>;
  })}</ul>;
}

const Fact = ({ title, text }: { title: string; text: string | null }) =>
  text ? <div><dt>{title}</dt><dd>{text}</dd></div> : null;

/** Buttons the shell answers through `data-action`; their look is the shell's `action()`. */
const ShellButton = ({ name, title, id = '', kind = 'secondary', icon }: { name: string; title: string; id?: string; kind?: string; icon?: string }) =>
  <button type="button" className={`btn ${kind}`} data-action={name} data-id={id}>{icon && <Icon name={icon} />}{title}</button>;
export { ShellButton };

function Card({ card, featured, owner, data, shell }: { card: PortfolioCard; featured: boolean; owner: boolean; data: PortfolioData; shell: PortfolioShell }) {
  const evidence = card.evidence.length ? (featured ? <EvidenceList items={card.evidence} shell={shell} /> :
    <details><summary>หลักฐาน {card.evidence.length} รายการ</summary><EvidenceList items={card.evidence} shell={shell} /></details>) : null;
  const manager = shell.userRole !== 'member';
  return <article className={`pf-card${featured ? ' pf-featured' : ''}`}>
    {card.cover_file_id && <img className="pf-card-cover" src={fileUrl(card.cover_file_id)} alt="" loading="lazy" />}
    <div className="pf-card-body"><p className="pf-meta"><Pill color="blue">{cardTypeNames[card.type]}</Pill>{' '}
      <span>{card.happened_on ? dateLabel(card.happened_on) : 'ยังไม่ระบุวันที่'}</span></p>
    <h3>{card.title}</h3>
    <dl className="metadata"><Fact title="บทบาทของฉัน" text={card.role_text} /><Fact title="สิ่งที่ทีมเอาไปใช้ต่อได้" text={card.outcome} /></dl>
    {evidence}<p className="sub">เพิ่มโดยเจ้าของพอร์ต</p>
    {owner && <ShellButton name="portfolio-card" title="แก้ไขผลงาน" id={card.id} />}
    {data.owner.id !== shell.userId && manager &&
      <button type="button" className="btn secondary" data-action="trash" data-id={'card:' + card.id}>ลบการ์ดนี้</button>}</div></article>;
}

function Timeline({ data, cards, shell }: { data: PortfolioData; cards: PortfolioCard[]; shell: PortfolioShell }) {
  const items = [
    ...cards.filter((card) => card.happened_on).map((card) => ({ date: card.happened_on as string, label: cardTypeNames[card.type] as string, title: card.title, url: '' })),
    ...data.posts.map((post) => ({ date: bangkokDay(post.published_at), label: 'แชร์ ' + shell.typeLabel(post.type), title: post.title, url: link('knowledge', { id: post.id }) })),
  ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  const mayRead = data.can_edit || shell.userRole === 'lead';
  const all = link('learning', data.can_edit ? { tab: 'timeline' } : { tab: 'timeline', member: data.owner.id });
  return <>
    {items.length ? <ul className="pf-line">{items.map((item, index) => <li key={index}><b>{longDay(item.date)}</b>{' '}
      <span className="sub">{item.label}</span>{' '}
      {item.url ? <TextLink href={item.url}>{item.title}</TextLink> : <span>{item.title}</span>}</li>)}</ul> :
      <p className="sub">ยังไม่มีรายการที่มีวันที่</p>}
    {mayRead && <TextLink href={all}>เปิด Timeline และกรองตามหัวข้อ</TextLink>}
  </>;
}

/** `data` supplies the cards and posts; `layout` is the saved profile or the editor's draft. */
export function Showcase({ data, layout, editing = false, shell }: { data: PortfolioData; layout: SaveLayoutBody; editing?: boolean; shell: PortfolioShell }) {
  const owner = data.can_edit && !editing;
  const byId = new Map(data.cards.map((card) => [card.id, card]));
  const ordered = layout.order.map((id) => byId.get(id)).filter((card): card is PortfolioCard => Boolean(card));
  const cards = ordered.filter((card) => !layout.hidden.includes(card.id));
  const featured = cards.find((card) => card.id === layout.featured);
  const shown = layout.sections.filter((section) => section.shown);
  const ownSections = shown.map((section) => sectionTypes[section.key]).filter(Boolean);
  const featuredShown = shown.some((section) => section.key === 'featured');
  const add = owner ? <div className="pf-add"><ShellButton name="portfolio-card" title="+ เพิ่มผลงาน" /></div> : null;
  const grid = (list: PortfolioCard[]) => list.length ?
    <div className="pf-grid">{list.map((card) => <Card key={card.id} card={card} featured={false} owner={owner} data={data} shell={shell} />)}</div> : null;
  const sections = shown.map(({ key }) => {
    let body: ReactNode;
    if (key === 'featured') body = featured ? <Card card={featured} featured owner={owner} data={data} shell={shell} /> :
      owner ? <><p className="sub">เลือกผลงานเด่นได้ใน “แต่งพอร์ต”</p>{add}</> : null;
    else if (key === 'timeline') body = <Timeline data={data} cards={cards} shell={shell} />;
    else if (key === 'collection') {
      const list = grid(cards.filter((card) => !(featuredShown && card === featured) && !ownSections.includes(card.type)));
      body = list || add ? <>{list}{add}</> : null;
    } else body = grid(cards.filter((card) => card.type === sectionTypes[key] && !(featuredShown && card === featured)));
    // The old page drew nothing for a section whose body came out empty.
    return body === null ? null : <section key={key} className={`pf-section pf-in-${key}`}><h3>{sectionNames[key]}</h3>{body}</section>;
  });
  const image = layout.cover_mode === 'image' && layout.cover_file_id;
  const skills = (layout.skills || '').split(',').map((item) => item.trim()).filter(Boolean);
  const hiddenCount = owner ? ordered.length - cards.length : 0;
  return <section className={`showcase accent-${layout.accent} frame-${layout.frame}`} aria-label={`พอร์ตของ ${data.owner.display_name}`}>
    <div className={`pf-cover scene-${layout.scene} focus-${layout.focus}`}>{image && <img src={fileUrl(layout.cover_file_id as string)} alt="" />}</div>
    <header className="pf-id"><span className="pf-avatar">{layout.avatar_file_id ? <img src={fileUrl(layout.avatar_file_id)} alt="" /> : <Mascot name="welcome" eager />}</span>
      <div><h2>{data.owner.display_name}</h2><p><Pill>{shell.roleLabel(data.owner.role)}</Pill></p>
      <p>{layout.intro || (owner ? 'ยังไม่มีคำแนะนำตัว เพิ่มได้ใน “แต่งพอร์ต”' : '')}</p>
      {skills.length > 0 && <p className="pf-skills">{skills.map((item, index) => <Fragment key={index}><Pill>{item}</Pill></Fragment>)}</p>}</div>
      <div className="pf-ask"><h3>เรื่องที่ถามฉันได้</h3><p>{layout.ask_me || 'ยังไม่ระบุ'}</p></div></header>
    {sections}
    {hiddenCount > 0 && <p className="sub">ซ่อนจากหน้าพอร์ต {hiddenCount} ใบ ดูได้ใน “แต่งพอร์ต”</p>}
  </section>;
}
