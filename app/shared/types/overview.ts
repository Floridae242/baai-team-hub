// What the overview page reads from GET /api/state.
import type { CtcPeriod } from './ctc';
import type { CommunityTopic } from './community';
import type { ProposalRow } from './proposals';
import type { SkillDemandRow, SkillsState } from './skills';

export interface HomeLayout { order: string[]; hidden: string[] }

export interface OverviewState {
  user: { id: string; role: 'member' | 'lead' | 'admin'; team_slug: string; team_open?: boolean | number; can_propose?: boolean | number };
  periods: CtcPeriod[];
  demands: SkillDemandRow[];
  proposals: ProposalRow[];
  recent_topics: CommunityTopic[];
  members: Array<{ id: string; display_name: string }>;
  requests: SkillsState['requests'];
}

/** GET /api/settings, as the team settings page reads it. */
export interface SettingsConfig {
  members: Array<{ id: string; display_name: string; identity_subject?: string; role: 'member' | 'lead' | 'admin'; active: number | boolean; can_propose: number | boolean }>;
  assignments: Array<{ site_id: string; user_id: string }>;
}
