// The Pixel Art set for Portfolio (four bee themes, 36 pieces) and the eight achievement badges.
// Files live in ui/assets/portfolio/ and are served at /assets/baai/pixel/portfolio/<name>.webp. Nothing here is wired to the
// editor yet: this is the catalogue the Portfolio Studio will read.
export type ThemeKey = 'honey' | 'midnight' | 'mountain' | 'datalab';
export type ArtKind = 'cover' | 'cardframe' | 'divider' | 'ring' | 'ring-deco' | 'sticker';

export const themes: Record<ThemeKey, { name: string; mascot: string }> = {
  honey: { name: 'Honey Archive', mascot: 'ผึ้งนักอ่านห้องสมุด' },
  midnight: { name: 'Midnight Observatory', mascot: 'ผึ้งนักดูดาว' },
  mountain: { name: 'Mountain Field Notes', mascot: 'ผึ้งนักสำรวจ' },
  datalab: { name: 'Data Lab', mascot: 'ผึ้งนักวิจัย' },
};
export const themeKeys = Object.keys(themes) as ThemeKey[];

export const artUrl = (name: string): string => `/assets/baai/pixel/portfolio/${name}.webp`;

/** Four stickers per theme, named by what they show (alt text for the picker). */
export const stickerNames: Record<ThemeKey, [string, string, string, string]> = {
  honey: ['ผึ้งนักอ่าน', 'ตราประทับขี้ผึ้ง', 'กองหนังสือ', 'คลิปหนีบรวงผึ้ง'],
  midnight: ['ผึ้งนักดูดาว', 'พระจันทร์เสี้ยว', 'ดาวเคราะห์วงแหวน', 'แผนที่ดาว'],
  mountain: ['ผึ้งนักสำรวจ', 'ใบเฟิร์น', 'ภูเขาและทุ่งดอกไม้', 'ธงบนยอดเขา'],
  datalab: ['ผึ้งนักวิจัย', 'ลูกบาศก์โฮโลแกรม', 'ชิปประมวลผล', 'หลอดทดลอง'],
};

export interface ArtPiece { id: string; kind: ArtKind; theme: ThemeKey; file: string; label: string }

export const artPieces: ArtPiece[] = themeKeys.flatMap((theme) => [
  { id: `cover-${theme}`, kind: 'cover' as const, theme, file: `cover-${theme}`, label: `ภาพปก ${themes[theme].name}` },
  { id: `cardframe-${theme}`, kind: 'cardframe' as const, theme, file: `cardframe-${theme}`, label: `กรอบการ์ด ${themes[theme].name}` },
  { id: `divider-${theme}`, kind: 'divider' as const, theme, file: `divider-${theme}`, label: `เส้นคั่น ${themes[theme].name}` },
  { id: `ring-${theme}`, kind: 'ring' as const, theme, file: `ring-${theme}`, label: `กรอบรูปโปรไฟล์ ${themes[theme].name}` },
  { id: `ring-${theme}-deco`, kind: 'ring-deco' as const, theme, file: `ring-${theme}-deco`, label: `กรอบรูปโปรไฟล์ประดับ ${themes[theme].name}` },
  ...stickerNames[theme].map((label, index) => ({ id: `sticker-${theme}-${index + 1}`, kind: 'sticker' as const, theme, file: `sticker-${theme}-${index + 1}`, label })),
]);

/** Achievement badges, in the order of the delivered sheet (docs/achievements.md has the rule behind each). */
export const badgeArt: Array<{ file: string; name: string }> = [
  { file: 'badge-explorer', name: 'นักค้นมือใหม่' },
  { file: 'badge-aar-card', name: 'ร่วมเก็บบทเรียน' },
  { file: 'badge-first-lesson', name: 'บทเรียนแรกของคุณ' },
  { file: 'badge-finish', name: 'ทำต่อจนจบ' },
  { file: 'badge-applied', name: 'บทเรียนได้ไปต่อ' },
  { file: 'badge-helper', name: 'เพื่อนร่วมทีมที่พึ่งได้' },
  { file: 'badge-answer', name: 'คำตอบช่วยได้' },
  { file: 'frame-bee-collector', name: 'กรอบโปรไฟล์ผึ้งนักสะสม' },
];

/** The picture of a worn badge or frame, by the rule or frame id the server sends. Unknown ids have no picture. */
const badgeFiles: Record<string, string> = {
  aar_card_selected: 'badge-aar-card', first_aar: 'badge-first-lesson', applied_context: 'badge-applied',
  help_confirmed: 'badge-helper', answer_selected: 'badge-answer',
};
export const badgeUrl = (ruleId: string): string | null => badgeFiles[ruleId] ? artUrl(badgeFiles[ruleId]) : null;
export const earnedFrameUrl = (frameId: string): string | null => frameId === 'bee' ? artUrl('frame-bee-collector') : null;
