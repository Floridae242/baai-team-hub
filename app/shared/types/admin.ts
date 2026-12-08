// What the Admin Center views read: GET /api/admin/overview, /list, /audit and /status.
export type AdminBadge = [string, string];
export interface AdminStatusItem { label: string; state: 'ok' | 'attention' | 'unchecked'; detail: string; checked_at: string | null }
export interface AdminCard { key: string; section: string; filter: string; count: number; label: string }
export interface AdminSearchGroup { label: string; total: number; section?: string; rows: Array<{ href?: string; title: string; sub: string }> }
export interface AdminOverview { cards: AdminCard[]; checked_at: string; status?: { items: AdminStatusItem[] } }
export interface AdminSearch { q: string; groups: AdminSearchGroup[] }
export interface AdminListRow {
  id: string; title: string; sub: string; badges: AdminBadge[]; href?: string; links?: Array<{ href: string; label: string }>; actions: string[]; trash?: string;
}
export interface AdminList {
  total: number; rows: AdminListRow[]; bulk: string[];
  filters: Array<{ key: string; label: string; options: Array<{ value: string; label: string }> }>;
}
export interface AdminAudit {
  items: Array<{ action: string; target: string; module_name: string; as_admin: boolean; actor: string; at: string; reason?: string; before?: string; after?: string; href?: string }>;
  people: Array<{ id: string; display_name: string }>; modules: Array<{ value: string; label: string }>; page: number; has_more: boolean;
}
export interface AdminStatus { items: AdminStatusItem[]; version: string; environment: string; contact?: string }
export interface AdminResult { view: string; changed: number; label: string; rows: Array<{ title: string; href?: string }> }
