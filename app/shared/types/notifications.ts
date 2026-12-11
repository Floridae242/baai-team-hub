// GET /api/notifications, and the writes POST /api/notifications/{read,clear,settings}.
export type NoticeType = 'mention' | 'reply' | 'assigned' | 'due' | 'topic' | 'help' | 'applied' | 'flag' | 'award';

export interface NoticeItem {
  id: string; type: NoticeType; topic_kind: 'site' | 'ndp' | 'skill' | 'help' | 'knowledge' | 'achievement'; topic_id: string; anchor: string | null;
  events: number; created_at: string; read_at: string | null; actor_name: string; title: string;
  /** For a help request: whether I am the one asked (otherwise I asked). */
  received: boolean;
}

export interface NoticesData { items: NoticeItem[]; muted: NoticeType[] }
