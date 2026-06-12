import { IAgentManager } from "@/interfaces/components/AgentManager/IAgentManager";

export const AgentManagerHandlerGetAgentsBySearch = async (
	idWebsite: number | undefined,
	SearchTerm: string,
	SearchValue: string,
	SortBy: string,
	SortOrder: string,
	PageNumber: number,
	PageSize: number
): Promise<IAgentManager | null> => {

	try {
		const queryString = "idWebsite=" + idWebsite + "&SearchTerm=" + SearchTerm + "&SearchValue=" + SearchValue + "&SortBy=" + SortBy + "&SortOrder=" + SortOrder + "&PageNumber=" + PageNumber + "&PageSize=" + PageSize;

		const response = await fetch(
			`${process.env.ADMIN_API_ENDPOINT}/api/Agents/Search?`+ queryString);

		const responseRaw = await response.text();

		const agentsResponse: IAgentManager = JSON.parse(responseRaw);

		return agentsResponse;
	}
	catch (error) {
		console.log("AgentManagerHandlerGetAgentsBySearch error: ", error);
		return null;
	}
};
