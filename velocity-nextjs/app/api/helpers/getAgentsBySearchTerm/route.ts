
import {
	NextRequest,
	NextResponse
} from "next/server";
import { UserHandle } from "@/types/BackEndActions";
import {
	IAgent, IGetAgentsBySearchTerm 
} from "@/interfaces/global/IGetAgentsBySearchTerm";

export async function POST(req: NextRequest) {

	try {
		// TODO: in future maybe we can cache this one to REDIS side

		// Parse the body explicitly
		const body = await req.json();

		// get FedAuth cookie from the request

			return NextResponse.json({
				success: false
			}, {
				status: 401
			});
		}

		const includeAgentsWithoutUserAccounts = body?.includeAgentsWithoutUserAccounts || true;
		const searchTerm = body?.searchTerm;

		if (!searchTerm) {
			return NextResponse.json({
				success: false,
				error: "Invalid input"
			}, {
				status: 400
			});
		}

		const formDataUserContext = new FormData();
		const actionParams = {
			"searchTerm": searchTerm,
			"includeAgentsWithoutUserAccounts": includeAgentsWithoutUserAccounts
		};
		formDataUserContext.append("action", UserHandle.GetAgentsBySearchTerm);
		formDataUserContext.append("params", JSON.stringify(actionParams));

		const responseBE = await fetch(
			`${process.env.CRM_BE_ENDPOINT}${process.env.CRM_BE_ROUTE_USER_HANDLER}`,
			{
				method: "POST",
				body: formDataUserContext,
				}
		);

		if (responseBE.ok) {

			const responseData: IGetAgentsBySearchTerm = await responseBE.json();
			
			const agentsList: IAgent[] = responseData?.Data?.agents;

			return NextResponse.json({
				success: true,
				agents: agentsList
			});
		}
		else {
			return NextResponse.json({
				success: false
			}, {
				status: 500
			});
		}
	}
	catch (error) {
		console.log("Helpers/getAgentsBySearchTerm error: ", error);
		return NextResponse.json({
			success: false,
			error: error
		}, {
			status: 500
		});
	}
}
