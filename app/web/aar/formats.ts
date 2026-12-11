// The kinds of AAR a team runs. Every format keeps the same five sections (cards, summary and publishing are the same);
// only the titles and hints change. ui/knowledge/aar.js (forms in the shell) holds the same table.
import type { AarFormat, AarSection } from '../../shared/types/aar';

export interface AarFormatInfo { name: string; about: string; sections: Array<[AarSection, string, string]> }

export const aarFormats: Record<AarFormat, AarFormatInfo> = {
  debrief: {
    name: 'ทบทวนสั้นหลังจบงาน', about: 'จบงานหรือจบรอบแล้ว ทุกคนเติมการ์ดตามหัวข้อมาตรฐาน',
    sections: [
      ['expected', 'สิ่งที่คาดหวังไว้', 'ตั้งใจให้เกิดอะไร'],
      ['actual', 'สิ่งที่เกิดขึ้นจริง', 'เกิดอะไรขึ้น ต่างจากที่คิดตรงไหน'],
      ['well', 'สิ่งที่ทำได้ดี และเพราะอะไร', 'อะไรควรทำต่อ'],
      ['improve', 'สิ่งที่ควรปรับปรุง', 'ข้อควรระวังสำหรับคนถัดไป'],
      ['next', 'บทเรียนและสิ่งที่จะทำต่อ', 'ครั้งหน้าจะทำอะไร ใครรับผิดชอบ'],
    ],
  },
  working: {
    name: 'Working session', about: 'หลังประชุมหรือ session ที่ทำงานร่วมกัน เน้นสิ่งที่ตกลงและงานที่ต้องทำต่อ',
    sections: [
      ['expected', 'เป้าหมายของ session', 'อยากได้อะไรจาก session นี้'],
      ['actual', 'สิ่งที่ตกลงและทำได้จริง', 'ตกลงอะไร ทำอะไรเสร็จแล้ว'],
      ['well', 'สิ่งที่ช่วยให้ session ไปได้ดี', 'อะไรควรทำซ้ำใน session หน้า'],
      ['improve', 'อุปสรรคและข้อควรระวัง', 'อะไรติดขัด อะไรที่คนถัดไปควรระวัง'],
      ['next', 'งานต่อและผู้รับผิดชอบ', 'ใครทำอะไรต่อ ภายในเมื่อไร'],
    ],
  },
  interview: {
    name: 'สัมภาษณ์แล้วตรวจทาน', about: 'คนหนึ่งสัมภาษณ์ แล้วผู้ให้ข้อมูลตรวจทานสิ่งที่จดไว้ก่อนเผยแพร่',
    sections: [
      ['expected', 'ประเด็นที่ตั้งใจถาม', 'อยากรู้เรื่องอะไรจากผู้ให้ข้อมูล'],
      ['actual', 'สิ่งที่ผู้ให้ข้อมูลเล่า', 'เล่าอะไร ด้วยคำของเขาเองให้มากที่สุด'],
      ['well', 'สิ่งที่ยืนยันแล้วว่าใช้ได้', 'ผู้ให้ข้อมูลตรวจแล้ว และอะไรที่ทำได้ผลจริง'],
      ['improve', 'สิ่งที่ยังไม่ชัดหรือต้องตรวจทาน', 'ข้อสงสัยที่ต้องกลับไปถามหรือตรวจกับต้นฉบับ'],
      ['next', 'สิ่งที่ต้องตามต่อ', 'ต้องถามใครเพิ่ม ใครรับผิดชอบ'],
    ],
  },
};
