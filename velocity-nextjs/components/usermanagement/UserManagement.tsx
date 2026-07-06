"use client";
// User Management (CLM-19650) — admin directory of org users.
// Built with the same list-view elements as the Contacts page: the .tbl-scroll
// table shell (TH/TD tokens, sortable SH headers, .trow rows, AV avatars,
// .aicon row actions), the shared MultiFilter dropdowns + .sw/.sb search, and
// the .pbtn pager. Data is fetched once (GET /api/users, server max 100) and
// filtered/sorted/paged client-side, mirroring Contacts.
//
// Route access is enforced in middleware.ts (owner/admin); the action controls
// below re-gate on isAdmin, and destructive self-actions are disabled.

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Ic } from "@/components/crm/Ic";
import Tip from "@/components/crm/Tip";
import AV from "@/components/crm/AV";
import Toast from "@/components/crm/Toast";
import { MultiFilter } from "@/components/crm/filters";
import { TXT, TXTSUB, TXTNAME, COL_PAD } from "@/lib/crm/constants";
import { useAuth, useHasPermission } from "@/store/crm-auth";
import { vUsersApi, type OrgUser, type UserRole, type UserType } from "@/lib/crm/client";
import ConfirmModal from "@/components/crm/modals/ConfirmModal";
import UserEditModal from "./UserEditModal";

const BC = "#d5d9e2";
const PAGE_SIZE = 20;
const FETCH_CAP = 100; // server's max pageSize — see client.ts vUsersApi note

const TH: CSSProperties = {
	textAlign: "left", padding: `12px ${COL_PAD}px`,
	fontSize: 11, fontWeight: 600, color: TXTSUB,
	textTransform: "uppercase", letterSpacing: .5,
	background: "#eef1f6", position: "sticky", top: 0, zIndex: 10,
	boxShadow: `inset 0 1px 0 ${BC}, inset 0 -1px 0 ${BC}`,
};
const TD: CSSProperties = {
	padding: `12.5px ${COL_PAD}px 12.5px 16px`,
	fontSize: 13, color: TXT,
	boxShadow: "inset 0 -1px 0 #e5e7eb",
};

const ROLE_LABELS: Record<UserRole, string> = { owner: "Owner", admin: "Admin", manager: "Manager", agent: "Agent" };
const TYPE_LABELS: Record<UserType, string> = { broker: "Broker", agent: "Agent" };
const statusLabel = (s: string) => (s === "active" ? "Active" : "Inactive");

const fullName = (u: OrgUser) =>
	[u.firstName, u.lastName].filter(Boolean).join(" ").trim() || u.email || "—";

type SortKey = "name" | "email" | "role" | "context" | "status";

// Row confirmations — rendered via the app's shared ConfirmModal (No/Yes).
type ConfirmKind = "deactivate" | "activate" | "invite";
const CONFIRM: Record<ConfirmKind, {
	title: string;
	destructive: boolean;
	icon: string;
	message: (u: OrgUser) => string;
	run: (u: OrgUser) => Promise<unknown>;
	success: string;
}> = {
	deactivate: {
		title: "Deactivate User", destructive: true, icon: "AlertTriangle",
		message: (u) => `This revokes ${fullName(u)}'s access to the CRM. You can reactivate them later.`,
		run: (u) => vUsersApi.updateStatus(u.id, "inactive"), success: "User deactivated",
	},
	activate: {
		title: "Activate User", destructive: false, icon: "Check",
		message: (u) => `Restore ${fullName(u)}'s access to the CRM?`,
		run: (u) => vUsersApi.updateStatus(u.id, "active"), success: "User activated",
	},
	invite: {
		title: "Send Activation Invite", destructive: false, icon: "Mail",
		message: (u) => `Email an activation invite to ${u.email ?? fullName(u)}. They'll set a password and activate their account.`,
		run: (u) => vUsersApi.invite(u.id), success: "Invite sent",
	},
};

