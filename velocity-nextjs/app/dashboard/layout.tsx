"use client";
import PageToolbar from "@/components/crm/PageToolbar";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
	return (
		<div style={{ display: "flex", flexDirection: "column", overflow: "hidden", flex: 1, minHeight: 0 }}>
			<PageToolbar title="Dashboard" />
			<div style={{ flex: 1, overflow: "auto", display: "flex", flexDirection: "column", minHeight: 0 }}>
				{children}
			</div>
		</div>
	);
}
