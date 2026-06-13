import { NextResponse } from "next/server";

export async function GET() {
	try {
		const responseBE = await fetch(
			`${process.env.ADMIN_API_ENDPOINT}/api/MLS/status`,
		);

		if (responseBE.ok) {
			const responseData = await responseBE.json();
			return NextResponse.json({ success: true, data: responseData });
		}

		const errorResponse = await responseBE.json();
		return NextResponse.json({ success: false, error: errorResponse }, { status: responseBE.status });
	} catch (error) {
		console.log("API MlsIntegration GetMlsStatusList error:", error);
		return NextResponse.json({ success: false, error: error }, { status: 500 });
	}
}
