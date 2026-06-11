import {
	NextRequest, NextResponse
} from "next/server";

import { MlsIntegrationHandle } from "@/types/BackEndActions";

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

		const formDataSaveMLSToDB = new FormData();

		formDataSaveMLSToDB.append("action", MlsIntegrationHandle.SaveMLSToDB);
		formDataSaveMLSToDB.append("params", JSON.stringify(body));

		const responseBE = await fetch(
			`${process.env.CRM_BE_ENDPOINT}${process.env.CRM_BE_ROUTE_MLS_HANDLER}`,
			{
				method: "POST",
				body: formDataSaveMLSToDB,
				}
		);

		if (responseBE.ok) {
			const responseData = await responseBE.json();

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
		console.log("API MlsIntegration SaveMLSToDB error: ", error);
		return NextResponse.json({
			success: false,
			error: error
		}, {
			status: 500
		});
	}
}
