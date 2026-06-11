import {
	NextRequest, NextResponse
} from "next/server";

export async function PUT(req: NextRequest) {

	try {
		// TODO: in future maybe we can cache this one to REDIS side

		// Parse the body explicitly
		const requestBody = await req.json();

		if (!requestBody.idWebsite && !requestBody.idMls && !requestBody.dataToSend) {
			return NextResponse.json({
				success: false,
				error: "body parameters are required"
			}, {
				status: 400
			});
		}

		const responseBE = await fetch(
			`${process.env.ADMIN_API_ENDPOINT}/api/MLS/WebsiteLink?idWebsite=${requestBody.idWebsite}&idMls=${requestBody.idMls}`,
			{
				method: "PUT",
				headers: {
					"Content-Type": "application/json"
				},
				body: JSON.stringify(requestBody.dataToSend)
			}
		);

		if (responseBE.ok) {
			const responseData = await responseBE.text();
			
			return NextResponse.json({
				Success: true,
				Data: responseData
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
		console.log("API MlsIntegration SaveMLS error: ", error);
		return NextResponse.json({
			success: false,
			error: error
		}, {
			status: 500
		});
	}
}
