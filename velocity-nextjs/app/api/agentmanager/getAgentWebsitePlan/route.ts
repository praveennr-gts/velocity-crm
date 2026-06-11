import {
	NextRequest, NextResponse
} from "next/server";

import { AgentWebsiteManagementHandle } from "@/types/BackEndActions";
import { IGetAgentWebsitePlan } from "@/interfaces/components/AgentManager/IGetAgentWebsitePlan";

export async function POST(req: NextRequest) {

	try {
		const requestBody = await req.json();

			return NextResponse.json({
				success: false
			}, {
				status: 401
			});
		}

		const formDataGetAgWPlan = new FormData();

		formDataGetAgWPlan.append("action", AgentWebsiteManagementHandle.GetAgentWebsitePlan);
		formDataGetAgWPlan.append("params", JSON.stringify(requestBody));

		const responseBE = await fetch(
			`${process.env.CRM_BE_ENDPOINT}${process.env.CRM_BE_ROUTE_BROKER_AGENTWEBSITE_HANDLER}`,
			{
				method: "POST",
				body: formDataGetAgWPlan,
				}
		);

		if (responseBE.ok) {
			const responseData: IGetAgentWebsitePlan = await responseBE.json();

			return NextResponse.json({
				data: responseData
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
		console.log("API GetAgentWebsitePlan error: ", error);
		return NextResponse.json({
			success: false,
			error: error
		}, {
			status: 500
		});
	}
}
