// The REST contract of the worker: what a request carries, what a success returns, and the one shape every
// failure takes. Nothing here changes the wire format; it names what the routes already accept and send.
// Text fields arrive as strings and are trimmed and length-checked by worker/core/input.ts, so a value that
// is optional in the form is `string | null | undefined` here.

export type Optional<T> = T | null | undefined;

// ---- Errors -------------------------------------------------------------------------------------------------

/** Why a person could not enter the workspace at all (403 with `access`). */
export type AccessDenied = 'employee' | 'revoked' | 'not_member';

/**
 * Every failure: `error` is the Thai message to show. A 5xx or an upload failure also carries the `reference`
 * that its log lines carry. Sign-in failures (401, 403 with `access`) add the sign-in details.
 */
export interface ApiErrorBody {
  error: string;
  reference?: string;
  access?: AccessDenied;
  support?: string;
  auth?: string;
  sign_in?: string;
  identity_subject?: string;
  can_bootstrap?: boolean;
  demo?: boolean;
}

/** Statuses the worker answers with on failure. 409 is also the answer to an out-of-date `version`. */
export type ApiErrorStatus = 400 | 401 | 403 | 404 | 405 | 409 | 429 | 500 | 503;

// ---- Shared pieces ------------------------------------------------------------------------------------------

/** Most writes answer with the id of the record they touched. */
export interface Created { id: string }
export interface Done { ok: true }
/** Editing sends back the `version` (the record's `updated_at`) it was opened at; a stale one is a 409. */
export interface Versioned { version?: Optional<string> }

export type Priority = 'high' | 'medium' | 'low';

// ---- Request bodies (POST /api/...) -------------------------------------------------------------------------

export interface SaveLearningBody extends Versioned {
  title: string; issuer: string; evidence_url?: Optional<string>; completed_on: string;
}

export interface SaveProposalBody extends Versioned {
  type: 'skill' | 'technology'; title: string; problem: string; team_use: string;
  next_action?: Optional<string>; reference_url?: Optional<string>;
  target_customers?: Optional<string>; sales_note?: Optional<string>;
}

export interface SaveDemandBody extends Versioned {
  site_id?: Optional<string>; title: string; description?: Optional<string>; work_example?: Optional<string>;
  link_url?: Optional<string>; priority: Priority; starts_on: string; ends_on: string; status?: 'open' | 'closed';
}
export interface ConfirmDemandBody extends Versioned { starts_on: string; ends_on: string; priority: Priority }
export interface AssessmentBody { level: 0 | 1 | 2 | 3 | 4 | 5; evidence?: Optional<string>; evidence_url?: Optional<string> }

export interface SavePreferenceBody { key: string; value: unknown }
export interface SaveTeamSettingBody extends Versioned { key: string; value: unknown }

export interface SaveMemberBody {
  identity_subject: string; member_id?: Optional<string>; display_name: string;
  role?: 'member' | 'lead' | 'admin'; active?: boolean; can_propose?: boolean;
}

export interface CommentBody extends Versioned { body: string }
export interface ReactionBody { enabled: boolean }
export interface FlagBody { enabled: boolean; reason?: string }
export interface DeleteWithReasonBody { reason?: Optional<string> }

export interface CommunityTopicBody { category: 'question' | 'knowledge' | 'idea'; title: string; body: string }
export interface CommunityReplyBody { body: string }
export interface HelpfulBody { enabled: boolean }
export interface SolutionBody { reply_id: string; accepted: boolean }
export interface TopicStatusBody { status: 'open' | 'closed' }

export interface HelpRequestBody {
  kind: 'consult' | 'assign'; request_key: string; recipient_id: string; title: string; problem: string;
  tried?: Optional<string>; skills?: Optional<string>; due_on?: Optional<string>;
  effort?: Optional<'quick' | 'hours' | 'day' | 'days'>; work_mode?: Optional<'remote' | 'onsite' | 'either'>;
  place?: Optional<string>; project?: Optional<string>;
  source_kind?: Optional<'ctc' | 'ndp' | 'community' | 'skill'>; source_id?: Optional<string>;
}
export interface AppliedNoteBody { note: string }
export interface AchievementEquipBody { badge: string | null; frame: string | null }
export interface AchievementRulesBody { frame_at: number; version: string | null; [key: string]: unknown }
export type HelpMove = 'accept' | 'decline' | 'ask' | 'reply' | 'finish' | 'cancel' | 'confirm';
export interface HelpMoveBody { move: HelpMove; note?: Optional<string>; version: string }
export type Availability = 'available' | 'limited' | 'busy';
export interface AvailabilityBody { status?: Optional<Availability>; until_on?: Optional<string>; topics?: Optional<string>; note?: Optional<string> }

// ---- Route table --------------------------------------------------------------------------------------------

/** What a write route takes and gives back, keyed by `METHOD path`. Paths with a parameter use `:name`. */
export interface WriteRoutes {
  'POST /api/learning': { body: SaveLearningBody; result: Created };
  'POST /api/learning/:id': { body: SaveLearningBody; result: Created };
  'POST /api/proposals': { body: SaveProposalBody; result: Created };
  'POST /api/proposals/:id': { body: SaveProposalBody; result: Created };
  'POST /api/skills': { body: SaveDemandBody; result: Created };
  'POST /api/skills/:id': { body: SaveDemandBody; result: Created };
  'POST /api/skills/:id/confirm': { body: ConfirmDemandBody; result: Created };
  'POST /api/skills/:id/assessment': { body: AssessmentBody; result: Created };
  'POST /api/preferences': { body: SavePreferenceBody; result: Done };
  'POST /api/team-settings': { body: SaveTeamSettingBody; result: Done };
  'POST /api/settings/members': { body: SaveMemberBody; result: Done };
  'POST /api/knowledge-comments/:id': { body: CommentBody; result: Created };
  'POST /api/knowledge/:id/comments': { body: CommentBody; result: Created };
  'POST /api/knowledge/:id/like': { body: ReactionBody; result: { enabled: boolean } };
  'POST /api/knowledge/:id/bookmark': { body: ReactionBody; result: { enabled: boolean } };
  'POST /api/knowledge/:id/applied': { body: ReactionBody; result: { enabled: boolean } };
  'POST /api/knowledge/:id/flag': { body: FlagBody; result: { enabled: boolean } };
  'POST /api/community': { body: CommunityTopicBody; result: Created };
  'POST /api/community/:id/reply': { body: CommunityReplyBody; result: Created };
  'POST /api/community/:id/helpful': { body: HelpfulBody; result: Created };
  'POST /api/community/:id/solution': { body: SolutionBody; result: Created };
  'POST /api/community/:id/status': { body: TopicStatusBody; result: Created };
  'POST /api/help-requests': { body: HelpRequestBody; result: Created };
  'POST /api/help-requests/:id/move': { body: HelpMoveBody; result: Created };
  'POST /api/help-availability': { body: AvailabilityBody; result: Done };
}

export type WriteRoute = keyof WriteRoutes;
export type WriteBody<Route extends WriteRoute> = WriteRoutes[Route]['body'];
export type WriteResult<Route extends WriteRoute> = WriteRoutes[Route]['result'];
