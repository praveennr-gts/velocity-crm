"use client";

import { useState, useEffect } from "react";
import { useAppSelector } from "@/store/hooks";
import { useAuth } from "@/store/crm-auth";
import MlsIntegrationRender from "./render";
import { IMyMLSList } from "@/interfaces/components/MlsIntegration/IGetMLSByWebsiteId";
import { IGetMlsStatusList } from "@/interfaces/components/MlsIntegration/IGetMlsStatusList";

const EMPTY_MLS    = [] as unknown as IMyMLSList;
const EMPTY_STATUS = [] as unknown as IGetMlsStatusList;

type OrgOption = { idWebsite: number; name: string };

export default function MlsIntegrationPage() {
	const userDetail = useAppSelector((s: any) => s.userDetail);
	const roleName   = useAuth((s) => s.user?.roleName);
	const idWebsite  = userDetail?.user?.IdWebsite;
	const isCoord    = roleName === "mls-coordinator";

	const [mlsData,       setMlsData]       = useState<IMyMLSList>(EMPTY_MLS);
	const [mlsStatusList, setMlsStatusList] = useState<IGetMlsStatusList>(EMPTY_STATUS);

	// Coordinator-only state
	const [allOrgs,         setAllOrgs]         = useState<OrgOption[]>([]);
	const [orgsLoading,     setOrgsLoading]     = useState(false);
	const [searchText,      setSearchText]       = useState("");
	const [selectedWebsite, setSelectedWebsite]  = useState<number | null>(null);
	const [selectedName,    setSelectedName]     = useState<string>("");

	const activeWebsite = isCoord ? selectedWebsite : idWebsite;

	// Load all broker websites on mount for coordinator
	useEffect(() => {
		if (!isCoord) return;
		setOrgsLoading(true);
		fetch("/api/mlsintegration/getBrokerWebsites")
			.then((r) => r.json())
			.then((json) => setAllOrgs(json.data ?? []))
			.catch(() => setAllOrgs([]))
			.finally(() => setOrgsLoading(false));
	}, [isCoord]);

	// Filter client-side as user types
	const filteredOrgs = allOrgs.filter((o) =>
		!searchText.trim() ||
		o.name.toLowerCase().includes(searchText.trim().toLowerCase())
	);

	useEffect(() => {
		if (!activeWebsite) return;

		fetch("/api/mlsintegration/getMlsByWebsiteId", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ idWebsite: activeWebsite }),
		})
			.then((r) => r.json())
			.then((result) => {
				const raw = result?.data;
				setMlsData(Array.isArray(raw) ? raw : (raw?.mlsData ?? raw ?? []));
			})
			.catch(() => setMlsData(EMPTY_MLS));

		fetch("/api/mlsintegration/getMlsStatusList")
			.then((r) => r.json())
			.then((result) => setMlsStatusList(result?.data ?? EMPTY_STATUS))
			.catch(() => setMlsStatusList(EMPTY_STATUS));
	}, [activeWebsite]);

	const selectOrg = (org: OrgOption) => {
		setSelectedWebsite(org.idWebsite);
		setSelectedName(org.name);
		setMlsData(EMPTY_MLS);
		setMlsStatusList(EMPTY_STATUS);
	};

	const clearSelection = () => {
		setSelectedWebsite(null);
		setSelectedName("");
		setSearchText("");
		setMlsData(EMPTY_MLS);
		setMlsStatusList(EMPTY_STATUS);
	};

	if (!isCoord && !idWebsite) return null;

	return (
		<>
			{isCoord && (
				<div style={{ padding: "16px 24px 0" }}>
					{selectedWebsite ? (
						// Selected state — show client name + change button
						<div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 8 }}>
							<span style={{ fontSize: 13, color: "#94a3b8" }}>Client:</span>
							<span style={{ fontSize: 14, fontWeight: 600, color: "#e2e8f0" }}>{selectedName}</span>
							<button
								onClick={clearSelection}
								style={{
									padding: "3px 10px", fontSize: 12, background: "transparent",
									border: "1px solid #475569", borderRadius: 4, color: "#94a3b8",
									cursor: "pointer",
								}}
							>
								Change
							</button>
						</div>
					) : (
						// Selector — search box + always-visible list
						<div style={{ maxWidth: 480 }}>
							<label style={{ display: "block", fontSize: 13, color: "#94a3b8", marginBottom: 6 }}>
								Select Client
							</label>
							<input
								type="text"
								value={searchText}
								onChange={(e) => setSearchText(e.target.value)}
								placeholder="Filter by client name…"
								style={{
									width: "100%", padding: "8px 12px", background: "#1e2a38",
									border: "1px solid #334155", borderRadius: 6,
									color: "#e2e8f0", fontSize: 14, outline: "none", boxSizing: "border-box",
									marginBottom: 6,
								}}
							/>
							<div style={{
								background: "#1e2a38", border: "1px solid #334155", borderRadius: 6,
								maxHeight: 280, overflowY: "auto",
							}}>
								{orgsLoading && (
									<div style={{ padding: "12px 14px", fontSize: 13, color: "#64748b" }}>
										Loading…
									</div>
								)}
								{!orgsLoading && filteredOrgs.length === 0 && (
									<div style={{ padding: "12px 14px", fontSize: 13, color: "#64748b" }}>
										No clients found
									</div>
								)}
								{filteredOrgs.map((org) => (
									<div
										key={org.idWebsite}
										onClick={() => selectOrg(org)}
										style={{ padding: "9px 14px", fontSize: 14, color: "#e2e8f0", cursor: "pointer", borderBottom: "1px solid #273345" }}
										onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = "#273345"; }}
										onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = ""; }}
									>
										<span style={{ fontWeight: 500 }}>{org.name}</span>
										<span style={{ marginLeft: 10, fontSize: 12, color: "#64748b" }}>#{org.idWebsite}</span>
									</div>
								))}
							</div>
						</div>
					)}
				</div>
			)}
			{activeWebsite && (
				<MlsIntegrationRender
					getIdWebsite={activeWebsite}
					getMlsData={mlsData}
					getMlsStatusList={mlsStatusList}
				/>
			)}
		</>
	);
}
