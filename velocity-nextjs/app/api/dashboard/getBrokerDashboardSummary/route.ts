import {
	NextRequest, NextResponse
} from "next/server";

import { IGetBrokerDashboardSummary } from "@/interfaces/components/Dashboard/IGetBrokerDashboardSummary";

export async function POST(req: NextRequest) {

	try {
		const requestBody = await req.json();

		if (!requestBody.idWebsite) {
			return NextResponse.json({
				success: false,
				error: "body parameters are required"
			}, {
				status: 400
			});
		}

		const responseBE = await fetch(
			`${process.env.ADMIN_API_ENDPOINT}/api/Broker/GetBrokerDashboardWidget?idWebsite=${requestBody.idWebsite}`,
		);

		if (responseBE.ok) {
			const responseData: IGetBrokerDashboardSummary = await responseBE.json();
			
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
		console.log("API Get Broker Dashboard Summary error: ", error);
		return NextResponse.json({
			success: false,
			error: error
		}, {
			status: 500
		});
	}
}
