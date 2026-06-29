"use client";

import {
	useState, useEffect
} from "react";

import { useAuth, useHasPermission } from "@/store/crm-auth";

import { IMyMLSList } from "@/interfaces/components/MlsIntegration/IGetMLSByWebsiteId";
import { IGetMlsStatusList } from "@/interfaces/components/MlsIntegration/IGetMlsStatusList";

import MLSTableView from "./templates/mlstable";
import MLSOfficeTableView from "./templates/mlsofficetable";

export default function MlsIntegrationRender ({
	getIdWebsite,
	getMlsData,
	getMlsStatusList
}: {
	getIdWebsite: any,
	getMlsData: IMyMLSList,
	getMlsStatusList: IGetMlsStatusList
}) {

	const platformRole = useAuth((s) => s.user?.platformRole);
	const hasMlsPermission = useHasPermission("manage-mls-action-button");

	const [curIdWebsite, setCurIdWebsite] = useState<any>(getIdWebsite);
	const [selectedMlsId, setSelectedMlsId] = useState("");
	const [selectedMlsName, setSelectedMlsName] = useState("");

	const isMlsCoOrdinator = hasMlsPermission || platformRole === "mls_coordinator";

	useEffect(() => {
		if (sessionStorage.getItem("idWebsite") !== null) {
			const curIdWebsite = sessionStorage.getItem("idWebsite");
			setCurIdWebsite(curIdWebsite);
		}
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	// Keep curIdWebsite in sync if prop changes after mount (Redux async load).
	useEffect(() => {
		if (getIdWebsite) setCurIdWebsite(getIdWebsite);
	}, [getIdWebsite]);

	// Set default MLS selection once data arrives (async fetch in parent).
	// Guarded so a subsequent data refresh doesn't override the user's selection.
	useEffect(() => {
		if (!isMlsCoOrdinator && !selectedMlsId) {
			getDefaultMlsData(getMlsData);
		}
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [getMlsData]);

	const getDefaultMlsData = (getMlsData: any) => {
		if (getMlsData.length > 0) {
			setSelectedMlsId(getMlsData[0].IdMls);
			setSelectedMlsName(getMlsData[0].Name);
		}
		else {
			setSelectedMlsId("");
			setSelectedMlsName("");
		}
	};

	const handleSelectedMls = (idWebsite: any, idMls: any, mlsName: any) => {
		setCurIdWebsite(idWebsite);
		setSelectedMlsId(idMls);
		setSelectedMlsName(mlsName);
	};

	const today = new Date().toLocaleDateString("en-US", {
		weekday: "long", month: "long", day: "numeric", year: "numeric",
	});

	return (
		<section style={{ display: "flex", flexDirection: "column", height: "100%", overflow: "hidden" }}>
			<div className="ptb">
				<h1>MLS Integration</h1>
				<div style={{ fontSize: 12, color: "rgba(255,255,255,.55)", letterSpacing: ".4px" }}>{today}</div>
			</div>

			<div style={{ display: "flex", flex: 1, minHeight: 0, overflow: "hidden" }}>
				<div style={{ display: "flex", flexDirection: "column", width: "50%", minWidth: 0, borderRight: "1px solid #d5d9e2", overflow: "hidden" }}>
					<MLSTableView
						getIdWebsite={curIdWebsite}
						getMlsStatusList={getMlsStatusList}
						isMlsCoOrdinator={isMlsCoOrdinator}
						getSelectedMls={(idWebsite: any, idMls: any, mlsName: any) => handleSelectedMls(idWebsite, idMls, mlsName)}
					/>
				</div>
				<div style={{ display: "flex", flexDirection: "column", width: "50%", minWidth: 0, overflow: "hidden" }}>
					<MLSOfficeTableView
						curIdWebsite={curIdWebsite}
						selectedMlsId={selectedMlsId}
						selectedMlsName={selectedMlsName}
						isMlsCoOrdinator={isMlsCoOrdinator}
					/>
				</div>
			</div>
		</section>
	);
}
