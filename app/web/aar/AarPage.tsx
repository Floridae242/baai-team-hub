// Shared AAR: the rounds I take part in, and one round's board. Forms and actions are the shell's (`data-action`);
// the summary checkboxes (`data-aar-pick`) are read by the shell when the owner writes the summary.
import { dateLabel, link } from '../shared/format';
import { Action, Empty, Heading, Pill, TextLink, TrashButton, timeLabel } from '../shared/kit';
import { RichText } from '../shared/rich';
import { Icon } from '../shared/ui';
import type { AarCard, AarItem, AarRound, AarRoundList, AarSummaryState } from '../../shared/types/aar';
import { aarFormats } from './formats';

export interface AarPageProps { data: AarRoundList | AarRound; userId: string }

const states: Record<AarSummaryState, [string, string]> = {
  none: ['กำลังรวบรวม', 'blue'], draft: ['กำลังเรียบเรียง', 'orange'], published: ['เผยแพร่บทสรุปแล้ว', 'green'], unavailable: ['บทสรุปไม่แสดงในคลัง', 'gray'],
};

const StatePill = ({ state }: { state: AarSummaryState }) => <Pill label={states[state][0]} color={states[state][1]} />;

function Rounds({ data }: { data: AarRoundList }) {
  return <>
    <Heading title="AAR ร่วมกัน" description="ทบทวนงานกับทีม แล้วเผยแพร่บทเรียนเข้าคลังความรู้"
      right={<Action name="aar-new" title="สร้าง AAR ร่วมกัน" kind="primary" />} />
    {data.rounds.length ? <ul className="aar-rounds">{data.rounds.map((round) => <li key={round.id} className="panel aar-round-row">
      <h2><a href={link('aar-round', { id: round.id })}>{round.title}</a></h2>
      <p className="sub">{`${round.project} · ผู้รับผิดชอบ ${round.owner_name} · การ์ด ${round.cards} ใบ · ${dateLabel(round.updated_at)}`}</p>
      <StatePill state={round.summary_state} />
    </li>)}</ul> : <Empty message="ยังไม่มีรอบที่คุณร่วมอยู่ กด “สร้าง AAR ร่วมกัน” เพื่อเริ่มรอบแรก" illustrated />}
  </>;
}

const itemHref = (item: AarItem): string => item.kind === 'file' ? `/api/files/${encodeURIComponent(item.file_id ?? '')}` :
  item.kind === 'hub' ? link('knowledge', { id: item.post_id ?? '' }) : item.url ?? '';
