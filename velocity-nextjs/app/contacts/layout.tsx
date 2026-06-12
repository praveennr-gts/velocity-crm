"use client";
// Layout for /contacts/* pages — Shell wrapper matching the Vite app.
import PageToolbar from "@/components/crm/PageToolbar";
import { usePathname } from "next/navigation";

const TITLES: Record<string, string> = {
	"/contacts":          "Contacts",
	"/contacts/inbox":    "Inbox",
	"/contacts/calendar": "Calendar",
};

export default function ContactsLayout({ children }: { children: React.ReactNode }) {
	const pathname = usePathname();
	// Contact detail pages hide the toolbar
	const isDetail  = /^\/contacts\/[^/]+$/.test(pathname ?? "");
	const title     = TITLES[pathname ?? ""] ?? "Contact";

	return (
		<div style={{ display: "flex", flexDirection: "column", overflow: "hidden", flex: 1, minHeight: 0 }}>
			{!isDetail && <PageToolbar title={title} />}
			<div style={{ flex: 1, overflow: "auto", display: "flex", flexDirection: "column", minHeight: 0 }}>
				{children}
			</div>
		</div>
	);
}
