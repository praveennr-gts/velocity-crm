import { useQuery } from '@tanstack/react-query';
import StatCard from '../components/StatCard';
import ScheduleSection, { type ContactRow, type ActivityMap } from '../components/dashboard/ScheduleSection';
import { vApi } from '../api/client';

// Dashboard — initial port. The stat-card row + a placeholder for each
// section (Active Clients, Unread Inbox, Schedule) is in place. Each
// section will be ported verbatim from crm/js/dashboard-page.jsx in
// follow-on commits — that file is ~1900 lines and has substantial
// sub-components (ActiveClientsSection, InboxSection, etc.). Porting
// them carefully (preserving every interaction) is the next session's
// work, not a single-evening task.
//
// What's verified by this initial port:
//  • Shell + top-nav + page-toolbar render pixel-identical
//  • Stat cards match the original (hover gradient, lift, colors)
//  • TanStack Query data fetching wired (call still goes through vApi —
//    same seam the original components use)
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
      // Until backend exposes a single /dashboard/stats endpoint, derive
      // from the existing list APIs. Returns 0s if the calls fail (dev mode).
      try {
        const [contacts, leads] = await Promise.all([
          vApi.getContacts({ from: 0, to: 0 }),  // we only need total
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
function useScheduleData() {
  return useQuery({
    queryKey: ['dashboard', 'schedule'],
    queryFn: async (): Promise<{ contacts: ContactRow[]; activities: ActivityMap }> => {
      try {
        const [contactsRes, activitiesRes] = await Promise.all([
          vApi.getContacts({ from: 0, to: 200 }),
          vApi.getActivities({ limit: 500 }),
        ]);
        const contacts = (contactsRes as { items?: ContactRow[] }).items ?? [];
        // Group activities by contactId. Backend returns a flat list;
        // ScheduleSection expects { [cid]: activity[] }.
        const flat = (activitiesRes as { data?: Array<Record<string, unknown>> }).data ?? [];
        const activities: ActivityMap = {};
        for (const raw of flat) {
          const a = raw as { cid?: string; contactId?: string } & Record<string, unknown>;
          const cid = (a.cid || a.contactId) as string | undefined;
          if (!cid) continue;
          (activities[cid] ||= []).push(a as never);
        }
        return { contacts, activities };
      } catch {
        return { contacts: [], activities: {} };
      }
    },
  });
}

export default function Dashboard() {
  const { data: stats } = useStats();
  const s = stats ?? { newClients: 0, warm: 0, hot: 0, inbox: 0, scheduledToday: 0, agentWebsite: 0, propertyWebsites: 0 };
  const { data: sched } = useScheduleData();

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

      {/* Sections — placeholders for the verbatim section ports landing in
          follow-on commits. Each will be a direct copy of the original
          component with imports/exports wired and `vApi`/state-store swaps. */}
      <SectionPlaceholder title="Active Clients" subtitle="Verbatim port of ActiveClientsSection — landing in the next commit." />
      <SectionPlaceholder title="Unread Inbox"   subtitle="Verbatim port of InboxSection (including Alex's PR #5 redesign)." />
      <ScheduleSection
        contacts={sched?.contacts ?? []}
        activities={sched?.activities ?? {}}
        onViewContact={(c) => { /* TODO: wire detail-panel navigation when ContactDetail page lands */ void c; }}
        onLogClick={(c, a) => { /* TODO: open ActivityModalShared when ported */ void c; void a; }}
      />
    </div>
  );
}

function SectionPlaceholder({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="tcard">
      <div style={{ background: '#283345', padding: '8px 16px', minHeight: 44, display: 'flex', alignItems: 'center' }}>
        <span style={{ fontSize: 11.5, fontWeight: 600, color: 'rgba(255,255,255,.85)', textTransform: 'uppercase', letterSpacing: '.5px' }}>{title}</span>
      </div>
      <div style={{ padding: 40, color: '#94a3b8', fontSize: 12.5, textAlign: 'center' }}>{subtitle}</div>
    </div>
  );
}
