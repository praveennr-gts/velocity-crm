import {
	NextRequest, NextResponse
} from "next/server";

import { MlsIntegrationHandle } from "@/types/BackEndActions";

export async function POST(req: NextRequest) {

	try {
		// TODO: in future maybe we can cache this one to REDIS side

		// Parse the body explicitly
		const requestBody = await req.json();

		// get FedAuth cookie from the request

			return NextResponse.json({
				success: false
			}, {
				status: 401
			});
		}

		let actionHandler = "";
		if (requestBody.action === "AddOffice") {
			actionHandler = MlsIntegrationHandle.AddOfficeToDB;
		}
		else if (requestBody.action === "DeleteOffice") {
			actionHandler = MlsIntegrationHandle.DeleteOfficeFromDB;
		}

		const formDataDeleteOfficeFromDB= new FormData();

		formDataDeleteOfficeFromDB.append("action", actionHandler);
		formDataDeleteOfficeFromDB.append("params", JSON.stringify(requestBody.dataToSend));

		const responseBE = await fetch(
			`${process.env.CRM_BE_ENDPOINT}${process.env.CRM_BE_ROUTE_MLS_HANDLER}`,
			{
				method: "POST",
				body: formDataDeleteOfficeFromDB,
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
