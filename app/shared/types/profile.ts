// GET /api/profile[?member=id]: the work-contact card of a member. POST /api/profile (SaveProfileBody) saves my own.
import type { MemberRole } from './directory';

export interface ProfileData {
  owner: { id: string; display_name: string; role: MemberRole };
  can_edit: boolean;
  /** False when the owner limited the portfolio audience; intro, ask_me and skills are then empty. */
  visible: boolean;
  intro: string | null; ask_me: string | null; skills: string | null;
  avatar_file_id: string | null; updated_at: string | null;
  achievements: ProfileAchievements;
}

export interface AchievementEquipped { badge: { id: string; name: string } | null; frame: { id: string; name: string } | null }
export interface AchievementRuleRow {
  id: string; name: string; kind: 'badge' | 'achievement'; once: boolean; how: string; points: number; enabled: boolean;
  unlocked: boolean; earned_at: string | null;
}
export interface AchievementFrameRow { id: string; name: string; how: string; unlocked: boolean; needed: number }
export interface AchievementHistoryRow {
  id: string; rule: string; points: number; reason: string; granted_at: string; revoked_at: string | null; revoked_reason: string | null;
}
/** Only on my own profile (`me`); on anyone else's only what they wear. "แต้มสะสม" is separate from the leaderboard score. */
export interface ProfileAchievements {
  equipped: AchievementEquipped;
  me: null | {
    points: number; frame_at: number; rules: AchievementRuleRow[]; frames: AchievementFrameRow[]; next: AchievementFrameRow | null;
    history: AchievementHistoryRow[]; can_configure: boolean; version: string | null;
  };
}

export interface SaveProfileBody { intro: string; ask_me: string; avatar_file_id: string | null; version: string | null }

/** What the sign-in knows about me, shown only on my own profile. */
export interface EmployeeInfo { name?: string; employeeGroup?: string; employeeGroupName?: string; positionDescription?: string }
