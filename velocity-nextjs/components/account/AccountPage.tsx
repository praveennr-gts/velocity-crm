"use client";
// Account / Profile Settings — Velocity CRM design system.
// Reads from our JWT session (no legacy backend).
// Profile updates go to our .NET API: PATCH /api/agents/me (to be built).

import { useState } from "react";
import { useSession } from "next-auth/react";
import { VCard, VCardHeader, VButton, VInput, VPageHeader, VBadge } from "@/components/ui";

export default function AccountPage() {
	const { data: session } = useSession();
	const user = session?.user as any;

	const [editing, setEditing] = useState(false);
	const [form, setForm]       = useState({ name: user?.name ?? "", email: user?.email ?? "" });
	const [saving, setSaving]   = useState(false);

	const handleSave = async () => {
		setSaving(true);
		// TODO: PATCH /api/agents/me with updated profile
		await new Promise((r) => setTimeout(r, 600));
		setEditing(false);
		setSaving(false);
	};

	const Field = ({ label, value }: { label: string; value: string }) => (
		<div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
			<span style={{ fontSize: 10, fontWeight: 600, textTransform: "uppercase", letterSpacing: ".5px", color: "#94a3b8" }}>{label}</span>
			<span style={{ fontSize: 13, color: "#334155" }}>{value || "—"}</span>
		</div>
	);

	return (
		<div style={{ display: "flex", flexDirection: "column", overflow: "auto", padding: 24, gap: 20 }}>
			<VPageHeader title="My Account" />

			{/* Profile card */}
			<VCard style={{ maxWidth: 560 }}>
				<VCardHeader title="Profile" actions={
					!editing && <VButton size="sm" onClick={() => setEditing(true)}>Edit</VButton>
				} />
				<div style={{ padding: 20 }}>
					{editing ? (
						<div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
							<VInput label="Full Name" value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} />
							<VInput label="Email" type="email" value={form.email} onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))} />
							<div style={{ display: "flex", gap: 8, marginTop: 4 }}>
								<VButton onClick={() => setEditing(false)}>Cancel</VButton>
								<VButton variant="primary" loading={saving} onClick={handleSave}>Save Changes</VButton>
							</div>
						</div>
					) : (
						<div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
							<Field label="Name"  value={user?.name  ?? ""} />
							<Field label="Email" value={user?.email ?? ""} />
							<Field label="Role"  value={user?.role  ?? ""} />
							<Field label="Org ID" value={user?.orgId ?? ""} />
						</div>
					)}
				</div>
			</VCard>

			{/* Subscription — stubbed */}
			<VCard style={{ maxWidth: 560 }}>
				<VCardHeader title="Subscription" />
				<div style={{ padding: 20, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
					<div>
						<div style={{ fontSize: 14, fontWeight: 600, color: "#334155", marginBottom: 4 }}>Velocity CRM</div>
						<div style={{ fontSize: 12, color: "#94a3b8" }}>Billing management coming soon.</div>
					</div>
					<VBadge variant="success">Active</VBadge>
				</div>
			</VCard>
		</div>
	);
}
