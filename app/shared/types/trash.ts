// GET /api/trash?scope=mine|team: what was deleted and may be restored, with the choices the filters offer.
export interface TrashItem {
  type: string; id: string; title: string; type_label: string; creator_name: string | null;
  deleted_by_name: string | null; deleted_at: string; reason: string | null;
  can_restore: boolean; blocked: string | null;
}

export interface TrashData {
  scope: 'mine' | 'team'; total: number; days: number; items: TrashItem[];
  types: Array<{ value: string; label: string }>; people: Array<{ id: string; display_name: string }>;
}
