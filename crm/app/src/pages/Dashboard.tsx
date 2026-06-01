import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import StatCard from '../components/StatCard';
import Toast from '../components/Toast';
import ScheduleSection, { type ContactRow, type ActivityMap, type ActivityRow } from '../components/dashboard/ScheduleSection';
import InboxSection, { type InboxItem } from '../components/dashboard/InboxSection';
import ActiveClientsSection from '../components/dashboard/ActiveClientsSection';
import WebsiteLeadsSection, { type Lead } from '../components/dashboard/WebsiteLeadsSection';
import ActivityModal, { type ActivityRecord } from '../components/modals/ActivityModal';
import ConfirmModal from '../components/modals/ConfirmModal';
import ContactForm, { type ContactFormResult } from '../components/modals/ContactForm';
import EmailComposer, { type EmailActivityRecord } from '../components/modals/EmailComposer';
import { TYPES } from '../lib/constants';
import { vApi } from '../api/client';
import { SEED_CONTACTS, SEED_ACTIVITIES, SEED_LEADS, SEED_INBOX, isDemoMode, mergeActivityMaps } from '../lib/seedData';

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

// Inline icon shims for the StatCard left column — feather paths from
// crm/js/icons.jsx so the icons themselves are identical.
const Ic = ({ d, size = 14 }: { d: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" style={{ display: 'block' }}>
    <path d={d} />
  </svg>
);
const IcUser     = <Ic d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M9 11a4 4 0 100-8 4 4 0 000 8" />;
const IcMail     = <Ic d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2zm0 0l8 7 8-7" />;
const IcCalendar = <Ic d="M3 4h18v18H3zM3 10h18M16 2v4M8 2v4" />;
const IcGlobe    = <Ic d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10zM2 12h20M12 2a15.3 15.3 0 014 10 15.3 15.3 0 01-4 10 15.3 15.3 0 01-4-10 15.3 15.3 0 014-10z" />;
const IcHome     = <Ic d="M3 9.5L12 2l9 7.5V21a1 1 0 01-1 1h-5v-7h-6v7H4a1 1 0 01-1-1z" size={17} />;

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
    }> => {
      // Fetch the live backend first (empty on failure).
      let real: { contacts: ContactRow[]; activities: ActivityMap; inbox: InboxItem[]; leads: Lead[] };
      try {
        const [contactsRes, activitiesRes, leadsRes] = await Promise.all([
          vApi.getContacts({ from: 0, to: 200 }),
          vApi.getActivities({ limit: 500 }),
          vApi.getLeads({ from: 0, to: 200 }),
        ]);
        const contacts = (contactsRes as { items?: ContactRow[] }).items ?? [];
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
      }
      // Demo mode (?demo=1, sticky): MERGE the seed demo dataset on top of
      // the live data so the dashboard shows demo AND real together.
      if (demo) {
        return {
          contacts: [...SEED_CONTACTS, ...real.contacts],
          activities: mergeActivityMaps(SEED_ACTIVITIES, real.activities),
          inbox: [...SEED_INBOX, ...real.inbox],
          leads: [...SEED_LEADS, ...real.leads],
        };
      }
      // Not in demo and backend empty → seed fallback so the preview isn't blank.
      if (real.contacts.length === 0) {
        return { contacts: SEED_CONTACTS, activities: SEED_ACTIVITIES, inbox: SEED_INBOX, leads: SEED_LEADS };
      }
      return real;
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
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: dash } = useDashboardData();
  // After any successful mutation, invalidate the data query so the
  // section components re-render with fresh backend truth — and the
  // local overlay maps can be cleared so they don't shadow real values.
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['dashboard', 'data'] });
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
  const leads = (dash?.leads ?? []).filter((l) => !deletedLeadIds.has(l.id));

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
      await vApi.createActivity(rec);
      // Clear the local overlay row for this activity once persisted
      // so the next refresh's truth doesn't double up with our copy.
      setExtraActivities((p) => p.filter((a) => a.id !== rec.id));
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
    } else {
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
      {/* Stat strip — verbatim port of the row in dashboard-page.jsx */}
      <div style={{ display: 'flex', gap: 32 }}>
        <StatCard icon={IcUser}     color="#22c55e" value={s.newClients}       label="New Clients"     />
        <StatCard icon={IcUser}     color="#f59e0b" value={s.warm}             label="Warm Clients"    />
        <StatCard icon={IcUser}     color="#ef4444" value={s.hot}              label="Hot Clients"     />
        <StatCard icon={IcMail}     color="#06b6d4" value={s.inbox}            label="Unread Inbox"    />
        <StatCard icon={IcCalendar} color="#3b82f6" value={s.scheduledToday}   label="Schedule"        />
        <StatCard icon={IcGlobe}    color="#5a52e0" value={s.agentWebsite}     label="Agent Website"   />
        <StatCard icon={IcHome} iconSize={17} color="#14b8a6" value={s.propertyWebsites} label="Property Website" />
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

      <ActiveClientsSection
        contacts={contacts}
        activities={activities}
        types={[...TYPES]}
        onViewContact={(c) => { navigate('/contacts/' + c.id); }}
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

      <InboxSection
        inbox={inbox}
        setInbox={setInbox}
        contacts={contacts}
        activities={activities}
        onViewContact={(c) => { navigate('/contacts/' + c.id); }}
        onLogActivity={handleActivitySaved}
      />

      <ScheduleSection
        contacts={contacts}
        activities={activities}
        onViewContact={(c) => { navigate('/contacts/' + c.id); }}
        onLogClick={openLogModal}
      />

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

      {toastMsg && (
        <div style={{ position: 'fixed', bottom: 24, left: '50%', transform: 'translateX(-50%)', zIndex: 1500 }}>
          <Toast msg={toastMsg} onDone={() => setToastMsg(null)} />
        </div>
      )}
    </div>
  );
}
