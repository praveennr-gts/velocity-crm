import {
	NextRequest, NextResponse
} from "next/server";

import { BrokerageHandle } from "@/types/BackEndActions";
import { ILoginAsAgent } from "@/interfaces/components/AgentManager/ILoginAsAgent";

export async function POST(req: NextRequest) {

	try {
		const body = await req.json();

			return NextResponse.json({
				success: false
			}, {
				status: 401
			});
		}

		const formDataLoginAsAgent = new FormData();

		formDataLoginAsAgent.append("action", BrokerageHandle.LoginAsAgent);
		formDataLoginAsAgent.append("params", JSON.stringify(body));

		const responseBE = await fetch(
			`${process.env.CRM_BE_ENDPOINT}${process.env.CRM_BE_ROUTE_BROKER_USER_HANDLER}`,
			{
				method: "POST",
				body: formDataLoginAsAgent,
				}
		);

		if (responseBE.ok) {
			const responseData: ILoginAsAgent = await responseBE.json();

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
		console.log("API Login As Agent error: ", error);
		return NextResponse.json({
			success: false,
			error: error
		}, {
			status: 500
		});
	}
}
