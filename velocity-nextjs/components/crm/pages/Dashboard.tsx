"use client";
import { useState, useEffect } from 'react';
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from '@tanstack/react-query';
import StatCard from '@/components/crm/StatCard';
import { Ic as CanonicalIc } from '@/components/crm/Ic';
import Toast from '@/components/crm/Toast';
import ScheduleSection, { type ContactRow, type ActivityMap, type ActivityRow } from '@/components/crm/dashboard/ScheduleSection';
import InboxSection, { type InboxItem } from '@/components/crm/dashboard/InboxSection';
import ActiveClientsSection from '@/components/crm/dashboard/ActiveClientsSection';
import WebsiteLeadsSection, { type Lead } from '@/components/crm/dashboard/WebsiteLeadsSection';
import ActivityModal, { type ActivityRecord } from '@/components/crm/modals/ActivityModal';
import ConfirmModal from '@/components/crm/modals/ConfirmModal';
import ContactForm, { type ContactFormResult } from '@/components/crm/modals/ContactForm';
import EmailComposer, { type EmailActivityRecord } from '@/components/crm/modals/EmailComposer';
import { TYPES } from '@/lib/crm/constants';
import { vApi } from '@/lib/crm/client';
import { SEED_CONTACTS, SEED_ACTIVITIES, SEED_LEADS, SEED_INBOX, isDemoMode, mergeActivityMaps } from '@/lib/crm/seedData';
import { useProviderInbox } from '@/lib/crm/useProviderInbox';
import { pushActivityCreate, type CalActivityish } from '@/lib/crm/calendarSync';

// Dashboard — all four sections live with full interactivity:
//  • Stat strip + Active Clients (with inline edit on Status/Type) +
//    New Leads + Inbox + Schedule
//  • ActivityModal opens for: Log buttons (Schedule), Quick-actions
//    on Leads, Log clicks anywhere that emits onLogActivity
//  • ConfirmModal handles: delete contact (Active Clients) and
//    delete lead (New Leads)
//  • Local state overlays the query data so the user's edits stay
//    visible immediately. Once vApi.updateContact / createActivity /
//    deleteContact / deleteLead ship, the overlays go through them
//    and the query refetch will keep things in sync.

// StatCard left-column icons — uses the SAME canonical Ic glyphs the
// original dashboard does. The previous local Ic shim rendered the
// generic outline feather paths; the original uses the FILLED solid
// variants (TabUser / TabHome) which have a heavier, more polished look
// against the colored strip background. Mail / Calendar / Globe are
// shared between both.
const IcUser     = <CanonicalIc name="TabUser"  size={14} />;
const IcMail     = <CanonicalIc name="Mail"     size={14} />;
const IcCalendar = <CanonicalIc name="Calendar" size={14} />;
// Globe defaults to the muted var(--icon-indigo) (icS) used for field icons elsewhere;
// inside the StatCard's colored strip it must be white like the other pill
// icons (which use fill/stroke currentColor → the wrapper's #fff). Force white.
const IcGlobe    = <CanonicalIc name="Globe"    size={14} style={{ color: '#fff' }} />;
const IcHome     = <CanonicalIc name="TabHome"  size={17} />;

function useStats() {
  return useQuery({
    queryKey: ['dashboard', 'stats'],
    queryFn: async () => {
      try {
        const [, leads] = await Promise.all([
          vApi.getContacts({ from: 0, to: 0 }),
          vApi.getLeads({ from: 0, to: 0 }),
        ]);
        return {
          newClients: 0, warm: 0, hot: 0,
          inbox: (leads as { total?: number }).total ?? 0,
          scheduledToday: 0,
          agentWebsite: 0,
          propertyWebsites: 0,
        };
      } catch {
        return { newClients: 0, warm: 0, hot: 0, inbox: 0, scheduledToday: 0, agentWebsite: 0, propertyWebsites: 0 };
      }
    },
  });
}

