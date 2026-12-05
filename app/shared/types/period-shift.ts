// POST /api/period-shift: move the deadlines of rounds that have no report yet.
export type ShiftScope = 'one' | 'following' | 'all';

// What the dialog, still JavaScript, sends. The server does not trust this type: it checks each field itself.
export interface ShiftRequest {
  period_id: string;
  scope: ShiftScope;
  /** Whole days from -60 to 60, not 0. */
  days: number;
  /** Ids of the rounds shown in the preview; a different set now is a 409. */
  expected: string[];
}

export interface ShiftResponse { changed: number }

/** Every refusal of the API. A failure the server could not explain also names a log reference. */
export interface ApiError { error: string; reference?: string }
