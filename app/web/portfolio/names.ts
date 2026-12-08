export const sceneNames = { office: 'ห้องทำงานยามเย็น', aar: 'ห้องอ่านบทเรียน', ctc: 'ห้องดูแลไซต์', ndp: 'ห้องทดลอง' } as const;
export const accentNames = { violet: 'ม่วง', mint: 'มินต์', peach: 'พีช', rose: 'กุหลาบ' } as const;
export const frameNames = { plain: 'เรียบ', pixel: 'พิกเซล', double: 'เส้นคู่' } as const;
export const focusNames = { top: 'ด้านบน', center: 'กลางภาพ', bottom: 'ด้านล่าง' } as const;
export const cardTypeNames = { project: 'โปรเจกต์', poc: 'POC', aar: 'AAR', certificate: 'ใบรับรอง', learning: 'บันทึกการเรียนรู้' } as const;
export const sectionNames = { featured: 'ผลงานเด่น', collection: 'คอลเลกชันผลงาน', projects: 'โปรเจกต์', certificates: 'ใบรับรอง',
  learning: 'บันทึกการเรียนรู้', timeline: 'เส้นทางการเรียนรู้' } as const;
export const sectionTypes: Record<string, string> = { projects: 'project', certificates: 'certificate', learning: 'learning' };
export const entries = (value: Record<string, string>): Array<[string, string]> => Object.entries(value);