function useDashboardData() {
  const demo = isDemoMode();
  return useQuery({
    queryKey: ['dashboard', 'data', demo],
    queryFn: async (): Promise<{
      contacts: ContactRow[]; activities: ActivityMap; inbox: InboxItem[]; leads: Lead[];
      source: 'api' | 'seed-empty' | 'seed-error';
    }> => {
      // Fetch the live backend first (empty on failure).
      let real: { contacts: ContactRow[]; activities: ActivityMap; inbox: InboxItem[]; leads: Lead[] };
      let fetchFailed = false;
      try {
        const [contactsRes, activitiesRes, leadsRes] = await Promise.all([
          vApi.getContacts({ from: 0, to: 200 }),
          vApi.getActivities({ limit: 500 }),
          vApi.getLeads({ from: 0, to: 200 }),
        ]);
        const contacts = (contactsRes as unknown as { items?: ContactRow[] }).items ?? [];
        const flat = (activitiesRes as { data?: Array<Record<string, unknown>> }).data ?? [];
        const activities: ActivityMap = {};
        for (const raw of flat) {
          const a = raw as { cid?: string; contactId?: string } & Record<string, unknown>;
          const cid = (a.cid || a.contactId) as string | undefined;
          if (!cid) continue;
          (activities[cid] ||= []).push(a as never);
        }
        const leads = (leadsRes as { items?: Lead[] }).items ?? [];
        real = { contacts, activities, inbox: [], leads };
      } catch {
        real = { contacts: [], activities: {}, inbox: [], leads: [] };
        fetchFailed = true;
      }
      // Demo mode (?demo=1, sticky): MERGE the seed demo dataset on top of
      // the live data so the dashboard shows demo AND real together.
      if (demo) {
        return {
          contacts: [...SEED_CONTACTS, ...real.contacts],
          activities: mergeActivityMaps(SEED_ACTIVITIES, real.activities),
          inbox: [...SEED_INBOX, ...real.inbox],
          leads: [...SEED_LEADS, ...real.leads],
          source: 'api',
        };
      }
      // Not in demo and backend empty → seed fallback so the preview isn't blank.
      // fetchFailed distinguishes "API unreachable" (loud warning) from a
      // genuinely empty account (quiet note) — same as the Contacts page.
      if (real.contacts.length === 0) {
        return { contacts: SEED_CONTACTS, activities: SEED_ACTIVITIES, inbox: SEED_INBOX, leads: SEED_LEADS, source: fetchFailed ? 'seed-error' : 'seed-empty' };
      }
      return { ...real, source: 'api' };
    },
  });
}

// Action-key mapping shared between Schedule's Log button and the
// Leads section's quick-action launcher. Email is excluded — that
// goes through EmailComposer (deferred).
type ActionKey = 'call' | 'tour' | 'meeting' | 'sms' | 'task';
const ACTIVITY_TYPE_TO_KEY: Record<string, ActionKey | undefined> = {
  Call: 'call', Tour: 'tour', Meeting: 'meeting', Text: 'sms', Task: 'task',
};

