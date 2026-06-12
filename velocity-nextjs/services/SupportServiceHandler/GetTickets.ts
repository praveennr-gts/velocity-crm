import { IGetTickets } from "@/interfaces/components/SupportService/IGetTickets";
import { SupportServiceHandle } from "@/types/BackEndActions";

export const SupportServiceHandlerGetTickets = async (
	token: string | null,
	Start: number,
	Count: number,
	SortColumn: string,
	SortMode: string,
	SearchKey: string,
	GTSAssignee: string,
	TicketStatus: string
): Promise<IGetTickets | null> => {

	try {
		const formDataGetTickets = new FormData();
		const actionParams = {
			"Start": Start,
			"Count": Count,
			"SortColumn": SortColumn,
			"SortMode": SortMode,
			"SearchKey": SearchKey,
			"GTSAssignee": GTSAssignee,
			"TicketStatus": TicketStatus
		};

		formDataGetTickets.append("action", SupportServiceHandle.GetTickets);
		formDataGetTickets.append("params", JSON.stringify(actionParams));

		const getTickets = await fetch(
			`${process.env.CRM_BE_ENDPOINT}${process.env.CRM_BE_ROUTE_SUPPORTSERVICE_HANDLER}`,
			{
				method: "POST",
				body: formDataGetTickets,
				headers: {
					"Cookie": `FedAuth=${token}`
				}
			}
		);

		const responseGetTicketsRaw = await getTickets.text();

		const responseGetTickets: IGetTickets = JSON.parse(responseGetTicketsRaw);

		return responseGetTickets;
	}
	catch (error) {
		console.log("SupportServiceHandlerGetTickets error: ", error);
		return null;
	}

};
