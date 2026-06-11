import {
	NextRequest, NextResponse
} from "next/server";

export async function POST(req: NextRequest) {

	try {
		// TODO: in future maybe we can cache this one to REDIS side

		// Parse the body explicitly
		const requestBody = await req.json();

		if (!requestBody.idWebsite && !requestBody.idMls) {
			return NextResponse.json({
				success: false,
				error: "body parameters are required"
			}, {
				status: 400
			});
		}

		const responseBE = await fetch(
			`${process.env.ADMIN_API_ENDPOINT}/api/Office/GetOfficesByMlsAndWebsite?IdWebsite=${requestBody.idWebsite}&IdMls=${requestBody.idMls}&SortBy=${requestBody.sortBy}&SortOrder=${requestBody.sortOrder}`,
		);

		if (responseBE.ok) {

			const responseData = await responseBE.json();
			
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
		console.log("API MlsIntegration GetOfficesByMlsAndWebsite error: ", error);
		return NextResponse.json({
			success: false,
			error: error
		}, {
			status: 500
		});
	}
}
