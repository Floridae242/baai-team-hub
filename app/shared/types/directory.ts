// GET /api/directory: the members of the team and what each has opened to me.
export type MemberRole = 'member' | 'lead' | 'admin';

export interface DirectoryMember {
  id: string; display_name: string; role: MemberRole;
  /** False when the person limited their portfolio and I may not open it; skills, ask_me and works are then empty. */
  portfolio_open: boolean;
  skills: string | null; ask_me: string | null; works: string[]; tags: string[];
}

export interface DirectoryData { members: DirectoryMember[] }
