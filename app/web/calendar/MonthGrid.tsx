// The month as weeks starting on Monday. Skill periods run across days; other entries sit on their day.
import { addDays, addMonths, longDay, today } from '../shared/format';
import { EventButton } from './Entries';
import type { CalendarEvent } from './events';

const lanes = 3;
const perDay = 3;

function Week({ start, events, month, dayHref }: { start: string; events: CalendarEvent[]; month: string; dayHref: (date: string) => string }) {
  const days = Array.from({ length: 7 }, (_, index) => addDays(start, index));
  const end = days[6]!;
  const bars = events.filter((event) => event.kind === 'skill' && event.from <= end && event.to >= start);
  const shown = bars.slice(0, lanes);
  const now = today();
  return <div className="cal-week">
    {days.map((date, index) => {
      const count = events.filter((event) => event.from <= date && event.to >= date).length;
      return <a key={date} href={dayHref(date)} aria-label={`${longDay(date)} ${count} รายการ`}
        className={`cal-number gc-${index + 1}${date.startsWith(month) ? '' : ' cal-outside'}${date === now ? ' cal-today' : ''}`}>
        {Number(date.slice(8))}{count > 0 && <span className="cal-count">{count}</span>}</a>;
    })}
    {shown.map((event, row) => {
      const from = Math.max(0, days.indexOf(event.from));
      const to = event.to > end ? 7 : days.indexOf(event.to) + 1;
      return <div key={event.key} className={`cal-span gc-${from + 1} ge-${to + 1} gr-${row + 2}`}>
        <EventButton event={event} extra=" cal-bar" /></div>;
    })}
    {days.map((date, index) => {
      const points = events.filter((event) => event.kind !== 'skill' && event.from === date);
      const hidden = Math.max(0, points.length - perDay) + bars.slice(lanes).filter((event) => event.from <= date && event.to >= date).length;
      return <div key={date} className={`cal-cell gc-${index + 1} gr-${shown.length + 2}`}>
        {points.slice(0, perDay).map((event) => <EventButton key={event.key} event={event} />)}
        {hidden > 0 && <a className="cal-more" href={dayHref(date)}>{`อีก ${hidden} รายการ`}</a>}
      </div>;
    })}
  </div>;
}

export function MonthGrid({ events, month, dayHref }: { events: CalendarEvent[]; month: string; dayHref: (date: string) => string }) {
  const first = month + '-01';
  const offset = (new Date(first).getUTCDay() + 6) % 7;
  const last = addDays(addMonths(month, 1) + '-01', -1);
  const weeks: string[] = [];
  for (let start = addDays(first, -offset); start <= last; start = addDays(start, 7)) weeks.push(start);
  return <div className="cal-grid">
    <div className="cal-week cal-names" aria-hidden="true">{['จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส', 'อา'].map((name) => <span key={name}>{name}</span>)}</div>
    {weeks.map((start) => <Week key={start} start={start} events={events} month={month} dayHref={dayHref} />)}
  </div>;
}
