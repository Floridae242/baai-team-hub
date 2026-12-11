// A member's profile: who they are, what they can be asked, and (on my own) the form that saves it.
import { useState, type FormEvent, type ReactNode } from 'react';
import { link } from '../shared/format';
import { api } from '../shared/api';
import { ButtonLink, Icon } from '../shared/ui';
import { Achievements } from './Achievements';
import type { EmployeeInfo, ProfileData, SaveProfileBody } from '../../shared/types/profile';

const roleLabels = { member: 'สมาชิก', lead: 'หัวหน้าทีม', admin: 'ผู้ดูแล' } as const;
const MAX_IMAGE = 5 * 1024 * 1024;

export interface ProfileShell {
  teamName: string;
  employee: EmployeeInfo | null;
  uploads: boolean;
}

export interface ProfilePageProps {
  data: ProfileData;
  shell: ProfileShell;
  /** The shell redraws the page and says it was saved. */
  saved: () => void;
}

const Panel = ({ title, icon, children }: { title: string; icon: string; children: ReactNode }) =>
  <section className="panel"><header className="panelhead"><h2><Icon name={icon} />{title}</h2></header>{children}</section>;

const Description = ({ title, text }: { title: string; text: string | null | undefined }) =>
  text ? <div><dt>{title}</dt><dd>{text}</dd></div> : null;

const message = (failure: unknown): string => failure instanceof Error ? failure.message : String(failure);

const frameClass = (data: ProfileData): string => data.achievements.equipped.frame ? ' frame-' + data.achievements.equipped.frame.id : '';

function Identity({ data, shell }: { data: ProfileData; shell: ProfileShell }) {
  const { owner } = data;
  const { employee } = shell;
  const own = data.can_edit && employee;
  const group = own ? employee.employeeGroupName || employee.employeeGroup : '';
  return <>
    <div className="profile-card">
      {data.avatar_file_id ? <img className={'profile-photo' + frameClass(data)} src={`/api/files/${encodeURIComponent(data.avatar_file_id)}`} alt={`รูปโปรไฟล์ของ ${owner.display_name}`} /> :
        <span className={'profile-photo' + frameClass(data)} aria-hidden="true"><Icon name="profile" /></span>}
      <dl className="metadata"><Description title="ชื่อในทีม" text={owner.display_name} />
        <Description title="ชื่อในข้อมูลพนักงาน" text={own ? employee.name : ''} />
        <Description title="ตราที่ใส่" text={data.achievements.equipped.badge?.name} /><Description title="กรอบ" text={data.achievements.equipped.frame?.name} />
        <Description title="ทีม" text={shell.teamName} /><Description title="สิทธิ์ใน Hub" text={roleLabels[owner.role]} />
        <Description title="กลุ่มพนักงาน" text={group} /><Description title="ตำแหน่ง" text={own ? employee.positionDescription : ''} /></dl></div>
    {data.can_edit && <p className="field-hint">{employee ? 'ชื่อ กลุ่ม และตำแหน่งมาจากข้อมูลพนักงาน ถ้าไม่ถูกต้องให้แจ้ง HR' :
      'รุ่นนี้ยังไม่มีข้อมูลพนักงานให้แสดง'} ชื่อในทีมและสิทธิ์แก้โดยผู้ดูแลทีม</p>}
  </>;
}

