import {
	NextRequest, NextResponse
} from "next/server";

import { IAgentManager } from "@/interfaces/components/AgentManager/IAgentManager";

export async function POST(req: NextRequest) {

	try {

		const requestBody = await req.json();

		if (!requestBody.IdWebsite) {
			return NextResponse.json({
				success: false,
				error: "body parameters are required"
			}, {
				status: 400
			});
		}

		const queryString = "idWebsite=" + requestBody.IdWebsite + "&SearchTerm=" + requestBody.SearchTerm + "&SearchValue=" + requestBody.SearchValue + "&SortBy=" + requestBody.SortBy + "&SortOrder=" + requestBody.SortOrder + "&PageNumber=" + requestBody.PageNumber + "&PageSize=" + requestBody.PageSize + "&ShowAll=" + requestBody.ShowAll;

		const responseBE = await fetch(
			`${process.env.ADMIN_API_ENDPOINT}/api/Agents/Search?`+ queryString,
		);

		if (responseBE.ok) {

			const responseData: IAgentManager = await responseBE.json();
			
			return NextResponse.json({
				success: true,
				data: responseData
			});
		}
		else {
			const errorResponse = await responseBE.json();
			return NextResponse.json({
				success: false,
				error: errorResponse
			}, {
				status: responseBE.status
			});
		}
	}
	catch (error) {
		console.log("API AgentManager GetAgentsBySearch error: ", error);
		return NextResponse.json({
			success: false,
			error: error
		}, {
			status: 500
		});
	}
}
