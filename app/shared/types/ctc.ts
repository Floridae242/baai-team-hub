// `sites` and `periods` of GET /api/state as the CTC page reads them.
import type { Role } from './state';
import type { SkillsState } from './skills';

export type Cadence = 'weekly' | 'biweekly' | 'monthly' | 'custom';
export type WorkStatus = 'ontrack' | 'risk' | 'blocked';

export interface CtcSite {
  id: string; site_code: string; name: string; customer_name: string; customer_code: string | null;
  cadence: Cadence; active: number | boolean; can_edit: number; assignees: string[];
}

export interface CtcPeriod {
  id: string; site_id: string; site_code: string; site_name: string; customer_name: string; customer_code: string | null;
  starts_on: string; ends_on: string; due_at: string; waived: number | boolean;
  report_status: 'submitted' | 'pending' | 'overdue' | 'waived'; assigned: number | boolean; can_edit: number;
  update_id: string | null; author_id: string | null; author_name: string | null;
  work_status: 'ontrack' | 'risk' | 'blocked' | null;
  summary: string | null; impact: string | null; next_action: string | null;
  followup_owner_id: string | null; followup_owner_name: string | null; followup_on: string | null;
  submitted_at: string | null; updated_at: string | null;
}

export interface CtcState {
  user: { id: string; role: Role; team_slug: string; team_open?: boolean | number };
  sites: CtcSite[];
  periods: CtcPeriod[];
  requests: SkillsState['requests'];
}
