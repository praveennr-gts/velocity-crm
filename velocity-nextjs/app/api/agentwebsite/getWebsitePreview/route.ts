import {
	NextRequest, NextResponse
} from "next/server";

export async function POST(req: NextRequest) {

	try {
		const requestBody = await req.json();

			return NextResponse.json({
				success: false
			}, {
				status: 401
			});
		}

		if (!requestBody) {
			return NextResponse.json({
				success: false,
				error: "body parameters are required"
			}, {
				status: 400
			});
		}

		const responseBE = await fetch(
			`${process.env.CRM_BE_ENDPOINT}${process.env.ADMIN_API_SERVICEPROXY_PREVIEW}/website`,
			{
				method: "POST",
				headers: {
					"Content-Type": "application/json",				},
				body: JSON.stringify(requestBody)
			});

		if (responseBE.ok) {
			const responseData = await responseBE.json();

			return NextResponse.json({
				success: true,
				data: responseData.data
			});
		}
		else {
			const errorResponse = await responseBE.json();

			return NextResponse.json({
				success: false,
				error: errorResponse
			});
		}
	}
	catch (error) {
		console.log("API Get WebsitePreview error: ", error);
		return NextResponse.json({
			success: false,
			error: error
		}, {
			status: 500
		});
	}
}
