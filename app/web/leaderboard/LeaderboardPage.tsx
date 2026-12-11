// Sharing leaderboard: who shared what this round, and the rules that applied.
import type { ReactNode } from 'react';
import { link, longDay } from '../shared/format';
import { ButtonLink, Icon, Mascot, TextLink } from '../shared/ui';
import type { Counts, LeaderboardData, LeaderboardRow, ScoreKind, Weights } from '../../shared/types/leaderboard';

const scoreNames: Record<ScoreKind, string> = { aar: 'เผยแพร่ AAR', poc: 'แชร์ผล POC', research: 'แชร์ Research', insight: 'แชร์ Insight', solution: 'คำตอบถูกเลือกในชุมชน', applied: 'บทเรียนถูกนำไปใช้แล้ว' };
const medals: Record<number, string> = { 1: 'เหรียญทอง', 2: 'เหรียญเงิน', 3: 'เหรียญทองแดง' };

export interface LeaderboardPageProps {
  data: LeaderboardData;
  userId: string;
  userRole: string;
  /** The address of a person's portfolio when it is open to me, otherwise null (the name is then plain text). */
  personHref: (id: string) => string | null;
}

const countText = (counts: Counts): string => (Object.entries(counts) as Array<[ScoreKind, number]>)
  .filter(([, total]) => total).map(([kind, total]) => `${scoreNames[kind]} ${total}`).join(' · ');

const Panel = ({ title, children }: { title: string; children: ReactNode }) =>
  <section className="panel"><header className="panelhead"><h2>{title}</h2></header>{children}</section>;

const Empty = ({ message, illustrated = false }: { message: string; illustrated?: boolean }) =>
  <div className="empty">{illustrated ? <Mascot name="empty" /> : <Icon name="document" />}<p>{message}</p></div>;

const Weights = ({ weights }: { weights: Weights }) => <ul className="score-rules">{(Object.entries(weights) as Array<[ScoreKind, number]>).map(([kind, value]) =>
  <li key={kind}><span>{scoreNames[kind]}</span><b>{value ? value + ' คะแนน' : 'ไม่นับ'}</b></li>)}</ul>;

const AdminButton = () => <button type="button" className="btn secondary" data-action="score-rules" data-id="">ตั้งกติกาคะแนน</button>;

