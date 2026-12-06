// One entry as a button, as an agenda row, and as the agenda list.
import { longDay, today } from '../shared/format';
import { Icon } from '../shared/ui';
import { eventKinds, type CalendarEvent } from './events';

export function EventButton({ event, extra = '' }: { event: CalendarEvent; extra?: string }) {
  const [kindName, symbol] = eventKinds[event.kind];
  const text = [kindName, event.title, event.status].filter(Boolean).join(' · ');
  return <button type="button" className={`cal-event cal-${event.kind}${extra}`} data-action="event" data-id={event.key}
    data-from={event.from} data-to={event.to} aria-label={text} title={text}>
    <Icon name={symbol} /><span>{event.time && <><b>{event.time}</b>{' '}</>}{event.siteCode || event.title}</span>
  </button>;
}

export function AgendaRow({ event }: { event: CalendarEvent }) {
  const [kindName] = eventKinds[event.kind];
  const when = event.from === event.to ? (event.time ? `${event.time} น.` : 'ทั้งวัน') : `${longDay(event.from)} – ${longDay(event.to)}`;
  return <li><EventButton event={event} extra=" cal-row" />
    <p>{`${kindName} · ${when}${event.status ? ' · ' + event.status : ''} · ${event.ownerRole} ${event.ownerName || 'ยังไม่มีผู้รับผิดชอบ'}`}</p>
    {!event.owners.length && <span className="pill orange">ยังไม่มีผู้รับผิดชอบ</span>}
  </li>;
}

export function Agenda({ events, month }: { events: CalendarEvent[]; month: string }) {
  const first = month + '-01';
  const groups = new Map<string, CalendarEvent[]>();
  for (const event of events) {
    const key = event.from < first ? first : event.from;
    groups.set(key, [...(groups.get(key) ?? []), event]);
  }
  const now = today();
  return <ol className="cal-agenda">
    {[...groups.keys()].sort().map((date) => <li key={date}>
      <h3 className={date === now ? 'cal-today' : undefined}>{longDay(date)}{date === now && ' · วันนี้'}</h3>
      <ul>{groups.get(date)!.map((event) => <AgendaRow key={event.key} event={event} />)}</ul>
    </li>)}
  </ol>;
}
