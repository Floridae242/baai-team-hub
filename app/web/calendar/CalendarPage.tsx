// The calendar page. It reads the team state the shell has already loaded and keeps no data of its own:
// what is shown follows from that state and the address.
import { addMonths, link, longDay, monthTitle } from '../shared/format';
import { ActionButton, ButtonLink, Heading, Mascot, TextLink } from '../shared/ui';
import { Agenda, AgendaRow } from './Entries';
import { buildEvents, type CalendarEvent, type CalendarLabels } from './events';
import { MonthGrid } from './MonthGrid';
import { calendarHref, readSettings, type CalendarSettings, type Changes } from './settings';
import { Toolbar, type ToolbarProps } from './Toolbar';
import type { TeamState } from '../../shared/types/state';

export interface CalendarPageProps {
  state: TeamState;
  /** The query part of the address, without '?'. */
  query: string;
  labels: CalendarLabels;
  /** A phone-width window starts on the agenda. */
  narrow: boolean;
  open: ToolbarProps['open'];
}

export const filterEvents = (events: CalendarEvent[], { scope, kind, site, who }: CalendarSettings): CalendarEvent[] =>
  events.filter((event) => (scope === 'team' || (scope === 'mine' ? event.mine : event.owners.some((id) => id !== null && who.includes(id)))) &&
    (!kind || event.kind === kind) && (!site || event.site === site));

// Adding from a chosen day. The forms are the shell's and check rights again on the server.
function DayActions({ state, date }: { state: TeamState; date: string }) {
  const manager = state.user.role !== 'member';
  const own = state.sites.some((site) => site.can_edit);
  if (!manager && !own) return null;
  return <div className="section-body row-actions" aria-label="เพิ่มรายการ">
    {manager && <><ActionButton action="add-demand" id={date}>เพิ่มช่วงใช้ทักษะ</ActionButton>
      <ActionButton action="add-period" id={date}>เพิ่มรอบรายงาน CTC</ActionButton></>}
    {own && <TextLink href={link('ctc', { view: 'mine' })}>เขียนอัปเดตและวันติดตามที่รอบรายงาน</TextLink>}
  </div>;
}

export function CalendarPage({ state, query, labels, narrow, open }: CalendarPageProps) {
  const params = new URLSearchParams(query);
  const settings = readSettings(params, { members: state.members, role: state.user.role, narrow });
  const { month, mode, scope, day } = settings;
  const events = filterEvents(buildEvents(state, labels), settings);
  const inMonth = events.filter((event) => event.from <= addMonths(month, 1) + '-00' && event.to >= month + '-01');
  const to = (changes: Changes) => calendarHref(params, settings, changes);
  const filtered = Boolean(settings.kind || settings.site || scope !== 'team');
  const dayEvents = day ? events.filter((event) => event.from <= day && event.to >= day) : [];
  const nothing = !inMonth.length && <>
    <div className="empty"><Mascot name="empty" /><p>ไม่มีรายการในเดือนนี้</p></div>
    {filtered && <div className="empty-action">
      <ButtonLink href={to({ scope: 'team', kind: '', who: '', owner: '', site: '' })}>ดูงานทีมทั้งหมด</ButtonLink></div>}
  </>;
  return <>
    <Heading title="ปฏิทินงาน" description="กำหนดส่งรายงาน วันติดตามลูกค้า ช่วงที่ต้องใช้ทักษะ และงานช่วยเหลือของฉัน · เวลาไทย" />
    <Toolbar params={params} settings={settings} members={state.members} sites={state.sites} open={open} />
    {day && <section className="panel">
      <header className="panelhead"><h2>{'รายการวันที่ ' + longDay(day)}</h2><TextLink href={to({})}>ปิดรายการวันนี้</TextLink></header>
      <ul className="cal-day-list">{dayEvents.length ? dayEvents.map((event) => <AgendaRow key={event.key} event={event} />) :
        <li>ไม่มีรายการในวันนี้</li>}</ul>
      <DayActions state={state} date={day} />
    </section>}
    <section className="panel cal-panel" aria-label={monthTitle(month)}>
      {mode === 'month' ? <><MonthGrid events={events} month={month} dayHref={(date) => to({ day: date })} />{nothing}</> :
        nothing || <Agenda events={inMonth} month={month} />}
    </section>
  </>;
}
