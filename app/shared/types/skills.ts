// What the skills page reads from GET /api/state (`demands`, `requests`) and GET /api/skills/:id (`results`).
import type { Flag, HelpRequest, Priority, Role, Site, SkillDemand, TeamMember } from './state';

export interface SkillDemandRow extends SkillDemand {
  description: string | null; work_example: string | null; link_url: string | null;
  starts_on: string; ends_on: string;
  created_by_name: string; updated_by_name: string | null;
  my_evidence: string | null; my_evidence_url: string | null;
  /** How many active members have answered. */
  answered: number;
  /** For a lead: how many members chose each level 0..5. */
  levels?: number[]; last_assessed_at?: string | null;
}

export interface SkillsState {
  user: { id: string; role: Role };
  members: Array<TeamMember & { portfolio_open: Flag }>;
  sites: Site[];
  demands: SkillDemandRow[];
  requests: Array<HelpRequest & { requester_name: string }>;
}

export type { Priority };
