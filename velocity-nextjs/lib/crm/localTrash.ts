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
  // 'person' = a deleted sub-person (household/group member); Restore re-attaches
  // it to parentName/parentId. Default 'contact'.
  kind?: 'contact' | 'person';
  parentId?: string;
  parentName?: string;
  deletedAt: string;
};

const KEY = 'velocity:trashPreview';

const RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

export function getLocalTrash(): LocalTrashItem[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const cutoff = Date.now() - RETENTION_MS;
    return (JSON.parse(localStorage.getItem(KEY) || '[]') as LocalTrashItem[])
      .filter((x) => new Date(x.deletedAt).getTime() > cutoff);
  } catch { return []; }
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

// A deleted sub-person — recorded with its parent so Restore can re-attach it.
export function recordLocalTrashPerson(p: { id: string; name?: string; email?: string; phone1?: string } | null | undefined, parent: { id?: string; name?: string }, deletedAt: string) {
  if (!p?.id) return;
  const items = getLocalTrash().filter((x) => x.id !== p.id);
  items.unshift({ id: p.id, name: p.name, email: p.email, phone1: p.phone1, deletedSource: 'crm', kind: 'person', parentId: parent.id, parentName: parent.name, deletedAt });
  write(items);
}

export function removeLocalTrash(ids: string[]) {
  const drop = new Set(ids);
  write(getLocalTrash().filter((x) => !drop.has(x.id)));
}

