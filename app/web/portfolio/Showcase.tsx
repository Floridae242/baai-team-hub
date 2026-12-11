// What the portfolio looks like to a reader; the editor draws it again from the unsaved layout as its preview.
import { Fragment, type ReactNode } from 'react';
import { bangkokDay, dateLabel, link, longDay } from '../shared/format';
import { Icon, Mascot, TextLink } from '../shared/ui';
import type { EvidenceRow, PortfolioCard, PortfolioData, SaveLayoutBody, Sticker } from '../../shared/types/portfolio';
import { artUrl, badgeUrl, earnedFrameUrl } from './art';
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

export type TextBlock = 'intro' | 'skills' | 'ask_me';

/** What the Studio adds to the page: which piece is chosen, and the in-place text editor. Without it the page is a reader's. */
export interface StudioView {
  selected: string | null;
  editingText: TextBlock | null;
  onText: (key: TextBlock, value: string) => void;
  /** The cover shows nine spots to tap, for placing the sticker that was just chosen on a touch screen. */
  placing: boolean;
  /** A card being dragged, the card or the featured place it is over, and the one that just landed. */
  lifting?: string | null; dropAt?: string | null; settled?: string | null;
}

/** The attributes that make a piece of the page choosable: `data-pf-obj` is read by the Studio's click handler. */
const piece = (studio: StudioView | undefined, key: string, id: string, label: string) => studio ? {
  'data-pf-obj': key, 'data-pf-id': id, tabIndex: 0, 'aria-label': `เลือก${label}`, draggable: key === 'card' ? true : undefined,
  'aria-current': studio.selected === (id ? `${key}:${id}` : key) ? ('true' as const) : undefined,
} : {};
const chosen = (studio: StudioView | undefined, key: string, id = ''): string => studio?.selected === (id ? `${key}:${id}` : key) ? ' is-selected' : '';

