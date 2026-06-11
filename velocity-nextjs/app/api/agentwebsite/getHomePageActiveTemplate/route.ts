import {
	NextRequest, NextResponse
} from "next/server";

import { IGetHomePageActiveTemplate } from "@/interfaces/components/AgentWebsite/IGetHomePageActiveTemplate";
import { AgentWebsiteManagementHandle } from "@/types/BackEndActions";

export async function POST(req: NextRequest) {

	try {
		const body = await req.json();

			return NextResponse.json({
				success: false
			}, {
				status: 401
			});
		}

		const formDataActiveTemplate = new FormData();

		formDataActiveTemplate.append("action", AgentWebsiteManagementHandle.GetHomePageActiveTemplate);
		formDataActiveTemplate.append("params", JSON.stringify(body));

		const responseBE = await fetch(
			`${process.env.CRM_BE_ENDPOINT}${process.env.CRM_BE_ROUTE_BROKER_AGENTWEBSITE_HANDLER}`,
			{
				method: "POST",
				body: formDataActiveTemplate,
				}
		);

		if (responseBE.ok) {
			const responseData: IGetHomePageActiveTemplate = await responseBE.json();

			return NextResponse.json({
				success: true,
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
		console.log("API Get HomePageActiveTemplate error: ", error);
		return NextResponse.json({
			success: false,
			error: error
		}, {
			status: 500
		});
	}
}
