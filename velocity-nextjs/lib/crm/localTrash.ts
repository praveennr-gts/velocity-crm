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

// ── Provider-delete tags — REAL (non-preview) bridge ───────────────────────
// When a contact is deleted in the provider, the incremental sync soft-deletes
// it into the bin (a REAL backend delete). But the backend soft-delete endpoint
// doesn't yet record WHY a contact was deleted, so a provider-delete looks
// identical to a CRM delete and the bin row wouldn't show the provider glyph.
// Until the backend adds a `deleted_source` column to trash rows, we record the
// ids of provider-deleted contacts here and tag the matching backend trash rows
// on render. Retention-pruned to 30 days (matches the bin). This is separate
// from the preview cache above — it tags REAL rows, so it stays even after the
// preview path is deleted. REMOVE once trash rows carry deletedSource.
const PROV_KEY = 'velocity:providerDeletedIds';
type ProvTag = { id: string; at: string };

function readProvTags(): ProvTag[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const cutoff = Date.now() - RETENTION_MS;
    return (JSON.parse(localStorage.getItem(PROV_KEY) || '[]') as ProvTag[]).filter((t) => t && t.id && new Date(t.at).getTime() > cutoff);
  } catch { return []; }
}

export function getProviderDeletedIds(): Set<string> {
  return new Set(readProvTags().map((t) => t.id));
}

export function markProviderDeleted(ids: string[], at: string): void {
  if (typeof localStorage === 'undefined' || !ids.length) return;
  const drop = new Set(ids);
  const tags = readProvTags().filter((t) => !drop.has(t.id));
  for (const id of ids) if (id) tags.unshift({ id, at });
  try { localStorage.setItem(PROV_KEY, JSON.stringify(tags.slice(0, 500))); } catch { /* ignore quota */ }
}

export function clearProviderDeleted(ids: string[]): void {
  if (typeof localStorage === 'undefined' || !ids.length) return;
  const drop = new Set(ids);
  try { localStorage.setItem(PROV_KEY, JSON.stringify(readProvTags().filter((t) => !drop.has(t.id)))); } catch { /* ignore */ }
}
