/* 
    After purchase of Broker Website Design Studio, we need to call this api and redux state update is necessary
*/
import {
	NextRequest, NextResponse
} from "next/server";

import { MlsIntegrationHandle } from "@/types/BackEndActions";
import {
	IGetBWSTrialInfo, TrialInfo
} from "@/interfaces/components/MlsIntegration/IGetBWSTrialInfo";

export async function POST(req: NextRequest) {

	try {

		// get FedAuth cookie from the request

			return NextResponse.json({
				success: false
			}, {
				status: 401
			});
		}

		// const bodyRequest = await req.json();

		//const idTicket = bodyRequest?.IdTicket;
		const formDataGetTrialInfo = new FormData();
		const actionParams = {};

		formDataGetTrialInfo.append("action", MlsIntegrationHandle.GetBWSTrialInfo);
		formDataGetTrialInfo.append("params", JSON.stringify(actionParams));

		const responseBE = await fetch(
			`${process.env.CRM_BE_ENDPOINT}${process.env.CRM_BE_ROUTE_BROKERWEBSITEMANAGEMENT_HANDLER}`,
			{
				method: "POST",
				body: formDataGetTrialInfo,
				}
		);

		if (responseBE.ok) {

			const responseData: IGetBWSTrialInfo = await responseBE.json();
                        
			const trialData: TrialInfo = responseData?.Data;
			const message = responseData?.Message;

			return NextResponse.json({
				Success: true,
				Data: trialData,
				Message: message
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
		console.log("Helpers/getBWSTrial data error: ", error);
		return NextResponse.json({
			success: false,
			error: error
		}, {
			status: 500
		});
	}
}
