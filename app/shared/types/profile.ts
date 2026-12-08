// GET /api/profile[?member=id]: the work-contact card of a member. POST /api/profile (SaveProfileBody) saves my own.
import type { MemberRole } from './directory';

export interface ProfileData {
  owner: { id: string; display_name: string; role: MemberRole };
  can_edit: boolean;
  /** False when the owner limited the portfolio audience; intro, ask_me and skills are then empty. */
  visible: boolean;
  intro: string | null; ask_me: string | null; skills: string | null;
  avatar_file_id: string | null; updated_at: string | null;
}

export interface SaveProfileBody { intro: string; ask_me: string; avatar_file_id: string | null; version: string | null }

/** What the sign-in knows about me, shown only on my own profile. */
export interface EmployeeInfo { name?: string; employeeGroup?: string; employeeGroupName?: string; positionDescription?: string }
