import {
	NextRequest, NextResponse
} from "next/server";

import { IUpdateAgentStatus } from "@/interfaces/components/AgentManager/IUpdateAgentStatus";

export async function PUT(req: NextRequest) {

	try {

		const requestBody = await req.json();

		if (!requestBody.idWebsite && !requestBody.idAgent && !requestBody.dataToSend) {
			return NextResponse.json({
				success: false,
				error: "body parameters are required"
			}, {
				status: 400
			});
		}

		const responseBE = await fetch(
			`${process.env.ADMIN_API_ENDPOINT}/api/Agents/status?idWebsite=${requestBody.idWebsite}&IdAgent=${requestBody.idAgent}`,
			{
				method: "PUT",
				headers: {
					"Content-Type": "application/json"
				},
				body: JSON.stringify(requestBody.dataToSend)
			}
		);

		if (responseBE.ok) {

			const responseData: IUpdateAgentStatus = await responseBE.json();
			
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
		console.log("API AgentManager Update Agent Status error: ", error);
		return NextResponse.json({
			success: false,
			error: error
		}, {
			status: 500
		});
	}
}
