"use client";

import { useState, useEffect } from "react";
import { useAppSelector } from "@/store/hooks";
import { useAuth, useHasPermission } from "@/store/crm-auth";
import MlsIntegrationRender from "./render";
import { IMyMLSList } from "@/interfaces/components/MlsIntegration/IGetMLSByWebsiteId";
import { IGetMlsStatusList } from "@/interfaces/components/MlsIntegration/IGetMlsStatusList";

const EMPTY_MLS    = [] as unknown as IMyMLSList;
const EMPTY_STATUS = [] as unknown as IGetMlsStatusList;

export default function MlsIntegrationPage() {
	const userDetail = useAppSelector((s: any) => s.userDetail);
	const platformRole    = useAuth((s) => s.user?.platformRole);
	const hasMlsPermission = useHasPermission("manage-mls-action-button");
	const idWebsite       = userDetail?.user?.IdWebsite;
	const isCoord         = hasMlsPermission || platformRole === "mls_coordinator";

	const [mlsData,       setMlsData]       = useState<IMyMLSList>(EMPTY_MLS);
	const [mlsStatusList, setMlsStatusList] = useState<IGetMlsStatusList>(EMPTY_STATUS);

	// Status list is global — fetch it for all roles on mount.
	useEffect(() => {
		fetch("/api/mlsintegration/getMlsStatusList")
			.then((r) => r.json())
			.then((result) => setMlsStatusList(result?.data ?? EMPTY_STATUS))
			.catch(() => setMlsStatusList(EMPTY_STATUS));
	}, []);

	// For regular users, pre-fetch MLS data once idWebsite is known.
	// For coordinators, mlstable handles its own fetching after client selection.
	useEffect(() => {
		if (!idWebsite || isCoord) return;

		fetch("/api/mlsintegration/getMlsByWebsiteId", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ idWebsite }),
		})
			.then((r) => r.json())
			.then((result) => {
				const raw = result?.data;
				setMlsData(Array.isArray(raw) ? raw : (raw?.mlsData ?? raw ?? []));
			})
			.catch(() => setMlsData(EMPTY_MLS));
	}, [idWebsite, isCoord]);

	// Regular users without a website — nothing to show
	if (!isCoord && !idWebsite) return null;

	return (
		<MlsIntegrationRender
			getIdWebsite={idWebsite ?? 0}
			getMlsData={mlsData}
			getMlsStatusList={mlsStatusList}
		/>
	);
}
