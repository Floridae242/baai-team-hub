// `proposals` of GET /api/state: the NDP proposals of the team.
import type { Role } from './state';

export interface ProposalRow {
  id: string; type: 'skill' | 'technology'; title: string; problem: string; team_use: string;
  next_action: string | null; reference_url: string | null; target_customers: string | null; sales_note: string | null;
  author_id: string; author_name: string; updated_by_name: string | null; owner_name: string | null;
  updated_at: string; archived_at: string | null;
}

export interface NdpState {
  user: { id: string; role: Role; team_slug: string; team_open?: boolean | number; can_propose?: boolean | number };
  proposals: ProposalRow[];
  requests: import('./skills').SkillsState['requests'];
}
