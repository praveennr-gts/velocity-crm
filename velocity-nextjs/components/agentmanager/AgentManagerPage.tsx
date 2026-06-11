"use client";
// Agent Manager — rebuilt with Velocity CRM design system.
// Calls the staging admin API (no auth needed) via our Next.js proxy routes.
// Visual style matches Dashboard/Contacts/Marketing exactly.

import { useState, useEffect, useCallback } from "react";
import { useAppSelector } from "@/store/hooks";
import {
	VButton, VCard, VTable, VTableRow, VBadge,
	VSearchInput, VModal, VInput, VSelect, VSpinner, VPageHeader, VPagination,
} from "@/components/ui";

const PAGE_SIZE = 10;

interface Agent {
	IdAgent?: string;
	Name?: string;
	Email?: string;
	PrimaryPhone?: string;
	SecondaryPhone?: string;
	Address1?: string;
	City?: string;
	State?: string;
	ZipCode?: string;
	IsActive?: boolean;
	ProfileImageUrl?: string;
	AgentTitle?: string;
}

interface AgentListResponse {
	Data?: { agents?: Agent[]; totalAgentCount?: number };
}

export default function AgentManagerPage() {
	const userDetail = useAppSelector((s: any) => s.userDetail);
	const idWebsite  = userDetail?.user?.IdWebsite ?? 529;

	const [agents, setAgents]           = useState<Agent[]>([]);
	const [total, setTotal]             = useState(0);
	const [page, setPage]               = useState(1);
	const [search, setSearch]           = useState("");
	const [loading, setLoading]         = useState(false);
	const [addOpen, setAddOpen]         = useState(false);
	const [editAgent, setEditAgent]     = useState<Agent | null>(null);
	const [deleteTarget, setDeleteTarget] = useState<Agent | null>(null);
	const [saving, setSaving]           = useState(false);

	// Form state for add/edit
	const [form, setForm] = useState({ name: "", email: "", phone: "", address: "", city: "", state: "", zip: "", title: "" });

	const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

	const fetchAgents = useCallback(async (q = search, pg = page) => {
		setLoading(true);
		try {
			const res = await fetch("/api/agentmanager/getAgentsBySearch", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					IdWebsite: idWebsite,
					SearchTerm: "agentName",
					SearchValue: q,
					SortBy: "AgentName",
					SortOrder: "asc",
					PageNumber: pg,
					PageSize: PAGE_SIZE,
					ShowAll: false,
				}),
			});
			const data: AgentListResponse = await res.json();
			setAgents(data?.Data?.agents ?? []);
			setTotal(data?.Data?.totalAgentCount ?? 0);
		} catch (e) {
			console.error("fetchAgents:", e);
		} finally {
			setLoading(false);
		}
	}, [idWebsite, search, page]);

	useEffect(() => {
		const t = setTimeout(() => fetchAgents(search, 1), search ? 400 : 0);
		setPage(1);
		return () => clearTimeout(t);
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [search]);

	useEffect(() => { fetchAgents(search, page); }, [page]);
	useEffect(() => { fetchAgents(); }, [idWebsite]);

	const openEdit = (agent: Agent) => {
		setForm({
			name:    agent.Name ?? "",
			email:   agent.Email ?? "",
			phone:   agent.PrimaryPhone ?? "",
			address: agent.Address1 ?? "",
			city:    agent.City ?? "",
			state:   agent.State ?? "",
			zip:     agent.ZipCode ?? "",
			title:   agent.AgentTitle ?? "",
		});
		setEditAgent(agent);
	};

	const handleSave = async () => {
		setSaving(true);
		try {
			const method = editAgent ? "PUT" : "POST";
			const url    = editAgent ? "/api/agentmanager/updateAgent" : "/api/agentmanager/createAgent";
			await fetch(url, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					IdWebsite: idWebsite,
					IdAgent:   editAgent?.IdAgent ?? "",
					dataToSend: {
						Name:         form.name,
						Email:        form.email,
						PrimaryPhone: form.phone,
						Address1:     form.address,
						City:         form.city,
						State:        form.state,
						ZipCode:      form.zip,
						AgentTitle:   form.title,
					},
				}),
			});
			setAddOpen(false);
			setEditAgent(null);
			fetchAgents();
		} finally {
			setSaving(false);
		}
	};

	const handleDelete = async () => {
		if (!deleteTarget) return;
		setSaving(true);
		try {
			await fetch("/api/agentmanager/deleteAgent", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ IdWebsite: idWebsite, IdAgent: deleteTarget.IdAgent, dataToSend: {} }),
			});
			setDeleteTarget(null);
			fetchAgents();
		} finally {
			setSaving(false);
		}
	};

	const toggleStatus = async (agent: Agent) => {
		await fetch("/api/agentmanager/updateAgentStatus", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				IdWebsite: idWebsite,
				IdAgent:   agent.IdAgent,
				dataToSend: { active: !agent.IsActive, meta: { updatedAt: new Date().toISOString() } },
			}),
		});
		fetchAgents();
	};

	const formField = (key: keyof typeof form, label: string, type = "text") => (
		<VInput
			key={key}
			label={label}
			type={type}
			value={form[key]}
			onChange={(e) => setForm((p) => ({ ...p, [key]: e.target.value }))}
		/>
	);

	return (
		<div style={{ display: "flex", flexDirection: "column", height: "100%", overflow: "hidden" }}>
			<VPageHeader
				title="Agent Manager"
				actions={
					<VButton variant="primary" size="sm" onClick={() => { setForm({ name: "", email: "", phone: "", address: "", city: "", state: "", zip: "", title: "" }); setEditAgent(null); setAddOpen(true); }}>
						+ Add Agent
					</VButton>
				}
			/>

			{/* Toolbar */}
			<div style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 24px", background: "#eef1f6", borderBottom: "1px solid #d5d9e2", flexShrink: 0 }}>
				<VSearchInput
					placeholder="Search agents…"
					value={search}
					onChange={(e) => setSearch(e.target.value)}
					wrapClassName="w-64"
				/>
				<span style={{ fontSize: 12, color: "#94a3b8", marginLeft: "auto" }}>
					{total.toLocaleString()} agent{total !== 1 ? "s" : ""}
				</span>
			</div>

			{/* Table */}
			<div style={{ flex: 1, overflow: "auto" }}>
				{loading ? (
					<div style={{ display: "flex", justifyContent: "center", padding: 48 }}><VSpinner size={28} /></div>
				) : (
					<VTable headers={["Agent", "Phone", "Address", "Status", "Actions"]}>
						{agents.map((a, i) => (
							<VTableRow
								key={a.IdAgent ?? i}
								index={i}
								cells={[
									// Agent
									<div style={{ display: "flex", alignItems: "center", gap: 10 }}>
										<div style={{ width: 32, height: 32, borderRadius: "50%", background: "#eef0ff", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 700, color: "#5a52e0", overflow: "hidden" }}>
											{a.ProfileImageUrl
												? <img src={a.ProfileImageUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
												: (a.Name ?? "?")[0].toUpperCase()}
										</div>
										<div>
											<div style={{ fontSize: 13, fontWeight: 600, color: "#1e293b" }}>{a.Name ?? "—"}</div>
											<div style={{ fontSize: 11, color: "#94a3b8" }}>{a.Email ?? ""}</div>
										</div>
									</div>,
									// Phone
									<span style={{ fontSize: 12 }}>{a.PrimaryPhone ?? "—"}</span>,
									// Address
									<span style={{ fontSize: 12, color: "#64748b" }}>
										{[a.Address1, a.City, a.State].filter(Boolean).join(", ") || "—"}
									</span>,
									// Status
									<VBadge variant={a.IsActive ? "success" : "default"}>
										{a.IsActive ? "Active" : "Inactive"}
									</VBadge>,
									// Actions
									<div style={{ display: "flex", gap: 6 }}>
										<VButton size="sm" onClick={() => openEdit(a)}>Edit</VButton>
										<VButton size="sm" variant={a.IsActive ? "default" : "success"} onClick={() => toggleStatus(a)}>
											{a.IsActive ? "Deactivate" : "Activate"}
										</VButton>
										<VButton size="sm" variant="danger" onClick={() => setDeleteTarget(a)}>Delete</VButton>
									</div>,
								]}
							/>
						))}
					</VTable>
				)}
			</div>

			<VPagination page={page} totalPages={totalPages} onPage={setPage} />

			{/* Add / Edit modal */}
			<VModal
				open={addOpen || !!editAgent}
				onClose={() => { setAddOpen(false); setEditAgent(null); }}
				title={editAgent ? `Edit — ${editAgent.Name}` : "Add Agent"}
				maxWidth={520}
				footer={
					<>
						<VButton onClick={() => { setAddOpen(false); setEditAgent(null); }}>Cancel</VButton>
						<VButton variant="primary" loading={saving} onClick={handleSave}>
							{editAgent ? "Save Changes" : "Create Agent"}
						</VButton>
					</>
				}
			>
				<div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
					{formField("name", "Full Name")}
					{formField("title", "Title / Role")}
					{formField("email", "Email", "email")}
					{formField("phone", "Primary Phone", "tel")}
					{formField("address", "Address")}
					{formField("city", "City")}
					{formField("state", "State")}
					{formField("zip", "Zip Code")}
				</div>
			</VModal>

			{/* Delete confirm modal */}
			<VModal
				open={!!deleteTarget}
				onClose={() => setDeleteTarget(null)}
				title="Delete Agent"
				maxWidth={400}
				footer={
					<>
						<VButton onClick={() => setDeleteTarget(null)}>Cancel</VButton>
						<VButton variant="danger" loading={saving} onClick={handleDelete}>Delete</VButton>
					</>
				}
			>
				<p style={{ fontSize: 14, color: "#334155" }}>
					Are you sure you want to delete <strong>{deleteTarget?.Name}</strong>? This cannot be undone.
				</p>
			</VModal>
		</div>
	);
}
