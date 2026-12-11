// The list inside the bell's page. The buttons, the links to a notice and the settings form carry the data
// attributes and ids the shell listens for, so reading, clearing and saving settings stay the shell's own work.
import { Icon } from '../shared/ui';
import type { NoticeItem, NoticesData, NoticeType } from '../../shared/types/notifications';

const noticeLabels: Record<NoticeType, string> = {
  mention: 'กล่าวถึงคุณ', reply: 'ตอบความคิดเห็นของคุณ', assigned: 'มอบหมายงานให้คุณ', due: 'เปลี่ยนวันติดตามงานของคุณ',
  topic: 'มีความเคลื่อนไหวในหัวข้อที่ติดตาม', help: 'อัปเดตคำขอความช่วยเหลือ',
  applied: 'นำบทเรียนของคุณไปใช้แล้ว', flag: 'แจ้งว่าบทเรียนของคุณควรแก้',
  award: 'ให้รางวัลคุณ',
};

export interface NoticesPageProps {
  data: NoticesData;
  /** Where a notice leads (the shell knows the routes). */
  href: (item: NoticeItem) => string;
  /** How the shell writes a moment. */
  time: (instant: string) => string;
}

const Panel = ({ title, children }: { title: string; children: React.ReactNode }) =>
  <section className="panel"><header className="panelhead"><h2>{title}</h2></header>{children}</section>;

export function NoticesPage({ data, href, time }: NoticesPageProps) {
  const row = (item: NoticeItem) => <li key={item.id} className={item.read_at ? '' : 'unread'}>
    <a href={href(item)} data-notice={item.id}><strong>{item.actor_name} {noticeLabels[item.type]}</strong><span>{item.title}</span></a>
    <p className="sub">{item.read_at ? 'อ่านแล้ว' : 'ยังไม่อ่าน'} · {time(item.created_at)}{item.events > 1 ? ` · รวม ${item.events} ความเคลื่อนไหว` : ''}</p></li>;
  return <>
    <Panel title="รายการแจ้งเตือน"><div className="section-body"><div className="row-actions">
      <button type="button" className="btn secondary" data-action="notice-read">ทำเครื่องหมายว่าอ่านแล้วทั้งหมด</button>
      {' '}<button type="button" className="btn secondary" data-action="notice-clear">ล้างรายการที่อ่านแล้ว</button></div>
      {data.items.length ? <ul className="notice-list">{data.items.map(row)}</ul> :
        <div className="empty"><Icon name="document" /><p>ยังไม่มีการแจ้งเตือน</p></div>}</div></Panel>
    <Panel title="เลือกประเภทที่ต้องการรับ"><form id="notice-settings" className="section-body">
      {(Object.entries(noticeLabels) as Array<[NoticeType, string]>).map(([type, title]) => <label key={type} className="check">
        <input type="checkbox" name={`on_${type}`} defaultChecked={!data.muted.includes(type)} />{title}</label>)}
      <button type="submit" className="btn secondary">บันทึกการตั้งค่า</button></form></Panel>
  </>;
}
