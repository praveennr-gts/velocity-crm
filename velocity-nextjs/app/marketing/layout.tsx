"use client";
import TopNav from "@/components/crm/TopNav";
import PageToolbar from "@/components/crm/PageToolbar";
import { usePathname } from "next/navigation";

const TITLES: Record<string, string> = {
	"/marketing/social":    "Social Media",
	"/marketing/video":     "Video Production",
	"/marketing/campaigns": "Email Campaigns",
};

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
	const pathname = usePathname();
	const title = TITLES[pathname ?? ""] ?? "Marketing";
	return (
		<div style={{ display: "flex", flexDirection: "column", height: "100vh", overflow: "hidden" }}>
			<TopNav />
			<PageToolbar title={title} />
			<div style={{ flex: 1, overflow: "auto", display: "flex", flexDirection: "column", minHeight: 0 }}>
				{children}
			</div>
		</div>
	);
}