export default function Dashboard() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: dash } = useDashboardData();
  // After any successful mutation, invalidate the data query so the
  // section components re-render with fresh backend truth — and the
  // local overlay maps can be cleared so they don't shadow real values.
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['dashboard', 'data'] });
  const dataSource = dash?.source;
  // Compute the stat strip from the data we already have. Avoids the
  // separate /stats query (which returns zeros anyway until the
  // backend ships /api/dashboard/stats). When real data flows through
  // useDashboardData, these counts update automatically.
  void useStats; // kept for when /stats endpoint ships
  const statsContacts = dash?.contacts ?? [];
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const scheduledToday = Object.values(dash?.activities ?? {})
    .flat()
    .filter((a) => a.status === 'planned' && a.d && new Date(a.d + 'T00:00:00').getTime() === today.getTime())
    .length;
  const s = {
    newClients:       statsContacts.filter((c) => (c as { status?: string }).status === 'New').length,
    warm:             statsContacts.filter((c) => (c as { status?: string }).status === 'Warm').length,
    hot:              statsContacts.filter((c) => (c as { status?: string }).status === 'Hot').length,
    inbox:            (dash?.inbox ?? []).length,
    scheduledToday,
    agentWebsite:     1,   // single agent site per agent
    propertyWebsites: 3,   // placeholder — real count comes from the listings API
  };

  // Local overlay state — until vApi.updateContact / createActivity /
  // deleteContact ship, all edits live in-memory and reset on reload.
  const [contactsOverlay, setContactsOverlay] = useState<Record<string, Partial<ContactRow>>>({});
  const [deletedContactIds, setDeletedContactIds] = useState<Set<string>>(new Set());
  const [extraActivities, setExtraActivities] = useState<ActivityRecord[]>([]);
  const [inbox, setInbox] = useState<InboxItem[]>([]);
  const [deletedLeadIds, setDeletedLeadIds] = useState<Set<string>>(new Set());
  const [addedContacts, setAddedContacts] = useState<ContactRow[]>([]);
  // Master tag list — derived from the union of every contact's
  // tags so the TagIconBtn dropdown is pre-populated even before
  // a backend /tags endpoint ships. Adding a new tag locally grows
  // this set immediately (optimistic).
  const [extraTags, setExtraTags] = useState<string[]>([]);

  // Re-seed inbox when the query result arrives.
  useEffect(() => {
    if (dash && dash.inbox.length > 0 && inbox.length === 0) setInbox(dash.inbox);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dash]);

  // Live provider mail (Gmail unread, polled) merged on top — same
  // replace-gmail-rows semantics as the original app.jsx bridge.
  const { liveInbox } = useProviderInbox(dash?.contacts);
  useEffect(() => {
    if (!liveInbox.length) return;
    setInbox((prev) => {
      const next = prev.filter((p) => (p as { source?: string }).source !== 'gmail');
      const existingIds = new Set(next.map((p) => p.id));
      const added = liveInbox.filter((f) => !existingIds.has(f.id)) as unknown as InboxItem[];
      if (!added.length && next.length === prev.length) return prev;
      return [...added, ...next];
    });
  }, [liveInbox]);

  // Apply overlay: contacts get any inline-edit changes from
  // contactsOverlay merged on; activities get extraActivities
  // appended to the per-contact lists; newly-created contacts are
  // prepended via addedContacts.
  const contacts = [
    ...addedContacts,
    ...((dash?.contacts ?? [])
      .filter((c) => !deletedContactIds.has(c.id))
      .map((c) => (contactsOverlay[c.id] ? { ...c, ...contactsOverlay[c.id] } : c))),
  ];
  const activities: ActivityMap = { ...(dash?.activities ?? {}) };
  for (const rec of extraActivities) {
    (activities[rec.cid] ||= []).unshift(rec as unknown as ActivityRow);
  }
  // NEW LEADS = website leads that DON'T match an existing contact.
  //
  // Design intent (per Mike): this section is a pre-CRM triage queue.
  // Website form submissions land here first so the agent can either
  // (a) Delete + Mark as Spam — keeps garbage out of the DB, or
  // (b) Add as Contact — promotes lead to a real contact and removes
  //                      it from this list automatically.
  // The match-against-contacts filter below is what prevents already-
  // imported leads from re-surfacing here (e.g. a lead submitted weeks
  // ago, then imported as Diego Alvarez in Active Clients — the lead
  // row hides from NEW LEADS once the contact exists).
  //
  // Match signals (any one suffices):
  //   • email (case-insensitive, trimmed)
  //   • phone1 or phone2 (digits-only comparison so formatting noise
  //     like "(555) 123-4567" vs "5551234567" doesn't break dedup)
  //   • people[].email / people[].phone — multi-person contacts can
  //     have a sub-person matching the lead even when the top-level
  //     contact doesn't
  const normPhone = (p: string | undefined) => (p || '').replace(/[^0-9]/g, '');
  const contactIdSets = (() => {
    const emails = new Set<string>();
    const phones = new Set<string>();
    for (const c of contacts) {
      const cEmail = ((c as { email?: string }).email || '').trim().toLowerCase();
      if (cEmail) emails.add(cEmail);
      const p1 = normPhone((c as { phone1?: string }).phone1);
      const p2 = normPhone((c as { phone2?: string }).phone2);
      if (p1) phones.add(p1);
      if (p2) phones.add(p2);
      // Sub-people
      const people = (c as { people?: Array<Record<string, unknown>> }).people || [];
      for (const sub of people) {
        const se = ((sub.email as string) || '').trim().toLowerCase();
        if (se) emails.add(se);
        const sp1 = normPhone(sub.phone1 as string);
        const sp2 = normPhone(sub.phone2 as string);
        if (sp1) phones.add(sp1);
        if (sp2) phones.add(sp2);
      }
    }
    return { emails, phones };
  })();
  const leads = (dash?.leads ?? []).filter((l) => {
    if (deletedLeadIds.has(l.id)) return false;
    const le = (l.email || '').trim().toLowerCase();
    if (le && contactIdSets.emails.has(le)) return false;
    const lp = normPhone(l.phone);
    if (lp && contactIdSets.phones.has(lp)) return false;
    return true;
  });

  // Modal state
  const [actModal, setActModal] = useState<{ contact: ContactRow; action: ActionKey } | null>(null);
  const [delContact, setDelContact] = useState<ContactRow | null>(null);
  const [delLead, setDelLead] = useState<Lead | null>(null);
  const [emailModal, setEmailModal] = useState<{ contact: ContactRow } | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  // Contact form modal — used for both Edit Contact (Active Clients
  // row) and Create Contact from Lead (New Leads). For "create from
  // lead" we pass prefill values + the originating lead so we can
  // remove that lead from the queue once the contact is created.
  const [formModal, setFormModal] = useState<
    | { mode: 'edit'; contact: ContactRow }
    | { mode: 'create'; prefillName?: string; prefillEmail?: string; prefillPhone?: string; prefillSource?: string; fromLead?: Lead }
    | null>(null);

  // Handlers
  const openLogModal = (c: ContactRow, a: ActivityRow) => {
    const key = ACTIVITY_TYPE_TO_KEY[a.t];
    if (!key) return;
    setActModal({ contact: c, action: key });
  };
  // ── Persisted handlers ──────────────────────────────────────
  // Every handler does optimistic local update FIRST (so the UI
  // responds instantly), THEN calls the API. If the API fails, we
  // surface the error in a toast and trigger a refresh so the
  // overlay state matches backend truth again.
  const handleActivitySaved = async (rec: ActivityRecord) => {
    setExtraActivities((p) => [rec, ...p]);
    setToastMsg(`${rec.t} ${rec.sub.toLowerCase()} — logged`);
    try {
      const created = await vApi.createActivity(rec);
      // Clear the local overlay row for this activity once persisted
      // so the next refresh's truth doesn't double up with our copy.
      setExtraActivities((p) => p.filter((a) => a.id !== rec.id));
      // Best-effort calendar push (planned Call/Tour/Meeting/Task).
      void pushActivityCreate(
        { ...rec, id: (created as { id?: string })?.id ?? rec.id } as CalActivityish,
        contacts.find((cc) => cc.id === rec.cid) ?? null,
      ).then((note) => { if (note) setToastMsg(note); });
      refresh();
    } catch (e) {
      setToastMsg('Save failed — kept locally. ' + (e instanceof Error ? e.message : ''));
    }
  };
  const confirmDeleteContact = async () => {
    if (!delContact) return;
    const id = delContact.id;
    setDeletedContactIds((p) => new Set(p).add(id));
    setToastMsg('Contact deleted');
    setDelContact(null);
    try { await vApi.deleteContact(id); refresh(); } catch (e) {
      setToastMsg('Delete failed — restoring. ' + (e instanceof Error ? e.message : ''));
      setDeletedContactIds((p) => { const n = new Set(p); n.delete(id); return n; });
    }
  };
  const confirmDeleteLead = async () => {
    if (!delLead) return;
    const id = delLead.id;
    setDeletedLeadIds((p) => new Set(p).add(id));
    setToastMsg('Lead deleted');
    setDelLead(null);
    try { await vApi.deleteLead(id); refresh(); } catch (e) {
      setToastMsg('Delete failed — restoring. ' + (e instanceof Error ? e.message : ''));
      setDeletedLeadIds((p) => { const n = new Set(p); n.delete(id); return n; });
    }
  };
  const changeStatus = async (id: string, next: string) => {
    setContactsOverlay((p) => ({ ...p, [id]: { ...(p[id] || {}), status: next } as Partial<ContactRow> }));
    try { await vApi.updateContact(id, { status: next }); refresh(); } catch (e) {
      setToastMsg('Status save failed: ' + (e instanceof Error ? e.message : ''));
    }
  };
  const updateTypes = async (id: string, t: string[]) => {
    setContactsOverlay((p) => ({ ...p, [id]: { ...(p[id] || {}), types: t } as Partial<ContactRow> }));
    try { await vApi.updateContact(id, { types: t }); refresh(); } catch (e) {
      setToastMsg('Types save failed: ' + (e instanceof Error ? e.message : ''));
    }
  };
  const updateTagsForContact = async (id: string, tags: string[]) => {
    setContactsOverlay((p) => ({ ...p, [id]: { ...(p[id] || {}), tags } as Partial<ContactRow> }));
    try { await vApi.updateContact(id, { tags }); refresh(); } catch (e) {
      setToastMsg('Tags save failed: ' + (e instanceof Error ? e.message : ''));
    }
  };
  const addTag = (t: string) => { setExtraTags((p) => (p.includes(t) ? p : [...p, t])); };
  // Compose the master tag list: union of every contact's tags +
  // any freshly-added tag the user typed into the popover.
  const allTags = Array.from(new Set([
    ...extraTags,
    ...contacts.flatMap((c) => ((c as { tags?: string[] }).tags) || []),
  ])).sort();
  // Apply a ContactForm save to local state. Persistence to the
  // backend (vApi.updateContact / vApi.createContact) lands later;
  // for now Edit updates the overlay map and Create prepends a new
  // synthetic ContactRow into a separate "added" list so the row
  // appears in the section immediately.
  const handleFormSave = async (r: ContactFormResult) => {
    if (r.action === 'update') {
      // Optimistic local update.
      setContactsOverlay((p) => ({
        ...p, [r.contactId]: { ...(p[r.contactId] || {}), ...r.person, status: r.status, types: r.types, source: r.source } as Partial<ContactRow>,
      }));
      setToastMsg('Contact saved');
      setFormModal(null);
      try {
        await vApi.updateContact(r.contactId, {
          ...r.person, status: r.status, types: r.types, source: r.source, displayAs: r.displayAs,
        });
        refresh();
      } catch (e) { setToastMsg('Save failed: ' + (e instanceof Error ? e.message : '')); }
    } else if (r.action === 'create') {
      const newId = (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : ('c_' + Math.random().toString(36).slice(2));
      const nc = {
        id: newId, displayAs: r.displayAs, ...r.person,
        status: r.status, types: r.types, source: r.source,
        lastContact: new Date().toISOString().slice(0, 10),
      } as ContactRow;
      setAddedContacts((p) => [nc, ...p]);
      const leadToConvert = formModal && formModal.mode === 'create' ? formModal.fromLead : undefined;
      if (leadToConvert) setDeletedLeadIds((p) => new Set(p).add(leadToConvert.id));
      setToastMsg('Contact created');
      setFormModal(null);
      try {
        // Send the client-minted UUID so server keeps the same id our
        // optimistic row used — no flicker when the refresh lands.
        await vApi.createContact({
          id: newId, ...r.person,
          status: r.status, types: r.types, source: r.source, displayAs: r.displayAs,
        });
        if (leadToConvert) { try { await vApi.deleteLead(leadToConvert.id); } catch { /* lead-delete is best-effort */ } }
        // Optimistic added-contacts row can now be dropped; the
        // refresh will bring it back through the real list.
        setAddedContacts((p) => p.filter((x) => x.id !== newId));
        refresh();
      } catch (e) { setToastMsg('Create failed: ' + (e instanceof Error ? e.message : '')); }
    }
  };

  return (
    <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* Dataset banner — same signal as the Contacts page. 'seed-error' = API
          unreachable (loud red, NOT real data); 'seed-empty' = empty account
          (quiet note). No banner = real backend data. */}
      {dataSource === 'seed-error' && (
        <div style={{ background: '#fdecea', border: '1px solid #f5b9b2', color: '#9b2c1f', borderRadius: 8, padding: '10px 16px', display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, fontWeight: 600 }}>
          <span style={{ fontSize: 15 }}>⚠</span>
          <span style={{ flex: 1 }}>Showing <b>sample data</b> — can't reach the API. This dashboard reflects demo contacts, <b>not your real data</b>. Check the SSH tunnel is up, then reload.</span>
          <button onClick={() => refresh()} style={{ border: '1px solid #d98a80', background: '#fff', color: '#9b2c1f', borderRadius: 6, padding: '4px 12px', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>Reload</button>
        </div>
      )}
      {dataSource === 'seed-empty' && (
        <div style={{ background: '#eef4fb', border: '1px solid #c9ddf2', color: '#2d5a87', borderRadius: 8, padding: '9px 16px', fontSize: 12.5, fontWeight: 500 }}>
          Showing <b>sample data</b> — your account has no contacts yet. Add a contact or sync from Google to get started.
        </div>
      )}
      {/* Stat strip — verbatim port of the row in dashboard-page.jsx.
          Every card has an onClick so StatCard's `clickable` branch
          kicks in (cursor:pointer, hover lift, raised box-shadow).
          The original wires filterActive("New"|"Warm"|"Hot") to the
          first three cards + scrollTo(inboxRef/scheduleRef) to the
          next two; website pills are click-target placeholders. We
          mirror that intent — Active Clients section filter wiring
          + smooth-scroll to inbox/schedule. */}
      <div style={{ display: 'flex', gap: 32 }}>
        <StatCard icon={IcUser}     color="var(--success)" value={s.newClients}       label="New Clients"
          onClick={() => { document.querySelector('[data-section="active-clients"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }} />
        <StatCard icon={IcUser}     color="var(--warning)" value={s.warm}             label="Warm Clients"
          onClick={() => { document.querySelector('[data-section="active-clients"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }} />
        <StatCard icon={IcUser}     color="var(--danger)" value={s.hot}              label="Hot Clients"
          onClick={() => { document.querySelector('[data-section="active-clients"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }} />
        <StatCard icon={IcMail}     color="#06b6d4" value={s.inbox}            label="Unread Inbox"
          onClick={() => { document.querySelector('[data-section="inbox"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }} />
        <StatCard icon={IcCalendar} color="#3b82f6" value={s.scheduledToday}   label="Schedule"
          onClick={() => { document.querySelector('[data-section="schedule"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }} />
        <StatCard icon={IcGlobe}    color="var(--primary)" value={s.agentWebsite}     label="Agent Website"
          onClick={() => { /* No-op placeholder — matches the original */ }} />
        <StatCard icon={IcHome} iconSize={17} color="#14b8a6" value={s.propertyWebsites} label="Property Website"
          onClick={() => { /* No-op placeholder — matches the original */ }} />
      </div>

      {/* New Leads — pinned to top when non-empty (auto-hides when empty). */}
      <WebsiteLeadsSection
        leads={leads}
        onActionClick={(l) => {
          // Lead becomes a synthetic ContactRow so the activity modal
          // can render against it. Real "convert to contact + log
          // activity" wiring ships when vApi.createContact lands.
          const synthetic: ContactRow = {
            id: l.id, name: l.name || 'Unknown',
            displayAs: 'individual',
          };
          setActModal({ contact: synthetic, action: 'call' });
        }}
        onCreateContact={(l) => setFormModal({
          mode: 'create',
          prefillName: l.name, prefillEmail: l.email, prefillPhone: l.phone,
          prefillSource: l.source, fromLead: l,
        })}
        onDeleteLead={(l) => setDelLead(l)}
        onListingClick={(addr) => { window.open('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(addr), '_blank', 'noopener,noreferrer'); }}
      />

      <div data-section="active-clients" style={{ scrollMarginTop: 16 }}>
        <ActiveClientsSection
          contacts={contacts}
          activities={activities}
          types={[...TYPES]}
          onViewContact={(c) => { router.push('/contacts/' + c.id); }}
          onEditContact={(c) => setFormModal({ mode: 'edit', contact: c })}
          onDeleteContact={(id) => {
            const c = contacts.find((x) => x.id === id);
            if (c) setDelContact(c);
          }}
          onChangeStatus={changeStatus}
          onUpdateContactTypes={updateTypes}
          onQuickAction={(c, action) => {
            if (action === 'email') { setEmailModal({ contact: c }); return; }
            setActModal({ contact: c, action });
          }}
          allTags={allTags}
          onUpdateTags={updateTagsForContact}
          onAddTag={addTag}
        />
      </div>

      <div data-section="inbox" style={{ scrollMarginTop: 16 }}>
        <InboxSection
          inbox={inbox}
          setInbox={setInbox}
          contacts={contacts}
          activities={activities}
          onViewContact={(c) => { router.push('/contacts/' + c.id); }}
          onLogActivity={handleActivitySaved}
        />
      </div>

      <div data-section="schedule" style={{ scrollMarginTop: 16 }}>
        <ScheduleSection
          contacts={contacts}
          activities={activities}
          onViewContact={(c) => { router.push('/contacts/' + c.id); }}
          onLogClick={openLogModal}
        />
      </div>

      {/* Modals */}
      {formModal && (
        <ContactForm
          contact={formModal.mode === 'edit' ? formModal.contact : null}
          prefillName={formModal.mode === 'create' ? formModal.prefillName : undefined}
          prefillEmail={formModal.mode === 'create' ? formModal.prefillEmail : undefined}
          prefillPhone={formModal.mode === 'create' ? formModal.prefillPhone : undefined}
          prefillSource={formModal.mode === 'create' ? formModal.prefillSource : undefined}
          onClose={() => setFormModal(null)}
          onSave={handleFormSave}
        />
      )}
      {emailModal && (
        <EmailComposer
          contact={emailModal.contact as { id: string; name: string; email?: string }}
          onClose={() => setEmailModal(null)}
          onLog={async (rec: EmailActivityRecord) => {
            // Optimistic UI: push into extraActivities so the rows
            // appear immediately. Then persist + refresh.
            setExtraActivities((p) => [rec as unknown as ActivityRecord, ...p]);
            setToastMsg('Email sent — logged');
            try {
              await vApi.createActivity(rec as ActivityRecord);
              setExtraActivities((p) => p.filter((a) => a.id !== rec.id));
              refresh();
            } catch (e) { setToastMsg('Email save failed: ' + (e instanceof Error ? e.message : '')); }
          }}
        />
      )}
      {actModal && (
        <ActivityModal
          contact={actModal.contact as { id: string; name: string }}
          action={actModal.action}
          onClose={() => setActModal(null)}
          onLog={handleActivitySaved}
        />
      )}
      <ConfirmModal
        open={!!delContact}
        title="Delete Contact"
        iconName="Users"
        itemName={delContact?.displayAs === 'company' && delContact?.company ? delContact.company : delContact?.name}
        message="This will remove the contact and all their activity history."
        destructive
        onClose={() => setDelContact(null)}
        onConfirm={confirmDeleteContact}
      />
      <ConfirmModal
        open={!!delLead}
        title="Delete Lead"
        iconName="Funnel"
        itemName={delLead?.name || delLead?.email}
        message="Permanently delete this lead?"
        destructive
        onClose={() => setDelLead(null)}
        onConfirm={confirmDeleteLead}
      />

      {/* Toast self-positions bottom-right via the `.toast` class. */}
      {toastMsg && <Toast msg={toastMsg} onDone={() => setToastMsg(null)} />}
    </div>
  );
}
