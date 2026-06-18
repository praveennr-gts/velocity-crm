"use client";
// Local Recycle-Bin PREVIEW cache — TEMPORARY.
//
// The bin's real data source is GET /contacts/trash, which the backend hasn't
// built yet (docs/RECYCLE_BIN.md / docs/BACKEND_PUNCHLIST.md #1). To let us
// validate the bin's UI/UX before that lands, we record CRM-side deletes locally
// so they appear in the bin; the bin shows a "preview" banner and its Restore /
// Delete-forever actions are simulated (they just update this local list).
//
// DELETE THIS MODULE once GET /contacts/trash is live — the bin uses real server
// data and the preview path falls away.
export type LocalTrashItem = {
  id: string; name?: string; email?: string; company?: string; displayAs?: string;
  phone1?: string; status?: string; types?: string[]; source?: string;
  // 'provider' once we unify Google-deletes into the bin (shows the Google icon on
  // Restore). Preview only ever records CRM-side deletes, so 'crm'.
  deletedSource?: 'crm' | 'provider';
  deletedAt: string;
};

const KEY = 'velocity:trashPreview';

export function getLocalTrash(): LocalTrashItem[] {
  if (typeof localStorage === 'undefined') return [];
  try { return JSON.parse(localStorage.getItem(KEY) || '[]') as LocalTrashItem[]; } catch { return []; }
}

function write(items: LocalTrashItem[]) {
  try { localStorage.setItem(KEY, JSON.stringify(items.slice(0, 200))); } catch { /* ignore quota */ }
}

type Contactish = {
  id: string; name?: string; email?: string; company?: string; displayAs?: string;
  phone1?: string; status?: string; types?: string[]; source?: string;
} & Record<string, unknown>;

export function recordLocalTrash(c: Contactish | null | undefined, deletedAt: string) {
  if (!c?.id) return;
  const items = getLocalTrash().filter((x) => x.id !== c.id);
  items.unshift({
    id: c.id, name: c.name, email: c.email, company: c.company, displayAs: c.displayAs,
    phone1: c.phone1, status: c.status, types: c.types, source: c.source,
    deletedSource: 'crm', deletedAt,
  });
  write(items);
}

export function removeLocalTrash(ids: string[]) {
  const drop = new Set(ids);
  write(getLocalTrash().filter((x) => !drop.has(x.id)));
}
