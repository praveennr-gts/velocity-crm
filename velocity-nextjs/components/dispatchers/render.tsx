"use client";

import { useEffect } from "react";
import { useAppStore } from "@/store/hooks";

import { TrialInfo } from "@/interfaces/components/MlsIntegration/IGetBWSTrialInfo";
import { myMLSData } from "@/interfaces/components/MlsIntegration/IGetMLSByWebsiteId";
import { IGetLastPublishDate } from "@/interfaces/components/BrokerWebsiteManagement/IGetLastPublishDate";

import {
	setTrialData, clearTrialData
} from "@/store/slices/MlsIntegration/GetBWSTrialState";
import {
	setLastPublishDate, clearLastPublishDate
} from "@/store/slices/BrokerWebsite/GetLastPublishDateState";

import { getLastUpdatedInfo } from "@/src/utils/client-side";

const globalDispatchers = ({
	idWebsite,
	bwsTrialInfo,
	getMlsData,
	purchaseButtonData,
	lastPublishData
} : {
	idWebsite: any,
	bwsTrialInfo: TrialInfo,
	getMlsData: myMLSData[],
	purchaseButtonData: any,
	lastPublishData: IGetLastPublishDate | any
}) => {

	const store = useAppStore();
	const lastUpdatedInfo = getLastUpdatedInfo();

	useEffect(() => {
		const fetchData = async () => {
			if (bwsTrialInfo) {
				store.dispatch(setTrialData(bwsTrialInfo));
			}
			else {
				store.dispatch(clearTrialData());
			}

			if (getMlsData) {
				automateMLSApprovalBasedOnPurchase();
			}

			if (lastPublishData) {
				if (purchaseButtonData?.Status && lastPublishData?.Status) {
					store.dispatch(setLastPublishDate(lastPublishData));
				}
			}
			else {
				store.dispatch(clearLastPublishDate());
			}
		};

		fetchData()
			.catch(console.error);

	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [store, bwsTrialInfo, getMlsData]);

	const automateMLSApprovalBasedOnPurchase = async() => {

		if (getMlsData && getMlsData?.length > 0) {
			const getIdMls = getMlsData[0].IdMls;

			if (!bwsTrialInfo?.IsPaymentCompleted && getMlsData[0].MLSApproval === "Pending Approval") {
				const requestPayload = {
					idWebsite: idWebsite,
					idMls: getIdMls,
					idStatus: 1,
					aggrementDocumentUrl: "",
					dataToSend: {
						meta: lastUpdatedInfo
					}
				};

				updateMLSApprovalStatus(requestPayload);
			}

			// TODO: The below condition needs to be added after purchase of BWDS
			if (bwsTrialInfo?.IsPaymentCompleted) {
				for (let i = 0; i < getMlsData.length; i++) {
					if (getMlsData[i].MLSApproval === "Upon Purchase") {
						const requestPayload = {
							idWebsite: idWebsite,
							idMls: getMlsData[i].IdMls,
							idStatus: 3,
							aggrementDocumentUrl: "",
							dataToSend: {
								meta: lastUpdatedInfo
							}
						};

						updateMLSApprovalStatus(requestPayload);
					}
				}
			}
		}
	};

	const updateMLSApprovalStatus = async (requestPayload: any) => {
		try {
			const response = await fetch(
				"/api/mlsintegration/updateMLSApprovalStatus",
				{
					method: "PUT",
					headers: {
						"Content-Type": "application/json"
					},
					body: JSON.stringify(requestPayload)
				});

			if (!response.ok) {
				console.error("Failed to update MLS Approval Status");
			}
		}
		catch (error) {
			console.error("Error updating MLS Approval Status:", error);
		}
	};

	return (
		<></>
	);
};

export default globalDispatchers;
