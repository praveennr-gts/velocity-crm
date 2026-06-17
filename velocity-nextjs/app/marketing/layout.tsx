"use client";
import PageToolbar from "@/components/crm/PageToolbar";
import { usePathname } from "next/navigation";

const TITLES: Record<string, string> = {
	"/marketing/social":    "Social Media",
	"/marketing/video":     "Video Production",
	"/marketing/campaigns": "Email Campaigns",
};

// TopNav is rendered once globally by the root layout (app/layout.tsx) — same
// as every other section layout (dashboard, contacts, …). This layout must NOT
// render its own, or /marketing/* gets a doubled header. Only PageToolbar +
// the content wrapper live here.
export default function MarketingLayout({ children }: { children: React.ReactNode }) {
	const pathname = usePathname();
	const title = TITLES[pathname ?? ""] ?? "Marketing";
	return (
		<div style={{ display: "flex", flexDirection: "column", overflow: "hidden", flex: 1, minHeight: 0 }}>
			<PageToolbar title={title} />
			<div style={{ flex: 1, overflow: "auto", display: "flex", flexDirection: "column", minHeight: 0 }}>
				{children}
			</div>
		</div>
	);
}
