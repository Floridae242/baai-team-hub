// GET /api/leaderboard
export type ScoreKind = 'aar' | 'poc' | 'research' | 'insight' | 'solution' | 'applied';
export type Weights = Record<ScoreKind, number>;
export type Counts = Record<ScoreKind, number>;

export interface LeaderboardRow {
  user_id: string; display_name: string; score: number; counts: Counts; rank: number | null;
  highlight: { page: string; id: string; title: string; kind: ScoreKind } | null;
}
export interface Rules { from: string | null; weights: Weights }

export interface LeaderboardData {
  period: 'week' | 'month'; back: number; max_back: number; start: string; end: string; enabled: boolean;
  rules: Rules; latest: Rules; version: string | null;
  rows: LeaderboardRow[];
  me: { user_id: string; score: number; rank: number | null; counts?: Counts } | null;
}
