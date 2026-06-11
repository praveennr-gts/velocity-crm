"use client";
// Teams Manager — Velocity CRM design system. Admin API: /api/Team/*.

import { useState, useEffect, useCallback } from "react";
import { useAppSelector } from "@/store/hooks";
import { VButton, VTable, VTableRow, VModal, VInput, VSearchInput, VSpinner, VPageHeader, VPagination } from "@/components/ui";

const PAGE_SIZE = 10;
interface Team { IdTeam?: string; Name?: string; Description?: string; MembersCount?: number; }

export default function TeamsManagerPage() {
	const idWebsite = useAppSelector((s: any) => s.userDetail?.user?.IdWebsite ?? 529);
	const [teams, setTeams]   = useState<Team[]>([]);
	const [total, setTotal]   = useState(0);
	const [page, setPage]     = useState(1);
	const [search, setSearch] = useState("");
	const [loading, setLoading] = useState(false);
	const [modal, setModal]   = useState(false);
	const [editTarget, setEditTarget] = useState<Team | null>(null);
	const [deleteTarget, setDeleteTarget] = useState<Team | null>(null);
	const [saving, setSaving] = useState(false);
	const [form, setForm]     = useState({ name: "", description: "" });
	const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

	const fetchTeams = useCallback(async (q = search, pg = page) => {
		setLoading(true);
		try {
			const res = await fetch("/api/teamsmanager/getTeams", {
				method: "POST", headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ IdWebsite: idWebsite, SearchValue: q, PageNumber: pg, PageSize: PAGE_SIZE }),
			});
			const d = await res.json();
			setTeams(d?.Data?.teams ?? d?.data?.teams ?? []);
			setTotal(d?.Data?.totalTeamCount ?? d?.data?.totalTeamCount ?? 0);
		} catch (e) { console.error(e); } finally { setLoading(false); }
	}, [idWebsite, search, page]);

	useEffect(() => { const t = setTimeout(() => fetchTeams(search, 1), search ? 400 : 0); setPage(1); return () => clearTimeout(t); }, [search]);
	useEffect(() => { fetchTeams(search, page); }, [page]);
	useEffect(() => { fetchTeams(); }, [idWebsite]);

	const openEdit = (t: Team) => { setForm({ name: t.Name ?? "", description: t.Description ?? "" }); setEditTarget(t); setModal(true); };
	const handleSave = async () => {
		setSaving(true);
		try {
			const url = editTarget ? "/api/teamsmanager/updateTeam" : "/api/teamsmanager/createTeam";
			await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ IdWebsite: idWebsite, IdTeam: editTarget?.IdTeam ?? "", dataToSend: form }) });
			setModal(false); setEditTarget(null); fetchTeams();
		} finally { setSaving(false); }
	};
	const handleDelete = async () => {
		if (!deleteTarget) return;
		setSaving(true);
		try {
			await fetch("/api/teamsmanager/deleteTeam", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ IdWebsite: idWebsite, IdTeam: deleteTarget.IdTeam }) });
			setDeleteTarget(null); fetchTeams();
		} finally { setSaving(false); }
	};

	return (
		<div style={{ display: "flex", flexDirection: "column", height: "100%", overflow: "hidden" }}>
			<VPageHeader title="Teams Manager" actions={<VButton variant="primary" size="sm" onClick={() => { setForm({ name: "", description: "" }); setEditTarget(null); setModal(true); }}>+ Add Team</VButton>} />
			<div style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 24px", background: "#eef1f6", borderBottom: "1px solid #d5d9e2", flexShrink: 0 }}>
				<VSearchInput placeholder="Search teams…" value={search} onChange={(e) => setSearch(e.target.value)} wrapClassName="w-64" />
				<span style={{ fontSize: 12, color: "#94a3b8", marginLeft: "auto" }}>{total.toLocaleString()} team{total !== 1 ? "s" : ""}</span>
			</div>
			<div style={{ flex: 1, overflow: "auto" }}>
				{loading ? <div style={{ display: "flex", justifyContent: "center", padding: 48 }}><VSpinner size={28} /></div> : (
					<VTable headers={["Team Name", "Description", "Members", "Actions"]}>
						{teams.map((t, i) => (
							<VTableRow key={t.IdTeam ?? i} index={i} cells={[
								<span style={{ fontSize: 13, fontWeight: 600, color: "#1e293b" }}>{t.Name ?? "—"}</span>,
								<span style={{ fontSize: 12, color: "#64748b" }}>{t.Description ?? "—"}</span>,
								<span style={{ fontSize: 12 }}>{t.MembersCount ?? 0}</span>,
								<div style={{ display: "flex", gap: 6 }}>
									<VButton size="sm" onClick={() => openEdit(t)}>Edit</VButton>
									<VButton size="sm" variant="danger" onClick={() => setDeleteTarget(t)}>Delete</VButton>
								</div>,
							]} />
						))}
					</VTable>
				)}
			</div>
			<VPagination page={page} totalPages={totalPages} onPage={setPage} />
			<VModal open={modal} onClose={() => { setModal(false); setEditTarget(null); }} title={editTarget ? `Edit — ${editTarget.Name}` : "Add Team"} maxWidth={440}
				footer={<><VButton onClick={() => { setModal(false); setEditTarget(null); }}>Cancel</VButton><VButton variant="primary" loading={saving} onClick={handleSave}>{editTarget ? "Save" : "Create"}</VButton></>}>
				<div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
					<VInput label="Team Name" value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} />
					<VInput label="Description" value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} />
				</div>
			</VModal>
			<VModal open={!!deleteTarget} onClose={() => setDeleteTarget(null)} title="Delete Team" maxWidth={400}
				footer={<><VButton onClick={() => setDeleteTarget(null)}>Cancel</VButton><VButton variant="danger" loading={saving} onClick={handleDelete}>Delete</VButton></>}>
				<p style={{ fontSize: 14, color: "#334155" }}>Delete <strong>{deleteTarget?.Name}</strong>? This cannot be undone.</p>
			</VModal>
		</div>
	);
}
