import {
	NextRequest, NextResponse
} from "next/server";

import { IGetAgent } from "@/interfaces/components/AgentManager/IGetAgent";

export async function POST(req: NextRequest) {

	try {

		const requestBody = await req.json();

		if (!requestBody.IdWebsite && !requestBody.IdAgent) {
			return NextResponse.json({
				success: false,
				error: "body parameters are required"
			}, {
				status: 400
			});
		}

		const queryString = "IdWebsite=" + requestBody.IdWebsite + "&IdAgent=" + requestBody.IdAgent;

		const responseBE = await fetch(
			`${process.env.ADMIN_API_ENDPOINT}/api/Agents?`+ queryString,
		);

		if (responseBE.ok) {

			const responseData: IGetAgent = await responseBE.json();
			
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
		console.log("API Agent Manager Get Agent error: ", error);
		return NextResponse.json({
			success: false,
			error: error
		}, {
			status: 500
		});
	}
}