function Card({ card, featured, owner, data, shell, studio, frame }: { card: PortfolioCard; featured: boolean; owner: boolean; data: PortfolioData; shell: PortfolioShell;
  studio?: StudioView; frame: string | null }) {
  const evidence = card.evidence.length ? (featured ? <EvidenceList items={card.evidence} shell={shell} /> :
    <details><summary>หลักฐาน {card.evidence.length} รายการ</summary><EvidenceList items={card.evidence} shell={shell} /></details>) : null;
  const manager = shell.userRole !== 'member';
  return <article className={`pf-card${featured ? ' pf-featured' : ''}${frame ? ' cardframe cardframe-' + frame : ''}${chosen(studio, 'card', card.id)}${studio?.lifting === card.id ? ' is-lifting' : ''}${studio?.dropAt === card.id ? ' is-drop' : ''}${studio?.settled === card.id ? ' is-settled' : ''}`}
    {...piece(studio, 'card', card.id, `การ์ด ${card.title}`)}>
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

const stickerBox = (sticker: Sticker) => ({ left: `${sticker.x}%`, top: `${sticker.y}%`, width: `${sticker.size}%`, zIndex: sticker.z });
export const placeSpots: Array<[number, number]> = [[18, 22], [50, 22], [82, 22], [18, 50], [50, 50], [82, 50], [18, 78], [50, 78], [82, 78]];

function Cover({ layout, studio }: { layout: SaveLayoutBody; studio?: StudioView }) {
  const image = layout.cover_mode === 'image' && layout.cover_file_id;
  const art = layout.cover_mode === 'art' && layout.cover_art;
  const point = layout.focus_x !== null && layout.focus_y !== null ? `${layout.focus_x}% ${layout.focus_y}%` : undefined;
  const focus = point ? (image ? { objectPosition: point } : { backgroundPosition: point }) : undefined;
  return <div className={`pf-cover scene-${layout.scene} focus-${layout.focus}${art ? ` cover-art cover-art-${layout.cover_art}` : ''}${chosen(studio, 'cover')}`}
    style={image ? undefined : focus} {...piece(studio, 'cover', '', 'ภาพปก')}>
    {image && <img src={fileUrl(layout.cover_file_id as string)} alt="" style={focus} />}
    {studio?.placing && <div className="pf-place" role="group" aria-label="เลือกตำแหน่งวางสติกเกอร์">{placeSpots.map(([x, y]) =>
      <button key={`${x}-${y}`} type="button" data-pf-place={`${x},${y}`} aria-label={`วางที่ตำแหน่ง ${x}%, ${y}%`} />)}</div>}
  </div>;
}

/** In the Studio a piece of text is a choosable block; for a reader it is only its content. */
function Block({ studio, name, label, children }: { studio?: StudioView; name: string; label: string; children: ReactNode }) {
  if (!studio) return <>{children}</>;
  return <div className={`pf-block${chosen(studio, name)}`} {...piece(studio, name, '', label)}>{children}</div>;
}

function InlineText({ block, studio, value, max, children }: { block: TextBlock; studio?: StudioView; value: string | null; max: number; children: ReactNode }) {
  if (studio?.editingText !== block) return <>{children}</>;
  return <div className="pf-inline-edit"><textarea autoFocus data-pf-text={block} maxLength={max} rows={block === 'intro' ? 3 : 2} value={value ?? ''}
    aria-label="แก้ข้อความ" onChange={(event) => studio.onText(block, event.target.value)} />
    <span className="sub">{(value ?? '').length}/{max}</span></div>;
}

/** `data` supplies the cards and posts; `layout` is the saved profile or the editor's draft. */
export function Showcase({ data, layout, editing = false, shell, studio }: { data: PortfolioData; layout: SaveLayoutBody; editing?: boolean; shell: PortfolioShell; studio?: StudioView }) {
  const owner = data.can_edit && !editing;
  const byId = new Map(data.cards.map((card) => [card.id, card]));
  const ordered = layout.order.map((id) => byId.get(id)).filter((card): card is PortfolioCard => Boolean(card));
  const cards = ordered.filter((card) => !layout.hidden.includes(card.id));
  const featured = cards.find((card) => card.id === layout.featured);
  const shown = layout.sections.filter((section) => section.shown);
  const ownSections = shown.map((section) => sectionTypes[section.key]).filter(Boolean);
  const featuredShown = shown.some((section) => section.key === 'featured');
  const add = owner ? <div className="pf-add"><ShellButton name="portfolio-card" title="+ เพิ่มผลงาน" /></div> : null;
  const empty = studio && ordered.length === 0 ? <div className="pf-empty-studio"><p className="sub">ยังไม่มีผลงานในพอร์ต เริ่มจากตรงนี้ได้เลย</p>
    <div className="row-actions"><ShellButton name="portfolio-card" title="สร้างการ์ดใหม่" kind="primary" icon="add" />
      <ShellButton name="portfolio-card" title="เลือกจาก Hub" id="" icon="document" /></div></div> : null;
  const grid = (list: PortfolioCard[]) => list.length ?
    <div className="pf-grid">{list.map((card) => <Card key={card.id} card={card} featured={false} owner={owner} data={data} shell={shell} studio={studio} frame={layout.card_frame} />)}</div> : null;
  const sections = shown.map(({ key }, index) => {
    let body: ReactNode;
    if (key === 'featured') body = featured ? <Card card={featured} featured owner={owner} data={data} shell={shell} studio={studio} frame={layout.card_frame} /> :
      owner ? <><p className="sub">เลือกผลงานเด่นได้ใน “แต่งพอร์ต”</p>{add}</> : studio ? <p className="sub">ยังไม่ได้ปักผลงานเด่น เลือกการ์ดแล้วกด “ปักผลงานเด่น”</p> : null;
    else if (key === 'timeline') body = <Timeline data={data} cards={cards} shell={shell} />;
    else if (key === 'collection') {
      const list = grid(cards.filter((card) => !(featuredShown && card === featured) && !ownSections.includes(card.type)));
      body = list || add || empty ? <>{list}{add}{empty}</> : null;
    } else body = grid(cards.filter((card) => card.type === sectionTypes[key] && !(featuredShown && card === featured)));
    // The old page drew nothing for a section whose body came out empty.
    return body === null ? null : <Fragment key={key}>
      {layout.divider && index > 0 && <div className={`pf-divider divider-${layout.divider}`} aria-hidden="true" />}
      <section className={`pf-section pf-in-${key}${chosen(studio, 'section', key)}${studio?.dropAt === key ? ' is-drop' : ''}`} {...piece(studio, 'section', key, `ส่วน ${sectionNames[key]}`)}>
        <h3>{sectionNames[key]}</h3>{body}</section></Fragment>;
  });
  const skills = (layout.skills || '').split(',').map((item) => item.trim()).filter(Boolean);
  const hiddenCards = ordered.filter((card) => layout.hidden.includes(card.id));
  const hiddenCount = owner ? hiddenCards.length : 0;
  const ring = layout.avatar_ring;
  const badge = data.equipped.badge ? badgeUrl(data.equipped.badge.id) : null;
  const earnedFrame = !ring && data.equipped.frame ? earnedFrameUrl(data.equipped.frame.id) : null;
  return <section className={`showcase accent-${layout.accent} frame-${layout.frame}${studio ? ' studio-on' : ''}`} aria-label={`พอร์ตของ ${data.owner.display_name}`}>
    <Cover layout={layout} studio={studio} />
    {layout.stickers.length > 0 && <div className="pf-stickers">{layout.stickers.map((sticker) => <span key={sticker.id} className="pf-sticker-box" style={stickerBox(sticker)}>
      <img className={`pf-sticker${chosen(studio, 'sticker', sticker.id)}`} src={artUrl(sticker.art)} alt=""
        {...piece(studio, 'sticker', sticker.id, `สติกเกอร์ ${sticker.art}`)} draggable={false} />
      {studio && studio.selected === `sticker:${sticker.id}` && <span className="pf-resize" data-pf-resize={sticker.id} aria-hidden="true" />}</span>)}</div>}
    <header className="pf-id"><span className={`pf-avatar${ring ? ' has-ring ring-' + ring : earnedFrame ? ' has-ring ring-earned-bee' : ''}${chosen(studio, 'avatar')}`} {...piece(studio, 'avatar', '', 'รูปโปรไฟล์และกรอบ')}>
      {layout.avatar_file_id ? <img src={fileUrl(layout.avatar_file_id)} alt="" /> : <Mascot name="welcome" eager />}</span>
      <div><h2>{data.owner.display_name}</h2><p><Pill>{shell.roleLabel(data.owner.role)}</Pill>{badge && <img className="pf-badge" src={badge} alt={`ตรา ${data.equipped.badge?.name ?? ''}`} />}</p>
      <Block studio={studio} name="intro" label="คำแนะนำตัว"><InlineText block="intro" studio={studio} value={layout.intro} max={500}>
        <p>{layout.intro || (owner ? 'ยังไม่มีคำแนะนำตัว เพิ่มได้ใน “แต่งพอร์ต”' : studio ? 'ยังไม่มีคำแนะนำตัว คลิกเพื่อเขียน' : '')}</p></InlineText></Block>
      <Block studio={studio} name="skills" label="ทักษะ"><InlineText block="skills" studio={studio} value={layout.skills} max={300}>
        {skills.length > 0 ? <p className="pf-skills">{skills.map((item, index) => <Fragment key={index}><Pill>{item}</Pill></Fragment>)}</p> :
          studio ? <p className="sub">ยังไม่มีทักษะ คลิกเพื่อเพิ่ม (คั่นด้วยจุลภาค)</p> : null}</InlineText></Block></div>
      <div className={`pf-ask${studio ? ' pf-block' : ''}${chosen(studio, 'ask_me')}`} {...piece(studio, 'ask_me', '', 'เรื่องที่ถามฉันได้')}><h3>เรื่องที่ถามฉันได้</h3>
        <InlineText block="ask_me" studio={studio} value={layout.ask_me} max={300}><p>{layout.ask_me || 'ยังไม่ระบุ'}</p></InlineText></div></header>
    {sections}
    {hiddenCount > 0 && <p className="sub">ซ่อนจากหน้าพอร์ต {hiddenCount} ใบ ดูได้ใน “แต่งพอร์ต”</p>}
    {studio && hiddenCards.length > 0 && <div className="pf-hidden-tray"><h3>การ์ดที่ซ่อน ({hiddenCards.length})</h3><ul>{hiddenCards.map((card) =>
      <li key={card.id} className={`pf-hidden-chip${chosen(studio, 'card', card.id)}`} {...piece(studio, 'card', card.id, `การ์ดที่ซ่อน ${card.title}`)}>{card.title}</li>)}</ul></div>}
  </section>;
}