const safe = (href: string): boolean => /^(https?:\/\/|\/api\/files\/|#)/i.test(href);

const Items = ({ items }: { items: AarItem[] }) => items.length ? <ul className="aar-items" aria-label="ไฟล์และลิงก์">{items.map((item) => {
  const href = itemHref(item);
  const title = item.label || item.file_name || item.post_title || item.url || 'ลิงก์';
  return <li key={item.id}><Icon name={item.kind === 'file' ? 'document' : 'external-link'} />
    {safe(href) ? <a href={href} {...(item.kind === 'hub' ? {} : { target: '_blank', rel: 'noopener noreferrer' })}>{title}</a> : title}</li>;
})}</ul> : null;

function Card({ card, round, userId }: { card: AarCard; round: AarRound; userId: string }) {
  const own = card.author_id === userId;
  const pickable = round.is_owner && round.summary_state === 'none';
  const follow = [card.owner_name && `ผู้รับผิดชอบ ${card.owner_name}`, card.due_on && `ภายใน ${dateLabel(card.due_on)}`].filter(Boolean).join(' · ');
  const movable = own || round.is_owner;
  // Dragging is the shell's (ui/knowledge/aar.js); the buttons below stay for the keyboard and for touch screens.
  return <li className="aar-card" id={`card-${card.id}`} tabIndex={0} aria-label={`การ์ด ${card.body.slice(0, 40)}`} {...(movable ? { draggable: true, 'data-aar-drag': card.id } : {})}>
    {pickable && <label className="check aar-pick"><input type="checkbox" data-aar-pick={card.id} />เลือกเข้าบทสรุป</label>}
    <div className="aar-card-body"><RichText copy={card.body} /></div>
    {follow && <p className="aar-follow">{follow}</p>}
    <Items items={card.items} />
    <p className="knowledge-meta">{`${card.author_name} · ${timeLabel(card.created_at)}${card.updated_at === card.created_at ? '' : ' · แก้ไขแล้ว'}`}</p>
    {movable && <div className="row-actions">
      {own && <Action name="aar-card-edit" title="แก้การ์ด" id={card.id} />}
      <Action name="aar-card-move" title="ย้ายการ์ด" id={card.id} />
      {own && <TrashButton type="aar_card" id={card.id} label="ลบการ์ด" />}
    </div>}
  </li>;
}

function Summary({ round }: { round: AarRound }) {
  const { summary_state: state, post, is_owner: owner } = round;
  return <section className="panel aar-summary" aria-labelledby="aar-summary-title">
    <header className="panelhead"><h2 id="aar-summary-title"><Icon name="document" />บทสรุปเข้าคลังความรู้</h2><StatePill state={state} /></header>
    <div className="section-body">
      {state === 'none' && (owner ? <>
        <p className="sub">เลือกการ์ดบนกระดาน แล้วเรียบเรียงให้คนอ่านรู้ว่า เจออะไร ครั้งหน้าควรทำแบบไหน และถ้าติดให้ถามใคร</p>
        <Action name="aar-summarize" title="เรียบเรียงบทสรุปจากการ์ดที่เลือก" kind="primary" /></> :
        <p className="sub">{`${round.owner_name} เป็นคนเรียบเรียงบทสรุปจากการ์ดบนกระดาน`}</p>)}
      {state === 'draft' && (post ? <Action name="knowledge-edit" title="แก้บทสรุปฉบับร่าง" id={post.id} /> :
        <p className="sub">{`${round.owner_name} กำลังเรียบเรียง ฉบับร่างเห็นเฉพาะเจ้าของ`}</p>)}
      {state === 'published' && post && <p><TextLink href={link('knowledge', { id: post.id })}>เปิดบทสรุปในคลังความรู้</TextLink></p>}
      {state === 'unavailable' && <p className="sub">บทสรุปถูกจัดเก็บหรืออยู่ในถังขยะ ผู้ดูแลหรือเจ้าของกู้คืนได้</p>}
    </div>
  </section>;
}

function Board({ round, userId }: { round: AarRound; userId: string }) {
  const context = [round.project, round.site && `ไซต์ ${round.site.site_code}`, round.company, round.period].filter(Boolean).join(' · ');
  const tags = [...new Set([...round.technologies, ...round.skills])];
  const format = aarFormats[round.format] ?? aarFormats.debrief;
  return <>
    <Heading title={round.title} description={context} />
    <p className="sub">{`รูปแบบ: ${format.name}`}</p>
    <p className="sub">{`ผู้รับผิดชอบรอบ ${round.owner_name} · ผู้ร่วมทบทวน ${round.participants.map((person) => person.name).join(', ')}`}</p>
    <p className="field-hint">กระดานนี้เห็นเฉพาะผู้ร่วมรอบ การ์ดใหม่ของเพื่อนจะแสดงเมื่อกด “โหลดการ์ดล่าสุด” คลิกการ์ดแล้วเลือกหัวข้อที่จะย้ายไป หรือลากไปวางก็ได้ ถ้าไม่สะดวกกด “ย้ายการ์ด”</p>
    {tags.length > 0 && <ul className="knowledge-tags" aria-label="เทคโนโลยีและทักษะ">{tags.map((tag) => <li key={tag}><span className="pill">{tag}</span></li>)}</ul>}
    <div className="row-actions">
      <Action name="render" title="โหลดการ์ดล่าสุด" />
      <Action name="aar-share" title="คัดลอกลิงก์รอบ" id={round.id} />
      {round.is_owner && <><Action name="aar-edit" title="แก้รายละเอียดรอบ" /><TrashButton type="aar_round" id={round.id} label="ลบรอบ" /></>}
    </div>
    <div id="aar-bar" className="aar-bar" role="toolbar" aria-label="คำสั่งของการ์ดที่เลือก"><span className="sub">คลิกการ์ดเพื่อเลือก แล้วย้ายด้วยปุ่มหรือกดลูกศรซ้าย/ขวา (ลากก็ได้)</span></div>
    <p className="sr-only" role="status" aria-live="polite" id="aar-live" />
    <div className="aar-board">{format.sections.map(([key, title, hint]) => {
      const cards = round.cards.filter((card) => card.section === key);
      return <section key={key} className="panel aar-column" aria-labelledby={`aar-${key}`} data-aar-drop={key}>
        <header className="panelhead"><h2 id={`aar-${key}`}>{title}</h2><span className="sub">{`${cards.length} ใบ`}</span></header>
        <div className="section-body">
          <p className="field-hint">{hint}</p>
          {cards.length > 0 && <ul>{cards.map((card) => <Card key={card.id} card={card} round={round} userId={userId} />)}</ul>}
          <button type="button" className="btn secondary" data-action="aar-card" data-id={key} aria-label={`เพิ่มการ์ดใน ${title}`}>
            <Icon name="add" />เพิ่มการ์ด</button>
        </div>
      </section>;
    })}</div>
    <Summary round={round} />
  </>;
}

export function AarPage({ data, userId }: AarPageProps) {
  return 'rounds' in data ? <Rounds data={data} /> : <Board round={data} userId={userId} />;
}
