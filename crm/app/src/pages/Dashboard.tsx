import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import StatCard from '../components/StatCard';
import ScheduleSection, { type ContactRow, type ActivityMap } from '../components/dashboard/ScheduleSection';
import InboxSection, { type InboxItem } from '../components/dashboard/InboxSection';
import ActiveClientsSection from '../components/dashboard/ActiveClientsSection';
import WebsiteLeadsSection, { type Lead } from '../components/dashboard/WebsiteLeadsSection';
import { TYPES } from '../lib/constants';
import { vApi } from '../api/client';

// Dashboard — initial port. All four sections are now wired:
//  • Stat strip (StatCard row) — committed eda4825
//  • Schedule (verbatim) — committed 22f2444
//  • Inbox (shape-correct; chat/lead-rollup/EmailReader deferred)
//  • Active Clients (shape-correct; inline editors deferred)
//
// What's verified by these ports:
//  • Shell + top-nav + page-toolbar render pixel-identical
//  • Stat cards match the original (hover gradient, lift, colors)
//  • Tables share denser-than-list-view rhythm via dashboard/primitives
//  • FLIP reorder animation works (350ms cubic-bezier slide)
//  • TanStack Query data fetching wired (via the same vApi seam)
//  • Auth token flows through to the Bearer header on the request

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

// Default dashboard stats. Live data plugs in once Jeya's /api endpoints
// for these counts ship; for now we read from useStats() which calls
// vApi.* under the hood (TanStack Query manages the cache/loading).
function useStats() {
  return useQuery({
    queryKey: ['dashboard', 'stats'],
    queryFn: async () => {
      try {
        const [/*contacts*/, leads] = await Promise.all([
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

// Pull contacts + activities for the live sections. Returns empty arrays
// if the backend isn't reachable (dev mode) so the section components
// render their empty states cleanly. The real shape lands once Jeya's
// /api/contacts and /api/activities endpoints are finalized.
function useDashboardData() {
  return useQuery({
    queryKey: ['dashboard', 'data'],
    queryFn: async (): Promise<{
      contacts: ContactRow[]; activities: ActivityMap; inbox: InboxItem[]; leads: Lead[];
    }> => {
      try {
        const [contactsRes, activitiesRes, leadsRes] = await Promise.all([
          vApi.getContacts({ from: 0, to: 200 }),
          vApi.getActivities({ limit: 500 }),
          vApi.getLeads({ from: 0, to: 200 }),
        ]);
        const contacts = (contactsRes as { items?: ContactRow[] }).items ?? [];
        // Group activities by contactId. Backend returns a flat list;
        // ScheduleSection / ActiveClientsSection expect { [cid]: activity[] }.
        const flat = (activitiesRes as { data?: Array<Record<string, unknown>> }).data ?? [];
        const activities: ActivityMap = {};
        for (const raw of flat) {
          const a = raw as { cid?: string; contactId?: string } & Record<string, unknown>;
          const cid = (a.cid || a.contactId) as string | undefined;
          if (!cid) continue;
          (activities[cid] ||= []).push(a as never);
        }
        // TODO: real /api/inbox endpoint once backend ships it. Empty
        // array keeps the inbox section in its clean empty state.
        const inbox: InboxItem[] = [];
        const leads = (leadsRes as { items?: Lead[] }).items ?? [];
        return { contacts, activities, inbox, leads };
      } catch {
        return { contacts: [], activities: {}, inbox: [], leads: [] };
      }
    },
  });
}

export default function Dashboard() {
  const { data: stats } = useStats();
  const s = stats ?? { newClients: 0, warm: 0, hot: 0, inbox: 0, scheduledToday: 0, agentWebsite: 0, propertyWebsites: 0 };
  const { data: dash } = useDashboardData();
  const contacts = dash?.contacts ?? [];
  const activities = dash?.activities ?? {};
  const leads = dash?.leads ?? [];
  // Inbox is component-owned (dismiss removes items from local state).
  // Seeded from the API query; the section's setInbox updates this slice.
  const [inbox, setInbox] = useState<InboxItem[]>([]);
  // Re-seed inbox when the query result arrives.
  if (dash && inbox.length === 0 && dash.inbox.length > 0) setInbox(dash.inbox);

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
        onActionClick={(l, act) => { /* TODO: ActivityModalShared */ void l; void act; }}
        onCreateContact={(l) => { /* TODO: ContactForm prefilled from lead */ void l; }}
        onDeleteLead={(l) => { /* TODO: DeleteLeadModal */ void l; }}
        onListingClick={(addr) => { window.open('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(addr), '_blank', 'noopener,noreferrer'); }}
      />
      <ActiveClientsSection
        contacts={contacts}
        activities={activities}
        types={[...TYPES]}
        onViewContact={(c) => { /* TODO: ContactDetail nav */ void c; }}
        onEditContact={(c) => { /* TODO: ContactForm modal */ void c; }}
        onDeleteContact={(id) => { /* TODO: DeleteContactModal */ void id; }}
        onChangeStatus={(id, next) => { /* TODO: persist via vApi.updateContact */ void id; void next; }}
        onUpdateContactTypes={(id, t) => { /* TODO: persist via vApi.updateContact */ void id; void t; }}
      />
      <InboxSection
        inbox={inbox}
        setInbox={setInbox}
        contacts={contacts}
        onViewContact={(c) => { /* TODO: ContactDetail nav */ void c; }}
        onLogActivity={(a) => { /* TODO: ActivityModalShared */ void a; }}
      />
      <ScheduleSection
        contacts={contacts}
        activities={activities}
        onViewContact={(c) => { /* TODO: ContactDetail nav */ void c; }}
        onLogClick={(c, a) => { /* TODO: ActivityModalShared */ void c; void a; }}
      />
    </div>
  );
}
