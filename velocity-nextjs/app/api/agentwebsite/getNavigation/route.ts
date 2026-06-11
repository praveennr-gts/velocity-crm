import {
	NextRequest, NextResponse
} from "next/server";

import { IGetNavigation } from "@/interfaces/components/AgentWebsite/IGetNavigation";
import { AgentWebsiteManagementHandle } from "@/types/BackEndActions";

export async function POST(req: NextRequest) {

	try {
		const body = await req.json();

			return NextResponse.json({
				success: false
			}, {
				status: 401
			});
		}

		const formDataGetNavigation = new FormData();

		formDataGetNavigation.append("action", AgentWebsiteManagementHandle.GetNavigation);
		formDataGetNavigation.append("params", JSON.stringify(body));

		const responseBE = await fetch(
			`${process.env.CRM_BE_ENDPOINT}${process.env.CRM_BE_ROUTE_NAVIGATIONMANAGEMENT_HANDLER}`,
			{
				method: "POST",
				body: formDataGetNavigation,
				}
		);

		if (responseBE.ok) {
			const responseData: IGetNavigation = await responseBE.json();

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
				status: 500
			});
		}
	}
	catch (error) {
		console.log("API Get Navigation error: ", error);
		return NextResponse.json({
			success: false,
			error: error
		}, {
			status: 500
		});
	}
}
