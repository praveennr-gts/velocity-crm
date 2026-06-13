import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
	try {
		const requestBody = await req.json();
		const idWebsite = requestBody.idWebsite ?? requestBody.IdWebsite;
		const idMls     = requestBody.idMls     ?? requestBody.IdMls     ?? "";
		const dataToSend = requestBody.dataToSend ?? requestBody.DataToSend;

		if (!idWebsite) {
			return NextResponse.json({ success: false, error: "idWebsite is required" }, { status: 400 });
		}

		const responseBE = await fetch(
			`${process.env.ADMIN_API_ENDPOINT}/api/MLS?idWebsite=${idWebsite}&idMls=${idMls}`,
			{
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(dataToSend),
			},
		);

		if (responseBE.ok) {
			const responseData = await responseBE.json();
			return NextResponse.json({ success: true, data: responseData });
		}

		const errorResponse = await responseBE.json();
		return NextResponse.json({ success: false, error: errorResponse }, { status: responseBE.status });
	} catch (error) {
		console.log("API MlsIntegration CreateMLS error:", error);
		return NextResponse.json({ success: false, error: error }, { status: 500 });
	}
}
