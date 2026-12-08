// The parts of the REST contract the migrated code reads. Field names, value types and nulls follow what the
// API sends today: dates are 'YYYY-MM-DD' text, instants are ISO text, and database booleans arrive as 0 or 1.
// tests/calendar-contract.test.mjs checks them against real responses.

export type Flag = 0 | 1;
export type Role = 'member' | 'lead' | 'admin';

export interface TeamMember { id: string; display_name: string }
export interface Site { id: string; site_code: string; name: string; can_edit: Flag; assignees: string[] }

export type ReportStatus = 'submitted' | 'pending' | 'overdue' | 'waived';
export interface ReportingPeriod {
  id: string;
  site_id: string;
  site_code: string;
  site_name: string;
  starts_on: string;
  ends_on: string;
  due_at: string;
  report_status: ReportStatus;
  assigned: Flag;
  followup_on: string | null;
  followup_owner_id: string | null;
  followup_owner_name: string | null;
  next_action: string | null;
}

export type Priority = 'high' | 'medium' | 'low';
export interface SkillDemand {
  id: string;
  site_id: string | null;
  site_name: string | null;
  title: string;
  status: string;
  priority: Priority;
  starts_on: string | null;
  ends_on: string | null;
  confirmed_at: string | null;
  my_level: number | null;
}

export type HelpKind = 'consult' | 'assign';
export type HelpStatus = 'waiting' | 'info' | 'active' | 'done' | 'declined' | 'cancelled';
export interface HelpRequest {
  id: string;
  kind: HelpKind;
  title: string;
  status: HelpStatus;
  due_on: string | null;
  recipient_id: string;
  recipient_name: string;
  requester_name: string;
  source: { kind: string; id: string; parent?: string | null } | null;
}

export type TopicKind = 'site' | 'ndp' | 'skill';
export type EntryStatus = 'open' | 'done' | 'archived';
/** A row of `listTasks`: a dated or owned entry of a topic space. */
export interface TopicTask {
  id: string;
  topic_kind: TopicKind;
  topic_id: string;
  topic_title: string | null;
  title: string;
  type: string;
  owner_id: string | null;
  owner_name: string | null;
  due_on: string | null;
  status: EntryStatus;
}

/** The part of `GET /api/state` the calendar reads. */
export interface TeamState {
  user: { id: string; role: Role };
  members: TeamMember[];
  sites: Site[];
  periods: ReportingPeriod[];
  demands: SkillDemand[];
  requests: HelpRequest[];
  tasks: TopicTask[];
  /** Present when `tasks` leaves some out; the calendar then reads the month it shows. */
  tasks_partial?: boolean;
  /** Pages an operator has switched back to the old screens; absent unless the setting is used. */
  legacy_pages?: string[];
}