export default function UserManagement() {
	const currentUserId = useAuth((s) => s.user?.id ?? "");
	// Reactive permission gate — matches the app pattern (TopNav / MLS). Requires
	// the "manage-users" key (seeded for owner+admin in role_permissions, BE side).
	const isAdmin       = useHasPermission("manage-users");

	// Avoid a hydration flash: only act on the (client-only) auth role after mount.
	const [mounted, setMounted] = useState(false);
	useEffect(() => setMounted(true), []);

	const [search, setSearch]     = useState("");
	const [roleF, setRoleF]       = useState<string[]>([]);
	const [statusF, setStatusF]   = useState<string[]>([]);
	const [ctxF, setCtxF]         = useState<string[]>([]);
	const [sortKey, setSortKey]   = useState<SortKey>("name");
	const [sortDir, setSortDir]   = useState<"asc" | "desc">("asc");
	const [page, setPage]         = useState(1);

	const [editUser, setEditUser] = useState<OrgUser | null>(null);
	const [confirm, setConfirm]   = useState<{ kind: ConfirmKind; user: OrgUser } | null>(null);
	const [toastMsg, setToastMsg] = useState<string | null>(null);

	const queryClient = useQueryClient();
	const refresh = () => queryClient.invalidateQueries({ queryKey: ["users", "list"] });

	const { data, isLoading, isError, error } = useQuery<OrgUser[]>({
		queryKey: ["users", "list"],
		queryFn: () => vUsersApi.list({ pageSize: FETCH_CAP }),
	});

	const users  = useMemo<OrgUser[]>(() => data ?? [], [data]);
	const capped = users.length >= FETCH_CAP;

	const togSort = (k: SortKey) => {
		if (k === sortKey) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
		else { setSortKey(k); setSortDir("asc"); }
	};

	const rows = useMemo(() => {
		const q = search.trim().toLowerCase();
		const out = users.filter((u) => {
			if (q && !(fullName(u).toLowerCase().includes(q) || (u.email ?? "").toLowerCase().includes(q))) return false;
			if (roleF.length   && !roleF.includes(ROLE_LABELS[u.role] ?? u.role)) return false;
			if (statusF.length && !statusF.includes(statusLabel(u.status))) return false;
			if (ctxF.length    && !ctxF.includes(TYPE_LABELS[u.userType] ?? u.userType)) return false;
			return true;
		});
		const val = (u: OrgUser): string => {
			switch (sortKey) {
				case "email":   return (u.email ?? "").toLowerCase();
				case "role":    return ROLE_LABELS[u.role] ?? u.role;
				case "context": return TYPE_LABELS[u.userType] ?? u.userType;
				case "status":  return statusLabel(u.status);
				default:        return fullName(u).toLowerCase();
			}
		};
		out.sort((a, b) => val(a).localeCompare(val(b)) * (sortDir === "asc" ? 1 : -1));
		return out;
	}, [users, search, roleF, statusF, ctxF, sortKey, sortDir]);

	// Reset to page 1 whenever the visible result set changes.
	useEffect(() => { setPage(1); }, [search, roleF, statusF, ctxF]);

	const pgs      = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
	const safePage = Math.min(page, pgs);
	const pageRows = rows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

	// Sortable header — mirrors the Contacts SH (arrow tints indigo on the active key).
	const SH = ({ label, k, w, pl }: { label: string; k: SortKey; w?: string; pl?: number }) => {
		const a = sortKey === k;
		return (
			<th style={{ ...TH, width: w, paddingLeft: pl !== undefined ? pl : 16, cursor: "pointer", userSelect: "none" }}
				onClick={() => togSort(k)}>
				<div style={{ display: "flex", alignItems: "center", gap: 4 }}>
					{label}
					<span className="th-arrow" style={{
						display: "inline-flex",
						color: a ? "var(--primary)" : "#cbd5e1",
						transform: a && sortDir === "desc" ? "rotate(180deg)" : "",
						opacity: a ? 1 : 0,
					}}><Ic name="ChevronDown" size={11} /></span>
				</div>
			</th>
		);
	};

	if (mounted && !isAdmin) {
		return (
			<div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8, padding: 40, textAlign: "center" }}>
				<Ic name="ShieldCheck" size={28} style={{ color: TXTSUB }} />
				<div style={{ fontSize: 15, fontWeight: 600, color: TXTNAME }}>Admins only</div>
				<div style={{ fontSize: 13, color: TXT }}>User management is restricted to organization administrators.</div>
			</div>
		);
	}

	return (
		<div style={{ flex: 1, display: "flex", flexDirection: "column", minHeight: 0 }}>
			{isError && (
				<div style={{ background: "#fdecea", borderBottom: "1px solid #f5b9b2", color: "#9b2c1f", padding: "9px 24px", flexShrink: 0, display: "flex", alignItems: "center", gap: 10, fontSize: 13, fontWeight: 600 }}>
					<span style={{ fontSize: 15 }}>⚠</span>
					<span style={{ flex: 1 }}>Can&apos;t load users{error instanceof Error ? ` — ${error.message}` : ""}. Check the API / tunnel, then retry.</span>
					<button onClick={() => refresh()} style={{ border: "1px solid #d98a80", background: "#fff", color: "#9b2c1f", borderRadius: 6, padding: "4px 12px", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>Retry</button>
				</div>
			)}

			{/* Filter bar — same shell + controls as the Contacts list view. */}
			<div style={{ background: "#eef1f6", borderBottom: "1px solid #dde1e8", padding: "12px 24px 11px", flexShrink: 0 }}>
				<div style={{ display: "flex", gap: 10, alignItems: "center" }}>
					<div className="sw" style={{ flex: "0 1 300px", minWidth: 0 }}>
						<div className="sb">
							<Ic name="Search" size={16} style={{ color: "var(--icon-indigo)" }} />
							<input placeholder="Name or email" value={search} onChange={(e) => setSearch(e.target.value)} />
							{search && <span className="fclear" onClick={() => setSearch("")}><Ic name="X" size={14} /></span>}
						</div>
					</div>
					<MultiFilter label="Role"    icon="ShieldCheck" options={["Owner", "Admin", "Manager", "Agent"]} selected={roleF}   onChange={setRoleF} />
					<MultiFilter label="Context" icon="UserType"    options={["Broker", "Agent"]}                   selected={ctxF}    onChange={setCtxF} />
					<MultiFilter label="Status"  icon="Signal"      options={["Active", "Inactive"]}                selected={statusF} onChange={setStatusF} />
				</div>
			</div>

			{/* Centered count row above the table — same rhythm as the Contacts toolbar. */}
			<div style={{ padding: "20px 24px", display: "flex", alignItems: "center", flexShrink: 0 }}>
				<div style={{ flex: 1, textAlign: "center" }}>
					<span style={{ fontSize: 13, fontWeight: 600, color: TXTSUB }}>{rows.length} User{rows.length !== 1 ? "s" : ""}</span>
				</div>
			</div>

			<div className="tbl-scroll" style={{ flex: 1, minHeight: 0 }}>
				<div style={{ marginLeft: 24, paddingRight: 16 }}>
					<table style={{ width: "100%", borderCollapse: "separate", borderSpacing: 0, tableLayout: "fixed" }}>
						<colgroup>
							<col style={{ width: "24%" }} />
							<col style={{ width: "26%" }} />
							<col style={{ width: "14%" }} />
							<col style={{ width: "13%" }} />
							<col style={{ width: "12%" }} />
							<col style={{ width: "11%" }} />
						</colgroup>
						<thead><tr>
							<th className="th-first" style={{ ...TH, borderRadius: "8px 0 0 0", boxShadow: `inset 0 1px 0 ${BC}, inset 0 -1px 0 ${BC}, inset 1px 0 0 ${BC}`, paddingLeft: 16, cursor: "pointer", userSelect: "none" }}
								onClick={() => togSort("name")}>
								<div style={{ display: "flex", alignItems: "center", gap: 4 }}>
									Name
									<span className="th-arrow" style={{ display: "inline-flex", color: sortKey === "name" ? "var(--primary)" : "#cbd5e1", transform: sortKey === "name" && sortDir === "desc" ? "rotate(180deg)" : "", opacity: sortKey === "name" ? 1 : 0 }}><Ic name="ChevronDown" size={11} /></span>
								</div>
							</th>
							<SH label="Email"   k="email" />
							<SH label="Role"    k="role" />
							<SH label="Context" k="context" />
							<SH label="Status"  k="status" />
							<th className="th-last" style={{ ...TH, borderRadius: "0 8px 0 0", boxShadow: `inset 0 1px 0 ${BC}, inset 0 -1px 0 ${BC}, inset -1px 0 0 ${BC}` }} />
						</tr></thead>
						<tbody>
							{pageRows.map((u, i, arr) => {
								const isLast = i === arr.length - 1;
								const isSelf = u.id === currentUserId;
								const tdFirst  = isLast
									? { boxShadow: `inset 1px 0 0 ${BC}, inset 0 -1px 0 ${BC}`, borderRadius: "0 0 0 8px" }
									: { boxShadow: `inset 1px 0 0 ${BC}, inset 0 -1px 0 #e5e7eb` };
								const tdLast   = isLast
									? { boxShadow: `inset -1px 0 0 ${BC}, inset 0 -1px 0 ${BC}`, borderRadius: "0 0 8px 0" }
									: { boxShadow: `inset -1px 0 0 ${BC}, inset 0 -1px 0 #e5e7eb` };
								const tdMid    = isLast ? { boxShadow: `inset 0 -1px 0 ${BC}` } : {};
								return (
									<tr key={u.id} className={"trow" + (i % 2 ? " trow-even" : "")}>
										<td className="name-cell" style={{ ...TD, ...tdFirst, paddingLeft: 16 }}>
											<div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
												<AV name={fullName(u)} size={28} />
												<span style={{ fontWeight: 600, color: TXTNAME, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{fullName(u)}</span>
											</div>
										</td>
										<td style={{ ...TD, ...tdMid, color: TXT, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{u.email ?? "—"}</td>
										<td style={{ ...TD, ...tdMid, color: TXT }}>{ROLE_LABELS[u.role] ?? u.role}</td>
										<td style={{ ...TD, ...tdMid, color: TXT }}>{TYPE_LABELS[u.userType] ?? u.userType}</td>
										<td style={{ ...TD, ...tdMid, color: u.status === "active" ? TXT : TXTSUB }}>{statusLabel(u.status)}</td>
										<td style={{ ...TD, ...tdLast }}>
											<div style={{ display: "flex", gap: 6, alignItems: "center", justifyContent: "flex-end" }}>
												<Tip text="Edit" pos="top">
													<button className="aicon" onClick={() => setEditUser(u)}><Ic name="Edit" size={13} /></button>
												</Tip>
												{u.status === "inactive" && (
													<Tip text="Send activation invite" pos="top">
														<button className="aicon" onClick={() => setConfirm({ kind: "invite", user: u })}><Ic name="Mail" size={14} /></button>
													</Tip>
												)}
												{u.status === "active" ? (
													<Tip text={isSelf ? "You can't deactivate your own account" : "Deactivate"} pos="top">
														<button className="aicon aicon-danger" disabled={!currentUserId || isSelf}
															style={!currentUserId || isSelf ? { opacity: .35, cursor: "default" } : undefined}
															onClick={() => setConfirm({ kind: "deactivate", user: u })}><Ic name="Ban" size={13} /></button>
													</Tip>
												) : (
													<Tip text="Activate" pos="top">
														<button className="aicon" onClick={() => setConfirm({ kind: "activate", user: u })}><Ic name="Check" size={14} /></button>
													</Tip>
												)}
											</div>
										</td>
									</tr>
								);
							})}
							{!isLoading && rows.length === 0 && (
								<tr><td colSpan={6} style={{ ...TD, boxShadow: `inset 0 -1px 0 ${BC}, inset 1px 0 0 ${BC}, inset -1px 0 0 ${BC}`, textAlign: "center", color: TXTSUB, padding: "28px 0" }}>
									{isError ? "Couldn't load users." : "No users found."}
								</td></tr>
							)}
							{isLoading && (
								<tr><td colSpan={6} style={{ ...TD, boxShadow: `inset 0 -1px 0 ${BC}, inset 1px 0 0 ${BC}, inset -1px 0 0 ${BC}`, textAlign: "center", color: TXTSUB, padding: "28px 0" }}>
									Loading users…
								</td></tr>
							)}
						</tbody>
					</table>
					{capped && (
						<div style={{ padding: "10px 4px 0", fontSize: 12, color: TXTSUB }}>
							Showing the first {FETCH_CAP} users — use the filters above to narrow the list.
						</div>
					)}
				</div>

				{pgs > 1 && (
					<div style={{ display: "flex", justifyContent: "center", padding: "24px 0", gap: 4 }}>
						<button className="pbtn" disabled={safePage === 1} onClick={() => setPage(safePage - 1)}><Ic name="ChevronLeft" size={15} /></button>
						{Array.from({ length: Math.min(pgs, 10) }, (_, i) => i + Math.max(1, Math.min(safePage - 4, pgs - 9))).map((p2) => (
							<button key={p2} className={"pbtn" + (p2 === safePage ? " on" : "")} onClick={() => setPage(p2)}>{p2}</button>
						))}
						<button className="pbtn" disabled={safePage === pgs} onClick={() => setPage(safePage + 1)}><Ic name="ChevronRight" size={15} /></button>
					</div>
				)}
			</div>

			{editUser && (
				<UserEditModal
					user={editUser}
					isSelf={editUser.id === currentUserId}
					onClose={() => setEditUser(null)}
					onSaved={(msg) => { setEditUser(null); refresh(); setToastMsg(msg); }}
				/>
			)}
			{confirm && (
				<ConfirmModal
					open
					onClose={() => setConfirm(null)}
					onConfirm={() => {
						const { kind, user } = confirm;
						setConfirm(null);
						CONFIRM[kind].run(user)
							.then(() => { refresh(); setToastMsg(CONFIRM[kind].success); })
							.catch((e) => setToastMsg(e instanceof Error ? e.message : "Action failed"));
					}}
					destructive={CONFIRM[confirm.kind].destructive}
					iconName={CONFIRM[confirm.kind].icon}
					title={CONFIRM[confirm.kind].title}
					itemName={fullName(confirm.user)}
					message={CONFIRM[confirm.kind].message(confirm.user)}
					zIndex={1001}
				/>
			)}
			{toastMsg && <Toast msg={toastMsg} onDone={() => setToastMsg(null)} />}
		</div>
	);
}