export function LeaderboardPage({ data, userId, userRole, personHref }: LeaderboardPageProps) {
  const Person = ({ id, name }: { id: string; name: string }) => {
    const href = personHref(id);
    return href ? <a className="textbtn" href={href}>{name}</a> : <>{name}</>;
  };
  const to = (period: string, back: number) => link('leaderboard', { period, back: String(back) });
  const admin = userRole === 'admin' ? <AdminButton /> : null;
  const rounds = <div className="board-tools"><nav className="filter-links" aria-label="ช่วงเวลา">
      <a href={to('week', 0)} aria-current={data.period === 'week' ? 'true' : undefined}>สัปดาห์นี้</a>
      <a href={to('month', 0)} aria-current={data.period === 'month' ? 'true' : undefined}>เดือนนี้</a></nav>
    <div className="row-actions">{data.back < data.max_back && <ButtonLink href={to(data.period, data.back + 1)}>รอบก่อนหน้า</ButtonLink>}
      {data.back > 0 && <ButtonLink href={to(data.period, data.back - 1)}>รอบถัดไป</ButtonLink>}</div>
    <p><b>รอบ {longDay(data.start)} – {longDay(data.end)}</b> · ทีมของฉัน</p></div>;
  if (!data.enabled || !data.me) return <>{rounds}<Empty message="ผู้ดูแลปิดหน้าอันดับไว้" />{admin}</>;

  const top = data.rows.filter((row) => row.rank && row.rank <= 3).slice(0, 3);
  const mine = data.me;
  const changed = JSON.stringify(data.latest.weights) !== JSON.stringify(data.rules.weights);
  const card = (row: LeaderboardRow) => <li key={row.user_id} className={`podium-card rank-${row.rank}`}>
    <p className="medal"><Mascot name="success" /><b>อันดับ {row.rank}</b> · {medals[row.rank ?? 0]}</p>
    <h3><Person id={row.user_id} name={row.display_name} /></h3><p className="score">{row.score} คะแนน</p>
    {row.highlight && <><p className="sub">ผลงานเด่นรอบนี้</p><TextLink href={link(row.highlight.page, { id: row.highlight.id })}>{row.highlight.title}</TextLink></>}</li>;
  return <>
    {rounds}
    <section className="my-score" aria-label="คะแนนของฉัน"><p><b>คะแนนของฉัน {mine.score}</b> · {mine.rank ? 'อันดับ ' + mine.rank : 'ยังไม่มีอันดับในรอบนี้'}</p>
      <p className="sub">{mine.counts ? countText(mine.counts) : 'ได้คะแนนจากการเผยแพร่โพสต์ หรือคำตอบของคุณถูกเลือกในชุมชน'}</p></section>
    {top.length ? <ol className="podium">{top.map(card)}</ol> : <Empty message="ยังไม่มีกิจกรรมที่นับคะแนนในรอบนี้" illustrated />}
    <Panel title="สมาชิกทุกคนในทีม"><div className="section-body">
      <div className="search-control"><label htmlFor="find-record">ค้นหาชื่อสมาชิก</label>
        <div className="search-input"><Icon name="search" /><input id="find-record" type="search" data-search-input autoComplete="off"
          placeholder="ชื่อ" maxLength={120} aria-controls="search-results" />
          <button type="button" data-action="clear-search" aria-label="ล้างคำค้น" hidden><Icon name="close" /></button></div></div>
      <button type="button" className="btn secondary" data-action="board-me">ไปที่ชื่อฉัน</button>
      <div id="search-results"><p className="result-count" data-result-count role="status">{data.rows.length} รายการ</p>
        <ol className="rank-list">{data.rows.map((row) => <li key={row.user_id} data-search-text={row.display_name}
          {...(row.user_id === userId ? { id: 'board-mine', tabIndex: -1 } : {})}>
          <b>{row.rank ? 'อันดับ ' + row.rank : '—'}</b>
          <span className="rank-name"><Person id={row.user_id} name={row.display_name} />{row.user_id === userId ? ' (ฉัน)' : ''}</span>
          <span className="sub">{row.score ? countText(row.counts) : 'ยังไม่มีคะแนนในรอบนี้'}</span><b>{row.score} คะแนน</b></li>)}</ol>
        <div data-no-match hidden><Empty message="ไม่พบชื่อที่ค้น" /></div></div></div></Panel>
    <p className="work-permission sub">คะแนนสะท้อนกิจกรรมแบ่งปันความรู้เท่านั้น การหาคนช่วยหรือเสนอผู้ช่วยงานให้ดูทักษะ หลักฐาน และความพร้อมที่ยืนยันได้ในหน้าหาคนช่วย
      · <TextLink href={link('members')}>ดูพอร์ตสมาชิก</TextLink></p>
    <Panel title="กติกาของรอบนี้"><div className="section-body"><Weights weights={data.rules.weights} />
      <ul className="sub"><li>นับหนึ่งครั้งต่อโพสต์ที่ยังเผยแพร่อยู่ ตามวันที่เผยแพร่ครั้งแรก การแก้โพสต์ไม่เพิ่มคะแนน</li>
        <li>โพสต์ที่ถูกจัดเก็บ และคำตอบที่ยกเลิกการเลือก ไม่นับ</li><li>คำตอบนับตามวันที่ถูกเลือกครั้งแรก ตอบกระทู้ของตัวเองไม่นับ</li>
        <li>คะแนนเท่ากันได้อันดับร่วม เช่น 1, 1, 3 การ์ดด้านบนแสดงไม่เกิน 3 คน ทุกคนอยู่ในรายชื่อด้านล่าง คนที่คะแนนเท่ากันเรียงตามชื่อ</li>
        <li>คะแนนนี้ใช้เพื่อชื่นชมการแบ่งปันในหน้านี้เท่านั้น ไม่ใช้ประเมินงานหรือจัดลำดับในหน้าหาคนช่วย</li></ul>
      {changed && <><h3>กติกาใหม่สำหรับรอบที่เริ่มตั้งแต่ {longDay(data.latest.from ?? '')}</h3><Weights weights={data.latest.weights} /></>}{admin}</div></Panel>
  </>;
}
