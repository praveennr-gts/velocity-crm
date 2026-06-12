import { IGetBWSTrialInfo } from "@/interfaces/components/MlsIntegration/IGetBWSTrialInfo";
import { MlsIntegrationHandle } from "@/types/BackEndActions";

export const MlsIntegrationHandlerGetBWSTrialInfo = async (
	token: string | null
): Promise<IGetBWSTrialInfo | null> => {

	try {
		const formDataBWSTrialInfo = new FormData();
		const actionParams = {};

		formDataBWSTrialInfo.append("action", MlsIntegrationHandle.GetBWSTrialInfo);
		formDataBWSTrialInfo.append("params", JSON.stringify(actionParams));

		const getBWSTrialInfo = await fetch(
			`${process.env.CRM_BE_ENDPOINT}${process.env.CRM_BE_ROUTE_BROKERWEBSITEMANAGEMENT_HANDLER}`,
			{
				method: "POST",
				body: formDataBWSTrialInfo,
				headers: {
					"Cookie": `FedAuth=${token}`
				}
			}
		);

		const responseGetBWSTrialRaw = await getBWSTrialInfo.text();

		const responseGetBWSTrialInfo: IGetBWSTrialInfo = JSON.parse(responseGetBWSTrialRaw);

		return responseGetBWSTrialInfo;
	}
	catch (error) {
		console.log("MlsIntegrationHandleGetBWSTrialInfo error: ", error);
		return null;
	}

};
