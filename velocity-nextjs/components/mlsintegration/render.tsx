"use client";

import {
	useState, useEffect
} from "react";

import {
	useAppSelector
} from "@/store/hooks";
import { useAuth } from "@/store/crm-auth";

import { Data as IContextData } from "@/interfaces/global/IUserContext";
import { IMyMLSList } from "@/interfaces/components/MlsIntegration/IGetMLSByWebsiteId";
import { IGetMlsStatusList } from "@/interfaces/components/MlsIntegration/IGetMlsStatusList";

import { isUserAuthorized } from "@/misc/helpers/Helper.UserAccess";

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

	const userContextState = useAppSelector(state => state.userContext) as IContextData;
	const platformRole = useAuth((s) => s.user?.platformRole);

	const [curIdWebsite, setCurIdWebsite] = useState<any>(getIdWebsite);
	const [selectedMlsId, setSelectedMlsId] = useState("");
	const [selectedMlsName, setSelectedMlsName] = useState("");

	const checkUserPermission = ((permissionKey: string): boolean => permissionKey === "" ? true : isUserAuthorized(userContextState, permissionKey));
	const isMlsCoOrdinator = checkUserPermission("manage-mls-action-button") || platformRole === "mls_coordinator";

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

	return (
		<section>
			<div className="flex w-full flex-row items-center justify-between p-5 bg-DarkNavyBlue">
				<h3 className="text-white font-bold text-sm capitalize">
					MLS Integration
				</h3>

				<h3 className="text-white font-bold text-sm capitalize">
					Link MLS & Office ID
				</h3>
			</div>

			<div className="flex space-x-0">
				<div className="border-r border-[#ccc] w-1/2 px-3.5 pb-12">
					<MLSTableView 
						getIdWebsite={curIdWebsite}
						getMlsStatusList={getMlsStatusList}
						isMlsCoOrdinator={isMlsCoOrdinator}
						getSelectedMls={(idWebsite: any, idMls: any, mlsName: any) => handleSelectedMls(idWebsite, idMls, mlsName)}
					/>
				</div>
				<div className="w-1/2 pb-12">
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
