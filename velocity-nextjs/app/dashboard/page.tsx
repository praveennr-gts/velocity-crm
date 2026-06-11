import type { Metadata } from "next";
import CrmDashboard from "@/components/crm/pages/Dashboard";

export const metadata: Metadata = { title: "Dashboard" };

// The CRM Dashboard (Velocity CRM) is a client-side component using
// TanStack Query + vApi. The legacy broker dashboard is still accessible
// at /brokerwebsite and /agentmanager etc. — only the / route changed.
export default function DashboardPage() {
	return <CrmDashboard />;
}
