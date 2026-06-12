import { IGetTicketsConfiguration } from "@/interfaces/components/SupportService/IGetTicketsConfiguration";
import { SupportServiceHandle } from "@/types/BackEndActions";

export const SupportServiceHandlerGetTicketsConfiguration = async (
	token: string | null
): Promise<IGetTicketsConfiguration | null> => {

	try {
		const formDataTicketsConfiguration = new FormData();
		const actionParams = {};

		formDataTicketsConfiguration.append("action", SupportServiceHandle.GetTicketsConfiguration);
		formDataTicketsConfiguration.append("params", JSON.stringify(actionParams));

		// console.log("process.env", process.env);
		const ticketsConfiguration = await fetch(
			`${process.env.CRM_BE_ENDPOINT}${process.env.CRM_BE_ROUTE_SUPPORTSERVICE_HANDLER}`,
			{
				method: "POST",
				body: formDataTicketsConfiguration,
				headers: { 
					"Cookie": `FedAuth=${token}`
				}
			}
		);

		// console.log("ticketsConfiguration=", ticketsConfiguration);

		const responseTicketsConfigurationRaw = await ticketsConfiguration.text();

		const responseTicketsConfiguration: IGetTicketsConfiguration = JSON.parse(responseTicketsConfigurationRaw);

		return responseTicketsConfiguration;
	}
	catch (error) {
		console.log("SupportServiceHandlerGetTicketsConfiguration error: ", error);
		return null;
	}

};
