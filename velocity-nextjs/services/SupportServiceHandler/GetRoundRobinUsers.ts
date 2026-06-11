import { IGetRoundRobinUsers } from "@/interfaces/components/SupportService/IGetRoundRobinUsers";
import { SupportServiceHandle } from "@/types/BackEndActions";

export const SupportServiceHandlerGetRoundRobinUsers = async (
	token: string | null
): Promise<IGetRoundRobinUsers | null> => {

	try {
		const formDataRoundRobinUsers = new FormData();
		const actionParams = {};

		formDataRoundRobinUsers.append("action", SupportServiceHandle.GetRoundRobinUsers);
		formDataRoundRobinUsers.append("params", JSON.stringify(actionParams));

		const getRoundRobinUsers = await fetch(
			`${process.env.CRM_BE_ENDPOINT}${process.env.CRM_BE_ROUTE_SUPPORTSERVICE_HANDLER}`,
			{
				method: "POST",
				body: formDataRoundRobinUsers,
				headers: {
					"Cookie": `FedAuth=${token}`
				}
			}
		);

		const responseRoundRobinUsersRaw = await getRoundRobinUsers.text();

		const responseRoundRobinUsers: IGetRoundRobinUsers = JSON.parse(responseRoundRobinUsersRaw);

		return responseRoundRobinUsers;
	}
	catch (error) {
		console.log("SupportServiceHandlerGetRoundRobinUsers error: ", error);
		return null;
	}

};