function ProfileForm({ data, shell, saved }: ProfilePageProps) {
  const [avatar, setAvatar] = useState<string | null>(data.avatar_file_id);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget.elements;
    const field = (name: string) => (form.namedItem(name) as HTMLInputElement | HTMLTextAreaElement).value;
    setBusy(true);
    setError('');
    const body: SaveProfileBody = { intro: field('intro'), ask_me: field('ask_me'), avatar_file_id: avatar, version: field('version') || null };
    try {
      await api.post('/api/profile', body);
      saved();
    } catch (failure) {
      setBusy(false);
      setError(message(failure));
    }
  };

  const upload = async (input: HTMLInputElement) => {
    const [file] = input.files ?? [];
    if (!file) return;
    setError('กำลังอัปโหลดรูป…');
    try {
      if (file.size > MAX_IMAGE) throw new Error('รูปใหญ่เกิน 5 MB');
      const result = await api.upload(file);
      if (!result.mime.startsWith('image/')) throw new Error('เลือกไฟล์รูปภาพ');
      setAvatar(result.id);
      setError('อัปโหลดแล้ว กด “บันทึกโปรไฟล์” เพื่อใช้รูปนี้');
    } catch (failure) {
      setError(message(failure));
    }
  };

  return <form id="profile-form" className="section-body" noValidate onSubmit={(event) => { void submit(event); }}>
    <div className="formgroup"><label htmlFor="profile-intro">แนะนำตัว</label>
      <textarea id="profile-intro" name="intro" maxLength={500} rows={2} placeholder="ตอนนี้ดูแลงานอะไรอยู่" defaultValue={data.intro ?? ''} /></div>
    <div className="formgroup"><label htmlFor="profile-ask">เรื่องที่ถามฉันได้</label>
      <textarea id="profile-ask" name="ask_me" maxLength={300} rows={2} placeholder="เช่น Power BI, การส่งรายงาน CTC" defaultValue={data.ask_me ?? ''} /></div>
    <div className="formgroup">{shell.uploads ? <><label htmlFor="profile-avatar">รูปโปรไฟล์ <span className="sub">PNG, JPG, WEBP ไม่เกิน 5 MB</span></label>
      <input type="file" id="profile-avatar" accept=".png,.jpg,.jpeg,.webp" onChange={(event) => { void upload(event.currentTarget); }} /></> :
      <><p><b>รูปโปรไฟล์</b></p><p className="uploads-off">ยังไม่ได้เปิดใช้การอัปโหลดไฟล์ ตอนนี้ Hub จะแสดงไอคอนแทนรูป</p></>}</div>
    <input type="hidden" name="version" value={data.updated_at ?? ''} />
    <p className="field-hint">คนอื่นเห็นส่วนนี้ตามการตั้งค่า “ผู้ชมพอร์ต” ของคุณ</p>
    <p className="field-error" id="profile-error" role="alert">{error}</p>
    <div className="row-actions"><button type="submit" className="btn primary" disabled={busy}>บันทึกโปรไฟล์</button>
      {' '}<ButtonLink href={link('overview')}>ไว้ทำทีหลัง</ButtonLink></div></form>;
}

export function ProfilePage(props: ProfilePageProps) {
  const { data } = props;
  const portfolio = data.can_edit ? link('learning') : link('learning', { member: data.owner.id });
  const about = data.can_edit ? <ProfileForm {...props} /> : !data.visible ?
    <p className="section-body">สมาชิกคนนี้จำกัดผู้ชมพอร์ตและคำแนะนำตัว</p> :
    data.intro || data.ask_me || data.skills ? <dl className="metadata section-body"><Description title="แนะนำตัว" text={data.intro} />
      <Description title="เรื่องที่ถามได้" text={data.ask_me} /><Description title="ทักษะ" text={data.skills} /></dl> :
      <div className="empty"><Icon name="document" /><p>ยังไม่ได้เขียนแนะนำตัว</p></div>;
  const more = data.can_edit ? <div className="section-body"><p>เพิ่มทีหลังได้ ไม่ต้องทำครบตอนนี้</p><div className="row-actions">
      <ButtonLink href={link('learning', { edit: '1' })}>เพิ่มทักษะและปักหมุดผลงาน</ButtonLink>
      {' '}<ButtonLink href={link('notifications')}>ตั้งค่าการแจ้งเตือน</ButtonLink>
      {' '}<ButtonLink href={portfolio}>เปิด Learning Portfolio</ButtonLink></div></div> :
    <div className="section-body row-actions">{data.visible && <ButtonLink href={portfolio}>เปิด Learning Portfolio</ButtonLink>}
      {' '}<ButtonLink href={link('knowledge', { author: data.owner.id })}>โพสต์ที่แชร์</ButtonLink></div>;
  return <>
    <Panel title="ข้อมูลสมาชิก" icon="profile"><Identity data={data} shell={props.shell} /></Panel>
    <Panel title={data.can_edit ? 'ส่วนที่คุณแก้ได้' : 'แนะนำตัว'} icon="edit">{about}</Panel>
    {data.achievements.me && <Panel title="ความสำเร็จของฉัน" icon="status-success"><Achievements me={data.achievements.me} /></Panel>}
    <Panel title="ต่อจากโปรไฟล์" icon="team">{more}</Panel>
  </>;
}
