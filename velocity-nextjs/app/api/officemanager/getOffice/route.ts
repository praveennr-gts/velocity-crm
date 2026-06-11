import {
	NextRequest, NextResponse
} from "next/server";

import { IGetOffice } from "@/interfaces/components/OfficeManager/IGetOffice";

export async function POST(req: NextRequest) {

	try {

		const requestBody = await req.json();

		if (!requestBody.IdWebsite && !requestBody.IdOffice) {
			return NextResponse.json({
				success: false,
				error: "body parameters are required"
			}, {
				status: 400
			});
		}

		const queryString = "IdWebsite=" + requestBody.IdWebsite + "&IdOffice=" + requestBody.IdOffice;

		const responseBE = await fetch(
			`${process.env.ADMIN_API_ENDPOINT}/api/Office?`+ queryString,
		);

		if (responseBE.ok) {

			const responseData: IGetOffice = await responseBE.json();
			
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
		console.log("API OfficeManager Get Office error: ", error);
		return NextResponse.json({
			success: false,
			error: error
		}, {
			status: 500
		});
	}
}
