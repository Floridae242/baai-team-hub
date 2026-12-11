// "ความสำเร็จของฉัน": cumulative points (separate from the leaderboard's sharing score), what was earned and why.
// Same markup as achievementsPanel in ui/learning/profile.js.
import { timeLabel } from '../shared/kit';
import type { ProfileAchievements } from '../../shared/types/profile';

type Mine = NonNullable<ProfileAchievements['me']>;

export function Achievements({ me }: { me: Mine }) {
  const next = me.next ? `อีก ${me.next.needed} แต้ม จะปลดล็อกกรอบ “${me.next.name}”` : 'ปลดล็อกกรอบครบทุกแบบแล้ว';
  const items = [...me.rules.map((rule) => ({ key: rule.id, name: rule.name, text: rule.unlocked ? 'ได้รับแล้ว ' + timeLabel(rule.earned_at) : 'ยังไม่ได้รับ · ' + rule.how,
    points: rule.enabled ? `+${rule.points} แต้ม` : 'ปิดอยู่', open: rule.unlocked })),
  ...me.frames.map((frame) => ({ key: frame.id, name: 'กรอบ ' + frame.name, text: frame.unlocked ? 'ปลดล็อกแล้ว' : 'ยังไม่ปลดล็อก · ' + frame.how, points: '', open: frame.unlocked }))];
  return <div className="section-body achievements">
    <p className="achv-points"><b>แต้มสะสม</b> <span className="achv-total">{me.points}</span> แต้ม</p>
    <p className="sub">แยกจากคะแนนแบ่งปันบนกระดานคะแนน</p>
    <p className="achv-next">{next}</p>
    <progress className="achv-progress" max={me.frame_at} value={Math.min(me.points, me.frame_at)} aria-label="ความคืบหน้าถึงกรอบถัดไป" />
    <ul className="achv-list">{items.map((item) => <li key={item.key} className="achv-item" data-unlocked={String(item.open)}><b>{item.name}</b>
      {' '}<span className="sub">{item.points}</span>{' '}<span>{item.text}</span></li>)}</ul>
    <h3>ประวัติแต้ม</h3>
    {me.history.length ? <ol className="achv-history">{me.history.map((row) => <li key={row.id} className={row.revoked_at ? 'is-revoked' : undefined}>
      <b>{row.revoked_at ? 'ถอนคืนแล้ว' : `+${row.points} แต้ม`}</b>{` · ${row.reason} · ${timeLabel(row.granted_at)}`}</li>)}</ol> :
      <p className="sub">ยังไม่มีแต้ม เริ่มจากเผยแพร่บทเรียน AAR หรือช่วยเพื่อนในทีม</p>}
    <div className="row-actions"><button type="button" className="btn secondary" data-action="achv-wear">เลือกตราและกรอบที่ใส่</button>
      {me.can_configure && <button type="button" className="btn secondary" data-action="achv-rules">ปรับกติกาแต้ม</button>}</div></div>;
}
