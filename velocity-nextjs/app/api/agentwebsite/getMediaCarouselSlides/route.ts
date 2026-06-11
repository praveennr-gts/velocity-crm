import {
	NextRequest, NextResponse
} from "next/server";

import { IGetSlides } from "@/interfaces/components/AgentWebsite/IGetSlides";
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

		const formDataGetSlides = new FormData();

		formDataGetSlides.append("action", AgentWebsiteManagementHandle.GetSlides);
		formDataGetSlides.append("params", JSON.stringify(body));

		const responseBE = await fetch(
			`${process.env.CRM_BE_ENDPOINT}${process.env.CRM_BE_ROUTE_MEDIACAROUSEL_HANDLER}`,
			{
				method: "POST",
				body: formDataGetSlides,
				}
		);

		if (responseBE.ok) {
			const responseData: IGetSlides = await responseBE.json();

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
		console.log("API Get Slides error: ", error);
		return NextResponse.json({
			success: false,
			error: error
		}, {
			status: 500
		});
	}
}
