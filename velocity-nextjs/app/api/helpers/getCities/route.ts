
import {
	NextRequest,
	NextResponse
} from "next/server";

export async function POST(req: NextRequest) {

	try {
		// TODO: in future maybe we can cache this one to REDIS side

		// Parse the body explicitly
		const body = await req.json();

		// get FedAuth cookie from the request

			return NextResponse.json({
				success: false
			}, {
				status: 401
			});
		}

		const country = body?.country;
		const state = body?.state;
		const idAccountGroup = body?.idAccountGroup;
		const searchTerm = body?.searchTerm;

		if (!country && !idAccountGroup && !searchTerm && !state) {
			return NextResponse.json({
				success: false,
				error: "Invalid input"
			}, {
				status: 400
			});
		}

		const responseBE = await fetch(
			`${process.env.CRM_BE_ENDPOINT}${process.env.ADMIN_API_SERVICEPROXY}${process.env.ADMIN_API_GetCity}/${state}?idAccountGroup=${idAccountGroup}&country=${country}&searchTerm=${encodeURIComponent(searchTerm)}`,
			{
				method: "GET",
				}
		);

		if (responseBE.ok) {

			const responseData = await responseBE.json();

			return NextResponse.json({
				success: true,
				cities: responseData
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
		console.log("Helpers/getCities error: ", error);
		return NextResponse.json({
			success: false,
			error: error
		}, {
			status: 500
		});
	}
}
