// GET /api/community (the list, with counts for its filters) and GET /api/community/:id (a topic with its replies).
export type CommunityCategory = 'question' | 'knowledge' | 'idea';

export interface CommunityTopic {
  id: string; author_id: string; author_name: string; category: CommunityCategory; title: string; body: string | null;
  status: 'open' | 'closed'; created_at: string; last_activity_at: string;
  solution_reply_id: string | null; pinned_at: string | null; hidden_at: string | null; hidden_reason: string | null;
  reply_count: number; helpful_count: number; helpful_by_me?: number | boolean;
}

export interface CommunityReply { id: string; author_id: string; author_name: string; body: string; created_at: string }

export interface CommunityList {
  topics: CommunityTopic[]; has_more: boolean; page: number;
  answer_counts: { all: number; none: number; replied: number; solved: number };
}

export interface CommunityThread {
  topic: CommunityTopic; solution: CommunityReply | null; replies: CommunityReply[]; has_more: boolean; page: number;
}
