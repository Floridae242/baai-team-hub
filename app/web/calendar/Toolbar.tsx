// Month moves, view and scope, and the filters. Every control only changes the address.
import { addMonths, link, monthName, monthTitle, today } from '../shared/format';
import { ActionButton, ButtonLink, Options, TextLink, type Choice } from '../shared/ui';
import { eventKinds } from './events';
import { calendarHref, type CalendarSettings, type Changes } from './settings';
import type { Site, TeamMember } from '../../shared/types/state';

export interface ToolbarProps {
  params: URLSearchParams;
  settings: CalendarSettings;
  members: TeamMember[];
  sites: Site[];
  /** Opens another calendar address, then returns focus to the control named by `focus`. */
  open: (hash: string, focus: string) => void;
}

function MonthJump({ params, settings, open }: ToolbarProps) {
  const [year, number] = settings.month.split('-') as [string, string];
  const nowYear = Number(today().slice(0, 4));
  const years = [...new Set([...Array.from({ length: 6 }, (_, index) => nowYear - 2 + index), Number(year)])].sort();
  const jump = (month: string, focus: string) => {
    const next = new URLSearchParams(params);
    next.set('month', month);
    next.delete('day');
    open(link('calendar', next), focus);
  };
  return <div className="cal-jump">
    <label className="sr-only" htmlFor="jump-month">ไปที่เดือน</label>
    <select id="jump-month" defaultValue={number} onChange={(event) => jump(`${year}-${event.target.value}`, '#jump-month')}>
      <Options choices={Array.from({ length: 12 }, (_, index) => ({ value: String(index + 1).padStart(2, '0'), title: monthName(index + 1) }))} />
    </select>
    <label className="sr-only" htmlFor="jump-year">ไปที่ปี</label>
    <select id="jump-year" defaultValue={year} onChange={(event) => jump(`${event.target.value}-${number}`, '#jump-year')}>
      <Options choices={years.map((item) => ({ value: String(item), title: String(item + 543) }))} />
    </select>
  </div>;
}

function ToggleLinks({ label, current, choices, href }: { label: string; current: string; choices: Choice[]; href: (value: string) => string }) {
  return <nav className="filter-links" aria-label={label}>
    {choices.map(({ value, title }) =>
      <a key={value} href={href(value)} aria-current={current === value ? 'true' : undefined}>{title}</a>)}
  </nav>;
}

function Filter({ id, title, value, choices, placeholder, params, open }: {
  id: string; title: string; value: string; choices: Choice[]; placeholder: string;
  params: URLSearchParams; open: ToolbarProps['open'];
}) {
  const change = (next: string) => {
    const copy = new URLSearchParams(params);
    copy.delete('id');
    if (next) copy.set(id, next);
    else copy.delete(id);
    open(link('calendar', copy), '#cal-' + id);
  };
  // A value from the address that is not offered shows the placeholder, as a plain select would.
  const known = choices.some((choice) => choice.value === value) ? value : '';
  return <div className="select-control"><label htmlFor={'cal-' + id}>{title}</label>
    <select id={'cal-' + id} defaultValue={known} onChange={(event) => change(event.target.value)}>
      <Options choices={choices} placeholder={placeholder} />
    </select></div>;
}

function PeoplePicker({ params, settings, members, open }: ToolbarProps) {
  const toggle = (id: string, checked: boolean) => {
    const chosen = new Set(settings.who);
    if (checked) chosen.add(id);
    else chosen.delete(id);
    // Kept in the order of the member list, so the same choice always gives the same address.
    const who = members.filter((member) => chosen.has(member.id)).map((member) => member.id);
    const next = new URLSearchParams(params);
    next.set('scope', 'members');
    next.delete('owner');
    if (who.length) next.set('who', who.join(','));
    else next.delete('who');
    open(link('calendar', next), `[data-person="${CSS.escape(id)}"]`);
  };
  return <fieldset className="cal-people"><legend>เลือกสมาชิก (เลือกได้หลายคน)</legend>
    {members.map((member) => <label key={member.id} className="check">
      <input type="checkbox" data-person={member.id} value={member.id} defaultChecked={settings.who.includes(member.id)}
        onChange={(event) => toggle(member.id, event.target.checked)} />{member.display_name}</label>)}
    {!settings.who.length && <p className="sub">ยังไม่ได้เลือกสมาชิก</p>}
  </fieldset>;
}

export function Toolbar(props: ToolbarProps) {
  const { params, settings, sites } = props;
  const to = (changes: Changes) => calendarHref(params, settings, changes);
  return <div className="page-tools">
    <div className="cal-bar-row">
      <ButtonLink href={to({ month: addMonths(settings.month, -1) })}>เดือนก่อน</ButtonLink>
      <h2>{monthTitle(settings.month)}</h2>
      <ButtonLink href={to({ month: addMonths(settings.month, 1) })}>เดือนถัดไป</ButtonLink>
      <ButtonLink href={to({ month: today().slice(0, 7) })}>วันนี้</ButtonLink>
      <MonthJump {...props} />
      <ActionButton action="view-settings">ปรับมุมมอง</ActionButton>
      <TextLink href={link('calendar')}>ล้างตัวกรอง</TextLink>
    </div>
    <div className="cal-bar-row">
      <ToggleLinks label="มุมมอง" current={settings.mode} href={(mode) => to({ mode })}
        choices={[{ value: 'month', title: 'เดือน' }, { value: 'agenda', title: 'Agenda' }]} />
      <ToggleLinks label="ขอบเขตงาน" current={settings.scope} href={(scope) => to({ scope })}
        choices={[{ value: 'mine', title: 'ของฉัน' }, { value: 'members', title: 'ตามสมาชิก' }, { value: 'team', title: 'ทั้งทีม' }]} />
    </div>
    <div className="cal-filters">
      <Filter id="kind" title="ประเภทงาน" value={settings.kind} placeholder="ทุกประเภท" params={params} open={props.open}
        choices={Object.entries(eventKinds).map(([value, [title]]) => ({ value, title }))} />
      {settings.scope === 'members' && <PeoplePicker {...props} />}
      <Filter id="site" title="ไซต์" value={settings.site} placeholder="ทุกไซต์" params={params} open={props.open}
        choices={sites.map((site) => ({ value: site.id, title: `${site.site_code} · ${site.name}` }))} />
    </div>
  </div>;
}
