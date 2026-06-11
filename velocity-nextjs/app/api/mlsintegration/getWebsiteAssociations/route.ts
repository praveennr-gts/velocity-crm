import {
	NextRequest, NextResponse
} from "next/server";

import { IGetWebsiteAssociations } from "@/interfaces/components/MlsIntegration/IGetWebsiteAssociations";

export async function POST(req: NextRequest) {

	try {
		// TODO: in future maybe we can cache this one to REDIS side

		// Parse the body explicitly
		const requestBody = await req.json();

		if (!requestBody.IdApprovalStatus) {
			return NextResponse.json({
				success: false,
				error: "body parameters are required"
			}, {
				status: 400
			});
		}

		let queryString = "IdApprovalStatus="+ `${requestBody.IdApprovalStatus}` + "&SortBy=" + `${requestBody.SortBy}` + "&SortOrder=" + `${requestBody.SortOrder}` + "&PageNumber=" + `${requestBody.PageNumber}` + "&PageSize=" + `${requestBody.PageSize}`;

		if (requestBody?.IdWebsite && requestBody?.IdWebsite !== null) {
			queryString += "&IdWebsite=" + `${requestBody.IdWebsite}`;
		}

		if (requestBody?.MLSName && requestBody?.MLSName !== null) {
			queryString += "&MLSName=" + `${requestBody.MLSName}`;
		}

		const responseBE = await fetch(
			`${process.env.ADMIN_API_ENDPOINT}/api/MLS/GetWebsiteAssociations?`+ queryString,
		);

		if (responseBE.ok) {

			const responseData: IGetWebsiteAssociations = await responseBE.json();
			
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
		console.log("API MlsIntegration GetWebsiteAssociations error: ", error);
		return NextResponse.json({
			success: false,
			error: error
		}, {
			status: 500
		});
	}
}
