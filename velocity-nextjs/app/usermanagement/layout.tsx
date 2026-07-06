"use client";
// Layout for /usermanagement — dark PageToolbar header + scrollable body,
// matching the /contacts shell. Route access is gated in middleware.ts
// (PERMISSION_ROUTES → the "manage-users" permission); UserManagement re-checks for defence in depth.
import PageToolbar from "@/components/crm/PageToolbar";

export default function UserManagementLayout({ children }: { children: React.ReactNode }) {
	return (
		<div style={{ display: "flex", flexDirection: "column", overflow: "hidden", flex: 1, minHeight: 0 }}>
			<PageToolbar title="User Management" />
			<div style={{ flex: 1, overflow: "auto", display: "flex", flexDirection: "column", minHeight: 0 }}>
				{children}
			</div>
		</div>
	);
}
