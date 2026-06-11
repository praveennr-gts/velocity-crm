import {
	NextRequest, NextResponse
} from "next/server";

import { DashboardHandle } from "@/types/BackEndActions";
import { IGetWebsiteLeads } from "@/interfaces/components/Dashboard/IGetWebsiteLeads";

export async function POST(req: NextRequest) {

	try {
		const requestParams = await req.json();

			return NextResponse.json({
				success: false
			}, {
				status: 401
			});
		}

		const formDataGetLeadMessage = new FormData();

		formDataGetLeadMessage.append("action", DashboardHandle.GetLeadMessage);
		formDataGetLeadMessage.append("params", JSON.stringify(requestParams));

		const responseBE = await fetch(
			`${process.env.CRM_BE_ENDPOINT}${process.env.CRM_BE_ROUTE_STATS_HANDLER}`,
			{
				method: "POST",
				body: formDataGetLeadMessage,
				}
		);

		if (responseBE.ok) {
			const responseData: IGetWebsiteLeads = await responseBE.json();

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
		console.log("API StatsHandler GetLeadMessage error: ", error);
		return NextResponse.json({
			success: false,
			error: error
		}, {
			status: 500
		});
	}
}
