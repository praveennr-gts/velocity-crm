import { Metadata } from "next";
import { VCard, VPageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Support Service" };

export default function SupportServicePage() {
	return (
		<div style={{ display: "flex", flexDirection: "column", overflow: "auto", padding: 24, gap: 20 }}>
			<VPageHeader title="Support Service" />
			<VCard style={{ maxWidth: 560 }}>
				<div style={{ padding: 40, textAlign: "center" }}>
					<div style={{ fontSize: 32, marginBottom: 12 }}>🎫</div>
					<div style={{ fontSize: 16, fontWeight: 600, color: "#334155", marginBottom: 8 }}>Support Tickets</div>
					<div style={{ fontSize: 13, color: "#94a3b8", lineHeight: 1.6 }}>
						The support ticketing system is being migrated to our new backend.<br />
						This module will be available soon.
					</div>
				</div>
			</VCard>
		</div>
	);
}
