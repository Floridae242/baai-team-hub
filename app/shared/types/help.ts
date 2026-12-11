// What "หาคนช่วย" reads: my requests from GET /api/state, and the people GET /api/finder returns for a search.
import type { Flag, HelpRequest, HelpStatus, Role, TeamMember } from './state';

export interface HelpEvent { status: HelpStatus; actor_name: string; created_at: string; note: string | null }

export interface HelpRequestRow extends HelpRequest {
  requester_id: string; problem: string; tried: string | null; skills: string | null; updated_at: string;
  confirmed_at: string | null;
  effort: 'quick' | 'hours' | 'day' | 'days' | null; work_mode: 'remote' | 'onsite' | 'either' | null; place: string | null; project: string | null;
  events: HelpEvent[];
  source: (HelpRequest['source'] & { title: string }) | null;
}

export interface HelpState {
  user: { id: string; role: Role };
  members: Array<TeamMember & { portfolio_open: Flag }>;
  requests: HelpRequestRow[];
}

export type Readiness = 'available' | 'limited' | 'busy';

export interface FinderWork { kind: 'post' | 'community' | 'ndp' | 'learning'; id: string; label: string; role: string; title: string; detail: string | null }

export interface FinderPerson {
  id: string; display_name: string; role: Role; team_name: string;
  matched_must: string[]; matched_nice: string[]; missing: string[];
  works: FinderWork[]; work_count: number;
  claims: Array<{ role: string; title: string }>;
  assessments: Array<{ title: string; level: number; date: string }>;
  availability: { status: Readiness; until_on: string | null; note: string | null; updated_at: string } | null;
}

export interface FinderResult {
  source: { kind: string; id: string; title: string; parent: string | null } | null;
  skills: { must: string[]; nice: string[] };
  q: string; start: string; end: string;
  people: FinderPerson[];
}
