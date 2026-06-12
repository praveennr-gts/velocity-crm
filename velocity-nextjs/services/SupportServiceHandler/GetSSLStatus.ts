import { IGetSSLStatus } from "@/interfaces/components/SupportService/IGetSSLStatus";
import { SupportServiceHandle } from "@/types/BackEndActions";

export const SupportServiceHandlerGetSSLStatus = async (
	token: string | null
): Promise<IGetSSLStatus | null> => {

	try {
		const formDataSSLStatus = new FormData();
		const actionParams = {};

		formDataSSLStatus.append("action", SupportServiceHandle.GetSSLStatus);
		formDataSSLStatus.append("params", JSON.stringify(actionParams));

		const getSupportMembers = await fetch(
			// `${process.env.CRM_BE_ENDPOINT}${process.env.CRM_BE_ROUTE_CONFIGURATION_HANDLER}`,
			`${process.env.CRM_BE_ENDPOINT}/ajax/configurationhandler.ashx`,
			{
				method: "POST",
				body: formDataSSLStatus,
				headers: {
					"Cookie": `FedAuth=${token}`
				}
			}
		);

		const responseSSLStatusRaw = await getSupportMembers.text();

		const responseSSLStatusList: IGetSSLStatus = JSON.parse(responseSSLStatusRaw);

		return responseSSLStatusList;
	}
	catch (error) {
		console.log("SupportServiceHandlerGetSSLStatus error: ", error);
		return null;
	}

};
