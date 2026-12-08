// The member directory: one card for each person, with the ways into their portfolio, profile and posts.
import { link } from '../shared/format';
import { ButtonLink, Icon, Mascot, TextLink } from '../shared/ui';
import type { DirectoryData, DirectoryMember, MemberRole } from '../../shared/types/directory';

const roleLabels: Record<MemberRole, string> = { member: 'สมาชิก', lead: 'หัวหน้าทีม', admin: 'ผู้ดูแล' };

export interface MembersPageProps {
  data: DirectoryData;
  /** The address of a person's portfolio (the shell knows whose it is). */
  personHref: (id: string) => string;
}

const Empty = ({ message, illustrated = false }: { message: string; illustrated?: boolean }) =>
  <div className="empty">{illustrated ? <Mascot name="empty" /> : <Icon name="document" />}<p>{message}</p></div>;

export function MembersPage({ data, personHref }: MembersPageProps) {
  const { members } = data;
  const card = (person: DirectoryMember) => <article key={person.id} className="compact-item"
    data-search-text={[person.display_name, person.skills, person.ask_me, ...person.tags, ...person.works].filter(Boolean).join(' ')}>
    <div className="itemtop"><h3>{person.display_name}</h3><span className="pill ">{roleLabels[person.role]}</span></div>
    {person.skills && <p>ทักษะ: {person.skills}</p>}{person.ask_me && <p>ถามได้เรื่อง: {person.ask_me}</p>}
    {person.tags.length > 0 && <p className="badges">{person.tags.map((tag) => <span key={tag} className="pill blue">{tag}</span>)}</p>}
    <div className="row-actions">{person.portfolio_open ? <ButtonLink href={personHref(person.id)}>เปิดพอร์ต</ButtonLink> : <span className="sub">พอร์ตจำกัดผู้ชม</span>}
      {' '}<TextLink href={link('profile', { member: person.id })}>โปรไฟล์</TextLink>
      {' '}<TextLink href={link('knowledge', { author: person.id })}>โพสต์ที่แชร์</TextLink></div></article>;
  return <section className="panel"><header className="panelhead"><h2>สมาชิกในทีม</h2></header>
    <div id="search-results">
      <p className="result-count" data-result-count role="status">{members.length} รายการ</p>
      {members.length ? members.map(card) : <Empty message="ยังไม่มีสมาชิก" illustrated />}
      {members.length > 0 && <div data-no-match hidden><Empty message="ไม่พบรายการที่ตรงกับคำค้น" illustrated />
        <div className="empty-action"><button type="button" className="btn secondary" data-action="clear-search" data-id="">ล้างคำค้น</button></div></div>}
    </div></section>;
}
