// GET /api/knowledge (a page of posts with the filters' choices) and GET /api/knowledge/:id (a post with its comments).
export type KnowledgeType = 'insight' | 'research' | 'poc' | 'aar';
export type KnowledgeStatus = 'draft' | 'published' | 'archived';

export interface KnowledgePostSummary {
  id: string; title: string; type: KnowledgeType; summary: string | null; tags: string[]; source: 'ctc' | 'ndp' | null;
  status: KnowledgeStatus; author_id: string; author_name: string;
  created_at: string; published_at: string | null; updated_at: string;
  /** Sent in lists when set: where the lesson came from and who to ask. */
  context?: string | null; contact_id?: string | null; contact_name?: string | null;
}

export interface KnowledgeComment { id: string; author_id: string; author_name: string; body: string; created_at: string; updated_at: string }

export interface KnowledgePost extends KnowledgePostSummary {
  body: string | null; context: string | null; links: string[]; contact_id: string | null; contact_name: string | null;
  business_idea: string | null; archive_reason?: string | null;
  like_count: number; liked: boolean; bookmarked: boolean; applied_count: number; applied: boolean; comments: KnowledgeComment[];
}

export interface KnowledgeList {
  posts: KnowledgePostSummary[]; tags: string[]; total: number; page: number; per_page: number;
  recommended: Array<{ id: string; name: string; reason: string }>;
}
