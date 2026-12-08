// The problem report: a form the person fills in. The text is built and copied by the shell on submit (`#report-form`).
import { Heading, Options, Panel } from '../shared/kit';

export interface ReportPageProps { from: string; now: string; support: string; pages: Array<[string, string]> }

export function ReportPage({ from, now, support, pages }: ReportPageProps) {
  return <>
    <Heading title="แจ้งปัญหา" description="กรอกแล้วกด “คัดลอกข้อความ” ส่งให้ผู้ดูแล Hub ระบบไม่ได้ส่งให้เอง" art="" />
    <Panel title="รายละเอียดปัญหา" symbol="info"><form id="report-form" className="section-body">
      <p>ช่องทางส่ง: <b>{support || 'ถามผู้ดูแลทีม BAAI'}</b></p>
      <div className="formgroup"><label htmlFor="report-page">หน้าที่พบปัญหา</label>
        <select id="report-page" name="page" defaultValue={pages.some(([id]) => id === from) ? from : 'overview'}><Options values={pages} /></select></div>
      <div className="formgroup"><label htmlFor="report-time">เวลาที่พบ (เวลาไทย)</label><input id="report-time" name="time" type="datetime-local" defaultValue={now} /></div>
      <div className="formgroup"><label htmlFor="report-symptom">อาการ</label>
        <textarea id="report-symptom" name="symptom" maxLength={1000} rows={4} placeholder="กดอะไร คาดว่าจะเห็นอะไร และเห็นอะไรแทน" /></div>
      <p className="field-hint">ห้ามใส่ข้อมูลลูกค้า รหัสผ่าน หรือรหัสลับ</p>
      <button type="submit" className="btn primary">คัดลอกข้อความ</button>
      <div className="formgroup" id="report-result" hidden><label htmlFor="report-text">ข้อความสำหรับส่ง</label><textarea id="report-text" rows={8} readOnly /></div>
    </form></Panel>
  </>;
}
