import { IGetSupportMembers } from "@/interfaces/components/SupportService/IGetSupportMembers";
import { SupportServiceHandle } from "@/types/BackEndActions";

export const SupportServiceHandlerGetSupportMembers = async (
	token: string | null
): Promise<IGetSupportMembers | null> => {

	try {
		const formDataSupportMembers = new FormData();
		const actionParams = {};

		formDataSupportMembers.append("action", SupportServiceHandle.GetSupportMembers);
		formDataSupportMembers.append("params", JSON.stringify(actionParams));

		const getSupportMembers = await fetch(
			`${process.env.CRM_BE_ENDPOINT}${process.env.CRM_BE_ROUTE_SUPPORTSERVICE_HANDLER}`,
			{
				method: "POST",
				body: formDataSupportMembers,
				headers: {
					"Cookie": `FedAuth=${token}`
				}
			}
		);

		const responseSupportMembersRaw = await getSupportMembers.text();

		const responseSupportMembers: IGetSupportMembers = JSON.parse(responseSupportMembersRaw);

		return responseSupportMembers;
	}
	catch (error) {
		console.log("SupportServiceHandlerGetSupportMembers error: ", error);
		return null;
	}

};
