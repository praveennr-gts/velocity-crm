import {
	NextRequest, NextResponse
} from "next/server";

import { DashboardHandle } from "@/types/BackEndActions";
import { IGetLeadSummary } from "@/interfaces/components/Dashboard/IGetLeadSummary";

export async function POST(req: NextRequest) {

	try {
		const requestParams = await req.json();

			return NextResponse.json({
				success: false
			}, {
				status: 401
			});
		}

		const formDataGetLeadSummary = new FormData();

		formDataGetLeadSummary.append("action", DashboardHandle.GetLeadCount);
		formDataGetLeadSummary.append("params", JSON.stringify(requestParams));

		const responseBE = await fetch(
			`${process.env.CRM_BE_ENDPOINT}${process.env.CRM_BE_ROUTE_STATS_HANDLER}`,
			{
				method: "POST",
				body: formDataGetLeadSummary,
				}
		);

		if (responseBE.ok) {
			const responseData: IGetLeadSummary = await responseBE.json();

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
		console.log("API StatsHandler GetLeadSummary error: ", error);
		return NextResponse.json({
			success: false,
			error: error
		}, {
			status: 500
		});
	}
}
