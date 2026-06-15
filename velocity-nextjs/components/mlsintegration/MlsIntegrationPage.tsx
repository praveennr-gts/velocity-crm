"use client";

import { useState, useEffect, useRef } from "react";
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

	// Coordinator-only: org autocomplete state
	const [searchText,      setSearchText]      = useState("");
	const [searchResults,   setSearchResults]   = useState<OrgOption[]>([]);
	const [showDropdown,    setShowDropdown]     = useState(false);
	const [selectedWebsite, setSelectedWebsite] = useState<number | null>(null);
	const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	const activeWebsite = isCoord ? selectedWebsite : idWebsite;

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

	const handleSearch = (q: string) => {
		setSearchText(q);
		if (debounceRef.current) clearTimeout(debounceRef.current);
		if (!q.trim()) {
			setSearchResults([]);
			setShowDropdown(false);
			return;
		}
		debounceRef.current = setTimeout(async () => {
			try {
				const res  = await fetch(`/api/mlsintegration/getBrokerWebsites?q=${encodeURIComponent(q)}`);
				const json = await res.json();
				const orgs: OrgOption[] = json.data ?? [];
				setSearchResults(orgs);
				setShowDropdown(orgs.length > 0);
			} catch {
				setSearchResults([]);
				setShowDropdown(false);
			}
		}, 300);
	};

	const selectOrg = (org: OrgOption) => {
		setSearchText(org.name);
		setSelectedWebsite(org.idWebsite);
		setShowDropdown(false);
		setMlsData(EMPTY_MLS);
		setMlsStatusList(EMPTY_STATUS);
	};

	if (!isCoord && !idWebsite) return null;

	return (
		<>
			{isCoord && (
				<div style={{ padding: "16px 24px 0" }}>
					<label style={{ display: "block", fontSize: 13, color: "#94a3b8", marginBottom: 6 }}>
						Select Client
					</label>
					<div style={{ position: "relative", maxWidth: 420 }}>
						<input
							type="text"
							value={searchText}
							onChange={(e) => handleSearch(e.target.value)}
							onFocus={() => { if (searchResults.length) setShowDropdown(true); }}
							onBlur={() => { setTimeout(() => setShowDropdown(false), 200); }}
							placeholder="Search by client name…"
							style={{
								width: "100%", padding: "8px 12px", background: "#1e2a38",
								border: "1px solid #334155", borderRadius: 6,
								color: "#e2e8f0", fontSize: 14, outline: "none", boxSizing: "border-box",
							}}
						/>
						{showDropdown && (
							<div style={{
								position: "absolute", zIndex: 100, top: "calc(100% + 4px)", left: 0, right: 0,
								background: "#1e2a38", border: "1px solid #334155",
								borderRadius: 6, boxShadow: "0 4px 12px rgba(0,0,0,.4)",
								maxHeight: 240, overflowY: "auto",
							}}>
								{searchResults.map((org) => (
									<div
										key={org.idWebsite}
										onMouseDown={() => selectOrg(org)}
										style={{ padding: "9px 14px", fontSize: 14, color: "#e2e8f0", cursor: "pointer" }}
										onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = "#273345"; }}
										onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = ""; }}
									>
										{org.name}
									</div>
								))}
							</div>
						)}
					</div>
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
