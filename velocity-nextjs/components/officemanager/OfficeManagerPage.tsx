"use client";
// Office Manager — Velocity CRM design system.
// Admin API: /api/Office/* (no auth needed).

import { useState, useEffect, useCallback } from "react";
import { useAppSelector } from "@/store/hooks";
import {
	VButton, VTable, VTableRow, VBadge,
	VSearchInput, VModal, VInput, VSpinner, VPageHeader, VPagination,
} from "@/components/ui";

const PAGE_SIZE = 10;

interface Office {
	IdOffice?: string;
	Name?: string;
	Address?: string;
	City?: string;
	State?: string;
	ZipCode?: string;
	Phone?: string;
	IsActive?: boolean;
}

export default function OfficeManagerPage() {
	const userDetail = useAppSelector((s: any) => s.userDetail);
	const idWebsite  = userDetail?.user?.IdWebsite ?? 529;

	const [offices, setOffices]         = useState<Office[]>([]);
	const [total, setTotal]             = useState(0);
	const [page, setPage]               = useState(1);
	const [search, setSearch]           = useState("");
	const [loading, setLoading]         = useState(false);
	const [modalOpen, setModalOpen]     = useState(false);
	const [editTarget, setEditTarget]   = useState<Office | null>(null);
	const [deleteTarget, setDeleteTarget] = useState<Office | null>(null);
	const [saving, setSaving]           = useState(false);
	const [form, setForm]               = useState({ name: "", address: "", city: "", state: "", zip: "", phone: "" });

	const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

	const fetch_offices = useCallback(async (q = search, pg = page) => {
		setLoading(true);
		try {
			const res = await fetch("/api/officemanager/getOffices", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ IdWebsite: idWebsite, SearchValue: q, PageNumber: pg, PageSize: PAGE_SIZE }),
			});
			const data = await res.json();
			setOffices(data?.Data?.offices ?? data?.data?.offices ?? []);
			setTotal(data?.Data?.totalOfficeCount ?? data?.data?.totalOfficeCount ?? 0);
		} catch (e) { console.error(e); }
		finally { setLoading(false); }
	}, [idWebsite, search, page]);

	useEffect(() => { const t = setTimeout(() => fetch_offices(search, 1), search ? 400 : 0); setPage(1); return () => clearTimeout(t); }, [search]);
	useEffect(() => { fetch_offices(search, page); }, [page]);
	useEffect(() => { fetch_offices(); }, [idWebsite]);

	const openEdit = (o: Office) => {
		setForm({ name: o.Name ?? "", address: o.Address ?? "", city: o.City ?? "", state: o.State ?? "", zip: o.ZipCode ?? "", phone: o.Phone ?? "" });
		setEditTarget(o);
		setModalOpen(true);
	};

	const handleSave = async () => {
		setSaving(true);
		try {
			const url = editTarget ? "/api/officemanager/updateOffice" : "/api/officemanager/createOffice";
			await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ IdWebsite: idWebsite, IdOffice: editTarget?.IdOffice ?? "", dataToSend: form }) });
			setModalOpen(false); setEditTarget(null); fetch_offices();
		} finally { setSaving(false); }
	};

	const handleDelete = async () => {
		if (!deleteTarget) return;
		setSaving(true);
		try {
			await fetch("/api/officemanager/deleteOffice", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ IdWebsite: idWebsite, IdOffice: deleteTarget.IdOffice }) });
			setDeleteTarget(null); fetch_offices();
		} finally { setSaving(false); }
	};

	const f = (key: keyof typeof form, label: string) => (
		<VInput key={key} label={label} value={form[key]} onChange={(e) => setForm((p) => ({ ...p, [key]: e.target.value }))} />
	);

	return (
		<div style={{ display: "flex", flexDirection: "column", height: "100%", overflow: "hidden" }}>
			<VPageHeader title="Office Manager" actions={
				<VButton variant="primary" size="sm" onClick={() => { setForm({ name: "", address: "", city: "", state: "", zip: "", phone: "" }); setEditTarget(null); setModalOpen(true); }}>+ Add Office</VButton>
			} />

			<div style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 24px", background: "#eef1f6", borderBottom: "1px solid #d5d9e2", flexShrink: 0 }}>
				<VSearchInput placeholder="Search offices…" value={search} onChange={(e) => setSearch(e.target.value)} wrapClassName="w-64" />
				<span style={{ fontSize: 12, color: "#94a3b8", marginLeft: "auto" }}>{total.toLocaleString()} office{total !== 1 ? "s" : ""}</span>
			</div>

			<div style={{ flex: 1, overflow: "auto" }}>
				{loading ? <div style={{ display: "flex", justifyContent: "center", padding: 48 }}><VSpinner size={28} /></div> : (
					<VTable headers={["Office Name", "Address", "Phone", "Actions"]}>
						{offices.map((o, i) => (
							<VTableRow key={o.IdOffice ?? i} index={i} cells={[
								<span style={{ fontSize: 13, fontWeight: 600, color: "#1e293b" }}>{o.Name ?? "—"}</span>,
								<span style={{ fontSize: 12, color: "#64748b" }}>{[o.Address, o.City, o.State, o.ZipCode].filter(Boolean).join(", ") || "—"}</span>,
								<span style={{ fontSize: 12 }}>{o.Phone ?? "—"}</span>,
								<div style={{ display: "flex", gap: 6 }}>
									<VButton size="sm" onClick={() => openEdit(o)}>Edit</VButton>
									<VButton size="sm" variant="danger" onClick={() => setDeleteTarget(o)}>Delete</VButton>
								</div>,
							]} />
						))}
					</VTable>
				)}
			</div>

			<VPagination page={page} totalPages={totalPages} onPage={setPage} />

			<VModal open={modalOpen} onClose={() => { setModalOpen(false); setEditTarget(null); }} title={editTarget ? `Edit — ${editTarget.Name}` : "Add Office"} maxWidth={480}
				footer={<><VButton onClick={() => { setModalOpen(false); setEditTarget(null); }}>Cancel</VButton><VButton variant="primary" loading={saving} onClick={handleSave}>{editTarget ? "Save" : "Create"}</VButton></>}>
				<div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
					<div style={{ gridColumn: "span 2" }}>{f("name", "Office Name")}</div>
					{f("address", "Address")}{f("phone", "Phone")}
					{f("city", "City")}{f("state", "State")}{f("zip", "Zip")}
				</div>
			</VModal>

			<VModal open={!!deleteTarget} onClose={() => setDeleteTarget(null)} title="Delete Office" maxWidth={400}
				footer={<><VButton onClick={() => setDeleteTarget(null)}>Cancel</VButton><VButton variant="danger" loading={saving} onClick={handleDelete}>Delete</VButton></>}>
				<p style={{ fontSize: 14, color: "#334155" }}>Delete <strong>{deleteTarget?.Name}</strong>? This cannot be undone.</p>
			</VModal>
		</div>
	);
}
