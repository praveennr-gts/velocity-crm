"use client";
// MLS Integration — Velocity CRM design system.
// Displays connected MLS feeds, approval status, and connection management.
// Admin API: /api/MLS/* via our Next.js proxy routes.

import { useState, useEffect } from "react";
import { useAppSelector } from "@/store/hooks";
import {
	VButton, VCard, VCardHeader, VTable, VTableRow,
	VBadge, VModal, VInput, VSpinner, VPageHeader,
} from "@/components/ui";

interface MlsEntry {
	IdMls?: string;
	MlsName?: string;
	MlsUrl?: string;
	Status?: string;
	ApprovalStatus?: string;
	LastSyncDate?: string;
	TotalListings?: number;
}

const STATUS_VARIANT: Record<string, any> = {
	Active:   "success",
	Approved: "success",
	Pending:  "warning",
	Inactive: "default",
	Rejected: "danger",
};

export default function MlsIntegrationPage() {
	const idWebsite = useAppSelector((s: any) => s.userDetail?.user?.IdWebsite ?? 529);

	const [feeds, setFeeds]       = useState<MlsEntry[]>([]);
	const [loading, setLoading]   = useState(false);
	const [addOpen, setAddOpen]   = useState(false);
	const [saving, setSaving]     = useState(false);
	const [form, setForm]         = useState({ mlsName: "", mlsUrl: "", mlsUsername: "", mlsPassword: "" });

	const fetchFeeds = async () => {
		setLoading(true);
		try {
			const res = await fetch("/api/mlsintegration/getMlsByWebsiteId", {
				method: "POST", headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ IdWebsite: idWebsite }),
			});
			const d = await res.json();
			setFeeds(d?.Data?.mlsList ?? d?.data?.mlsList ?? []);
		} catch (e) { console.error(e); } finally { setLoading(false); }
	};

	useEffect(() => { fetchFeeds(); }, [idWebsite]);

	const handleAdd = async () => {
		setSaving(true);
		try {
			await fetch("/api/mlsintegration/createMLS", {
				method: "POST", headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ IdWebsite: idWebsite, dataToSend: form }),
			});
			setAddOpen(false);
			setForm({ mlsName: "", mlsUrl: "", mlsUsername: "", mlsPassword: "" });
			fetchFeeds();
		} finally { setSaving(false); }
	};

	const handleDelete = async (mls: MlsEntry) => {
		if (!confirm(`Remove ${mls.MlsName}?`)) return;
		await fetch("/api/mlsintegration/deleteMLSFromDB", {
			method: "POST", headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ IdWebsite: idWebsite, IdMls: mls.IdMls }),
		});
		fetchFeeds();
	};

	const f = (key: keyof typeof form, label: string, type = "text") => (
		<VInput key={key} label={label} type={type} value={form[key]} onChange={(e) => setForm((p) => ({ ...p, [key]: e.target.value }))} />
	);

	return (
		<div style={{ display: "flex", flexDirection: "column", height: "100%", overflow: "auto", padding: 24, gap: 20 }}>
			<VPageHeader title="MLS Integration" actions={
				<VButton variant="primary" size="sm" onClick={() => setAddOpen(true)}>+ Connect MLS Feed</VButton>
			} />

			<VCard>
				<VCardHeader title={`Connected Feeds (${feeds.length})`} />
				{loading ? (
					<div style={{ display: "flex", justifyContent: "center", padding: 48 }}><VSpinner size={28} /></div>
				) : feeds.length === 0 ? (
					<div style={{ padding: 48, textAlign: "center", color: "#94a3b8", fontSize: 13 }}>
						No MLS feeds connected yet. Click &ldquo;Connect MLS Feed&rdquo; to get started.
					</div>
				) : (
					<VTable headers={["MLS Name", "URL", "Status", "Approval", "Last Sync", "Listings", "Actions"]}>
						{feeds.map((mls, i) => (
							<VTableRow key={mls.IdMls ?? i} index={i} cells={[
								<span style={{ fontSize: 13, fontWeight: 600, color: "#1e293b" }}>{mls.MlsName ?? "—"}</span>,
								<span style={{ fontSize: 11, color: "#64748b", maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{mls.MlsUrl ?? "—"}</span>,
								<VBadge variant={STATUS_VARIANT[mls.Status ?? ""] ?? "default"}>{mls.Status ?? "—"}</VBadge>,
								<VBadge variant={STATUS_VARIANT[mls.ApprovalStatus ?? ""] ?? "default"}>{mls.ApprovalStatus ?? "—"}</VBadge>,
								<span style={{ fontSize: 11, color: "#64748b" }}>{mls.LastSyncDate ? new Date(mls.LastSyncDate).toLocaleDateString() : "—"}</span>,
								<span style={{ fontSize: 12 }}>{mls.TotalListings?.toLocaleString() ?? "—"}</span>,
								<VButton size="sm" variant="danger" onClick={() => handleDelete(mls)}>Remove</VButton>,
							]} />
						))}
					</VTable>
				)}
			</VCard>

			<VModal open={addOpen} onClose={() => setAddOpen(false)} title="Connect MLS Feed" maxWidth={480}
				footer={<><VButton onClick={() => setAddOpen(false)}>Cancel</VButton><VButton variant="primary" loading={saving} onClick={handleAdd}>Connect</VButton></>}>
				<div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
					{f("mlsName", "MLS Name")}
					{f("mlsUrl", "MLS URL", "url")}
					{f("mlsUsername", "Username")}
					{f("mlsPassword", "Password", "password")}
				</div>
			</VModal>
		</div>
	);
}
