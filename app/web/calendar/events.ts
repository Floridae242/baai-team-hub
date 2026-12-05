// Calendar entries made from the team state. The old screens keep their own copy for the entry dialog and the
// home list (ui/calendar/calendar.js); tests/calendar-model.test.mjs fails if the two disagree.
import { bangkokDay, clock, dateLabel, link } from '../shared/format';
import type { HelpStatus, TeamState, TopicTask } from '../../shared/types/state';

export const eventKinds = {
  due: ['กำหนดส่ง CTC', 'reporting-period'],
  followup: ['วันติดตาม', 'team'],
  skill: ['ช่วงใช้ทักษะ', 'skill-demand'],
  help: ['งานช่วยเหลือ', 'discussion'],
  task: ['งานติดตาม', 'team'],
} as const;
export type EventKind = keyof typeof eventKinds;

export interface CalendarEvent {
  /** `<kind>:<record id>`; the old entry dialog opens by this. */
  key: string;
  kind: EventKind;
  title: string;
  site: string | null;
  siteCode: string;
  source: string;
  from: string;
  to: string;
  time: string;
  status: string;
  mine: boolean;
  owners: (string | null)[];
  ownerName: string | null;
  ownerRole: string;
  detail: string | null;
}

/** Words the shell owns, passed in so each is written in one place. */
export interface CalendarLabels {
  reports: Record<string, readonly [string, string]>;
  priority: Record<string, readonly [string, string]>;
  helpStatus: Record<HelpStatus, readonly [string, ...unknown[]]>;
  helpKinds: Record<string, string>;
  entries: Record<string, string>;
}

const topicHome = { site: 'ctc', ndp: 'ndp', skill: 'skills' } as const;
const taskHref = (task: TopicTask): string => link(topicHome[task.topic_kind], task.topic_kind === 'site' ?
  { site: task.topic_id, section: 'updates', item: 'e-' + task.id } : { id: task.topic_id, section: 'updates', item: 'e-' + task.id });

function periodEvents(state: TeamState, labels: CalendarLabels): CalendarEvent[] {
  const people = new Map(state.members.map((member) => [member.id, member.display_name]));
  const assignees = (siteId: string) => state.sites.find((site) => site.id === siteId)?.assignees ?? [];
  const names = (ids: string[]) => ids.map((id) => people.get(id)).filter(Boolean).join(', ');
  return state.periods.flatMap((item) => {
    const base = { site: item.site_id, siteCode: item.site_code, title: `${item.site_code} · ${item.site_name}`,
      source: link('ctc', { site: item.site_id, id: item.id }) };
    const list: CalendarEvent[] = [];
    if (item.report_status !== 'waived') {
      list.push({ ...base, key: 'due:' + item.id, kind: 'due', from: bangkokDay(item.due_at), to: bangkokDay(item.due_at),
        time: clock(item.due_at), status: labels.reports[item.report_status]![0], mine: Boolean(item.assigned),
        owners: assignees(item.site_id), ownerName: names(assignees(item.site_id)), ownerRole: 'ผู้รับผิดชอบ',
        detail: `รอบ ${dateLabel(item.starts_on)} – ${dateLabel(item.ends_on)}` });
    }
    if (item.followup_on) {
      list.push({ ...base, key: 'followup:' + item.id, kind: 'followup', from: item.followup_on, to: item.followup_on, time: '',
        status: '', mine: item.followup_owner_id === state.user.id, owners: [item.followup_owner_id],
        ownerName: item.followup_owner_name, ownerRole: 'ผู้รับผิดชอบติดตาม', detail: item.next_action });
    }
    return list;
  });
}

// Only requests this person sent or received are in the state, so only they see these dates.
const helpEvents = (state: TeamState, labels: CalendarLabels): CalendarEvent[] => state.requests.flatMap((item) => {
  if (!item.due_on || ['declined', 'cancelled'].includes(item.status)) return [];
  return [{ key: 'help:' + item.id, kind: 'help', site: item.source?.kind === 'ctc' ? item.source.parent ?? null : '', siteCode: '',
    title: item.title, source: link('help', { tab: item.recipient_id === state.user.id ? 'inbox' : 'sent' }),
    from: item.due_on, to: item.due_on, time: '', status: labels.helpStatus[item.status][0], mine: true, owners: [item.recipient_id],
    ownerName: item.recipient_name, ownerRole: 'ผู้รับผิดชอบ', detail: `${labels.helpKinds[item.kind]} จาก ${item.requester_name}` }];
});

// Only agreed periods are shown; a proposal has no confirmed dates yet.
function skillEvents(state: TeamState, labels: CalendarLabels): CalendarEvent[] {
  const mySites = new Set(state.sites.filter((site) => site.can_edit).map((site) => site.id));
  const sites = new Map(state.sites.map((site) => [site.id, site]));
  const people = new Map(state.members.map((member) => [member.id, member.display_name]));
  return state.demands.flatMap((item) => {
    if (!item.confirmed_at) return [];
    const owners = (item.site_id && sites.get(item.site_id)?.assignees) || [];
    return [{ key: 'skill:' + item.id, kind: 'skill', site: item.site_id, siteCode: '', title: item.title,
      source: link('skills', { id: item.id }), from: item.starts_on!, to: item.ends_on!, time: '',
      status: item.status === 'open' ? 'ยืนยันแล้ว' : 'ปิดแล้ว',
      mine: item.status === 'open' && (item.my_level === null || (item.site_id !== null && mySites.has(item.site_id))),
      owners, ownerName: owners.map((id) => people.get(id)).filter(Boolean).join(', '), ownerRole: 'ผู้ดูแลไซต์',
      detail: `${item.site_name ?? 'ไม่ระบุไซต์'} · ระดับความต้องการ${labels.priority[item.priority]![0]}` }];
  });
}

const taskEvents = (state: TeamState, labels: CalendarLabels): CalendarEvent[] => state.tasks.flatMap((item) => {
  if (!item.due_on) return [];
  return [{ key: 'task:' + item.id, kind: 'task', site: item.topic_kind === 'site' ? item.topic_id : '', siteCode: '', title: item.title,
    source: taskHref(item), from: item.due_on, to: item.due_on, time: '', status: item.status === 'done' ? 'เสร็จแล้ว' : 'เปิดอยู่',
    mine: item.owner_id === state.user.id, owners: item.owner_id ? [item.owner_id] : [], ownerName: item.owner_name || '',
    ownerRole: 'ผู้รับผิดชอบ', detail: `${item.topic_title} · ${labels.entries[item.type]}` }];
});

export function buildEvents(state: TeamState, labels: CalendarLabels): CalendarEvent[] {
  return [...periodEvents(state, labels), ...skillEvents(state, labels), ...helpEvents(state, labels), ...taskEvents(state, labels)]
    .sort((a, b) => a.from.localeCompare(b.from) || a.time.localeCompare(b.time) || a.title.localeCompare(b.title, 'th'));
}
