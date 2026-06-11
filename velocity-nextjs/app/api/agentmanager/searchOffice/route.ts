import {
	NextRequest, NextResponse
} from "next/server";

import { ISearchOffice } from "@/interfaces/components/OfficeManager/ISearchOffice";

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

		const queryString = "idWebsite=" + requestBody.IdWebsite + "&SearchValue=" + requestBody.SearchValue + "&ReturnFields=name,address&ShowAll=true";

		const responseBE = await fetch(
			`${process.env.ADMIN_API_ENDPOINT}/api/Office/Search?`+ queryString,
		);

		if (responseBE.ok) {

			const responseData: ISearchOffice = await responseBE.json();
			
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
		console.log("API AgentManager Search Office error: ", error);
		return NextResponse.json({
			success: false,
			error: error
		}, {
			status: 500
		});
	}
}
