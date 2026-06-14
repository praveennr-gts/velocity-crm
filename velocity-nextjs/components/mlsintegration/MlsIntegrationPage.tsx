"use client";

import { useState, useEffect } from "react";
import { useAppSelector } from "@/store/hooks";
import MlsIntegrationRender from "./render";
import { IMyMLSList } from "@/interfaces/components/MlsIntegration/IGetMLSByWebsiteId";
import { IGetMlsStatusList } from "@/interfaces/components/MlsIntegration/IGetMlsStatusList";

const EMPTY_MLS    = [] as unknown as IMyMLSList;
const EMPTY_STATUS = [] as unknown as IGetMlsStatusList;

export default function MlsIntegrationPage() {
	const userDetail = useAppSelector((s: any) => s.userDetail);
	const idWebsite  = userDetail?.user?.IdWebsite;

	const [mlsData,       setMlsData]       = useState<IMyMLSList>(EMPTY_MLS);
	const [mlsStatusList, setMlsStatusList] = useState<IGetMlsStatusList>(EMPTY_STATUS);

	useEffect(() => {
		if (!idWebsite) return;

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

		fetch("/api/mlsintegration/getMlsStatusList")
			.then((r) => r.json())
			.then((result) => setMlsStatusList(result?.data ?? EMPTY_STATUS))
			.catch(() => setMlsStatusList(EMPTY_STATUS));
	}, [idWebsite]);

	if (!idWebsite) return null;

	return (
		<MlsIntegrationRender
			getIdWebsite={idWebsite}
			getMlsData={mlsData}
			getMlsStatusList={mlsStatusList}
		/>
	);
}
