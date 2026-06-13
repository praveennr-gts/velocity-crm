import { NextRequest, NextResponse } from "next/server";

async function handleSaveMLS(req: NextRequest) {
	try {
		const requestBody = await req.json();
		const idWebsite  = requestBody.idWebsite  ?? requestBody.IdWebsite;
		const idMls      = requestBody.idMls      ?? requestBody.IdMls ?? "";
		const dataToSend = requestBody.dataToSend ?? requestBody.DataToSend;

		if (!idWebsite) {
			return NextResponse.json({ success: false, error: "idWebsite is required" }, { status: 400 });
		}

		const responseBE = await fetch(
			`${process.env.ADMIN_API_ENDPOINT}/api/MLS/WebsiteLink?idWebsite=${idWebsite}&idMls=${idMls}`,
			{
				method: "PUT",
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
		console.log("API MlsIntegration SaveMLS error:", error);
		return NextResponse.json({ success: false, error: error }, { status: 500 });
	}
}

export const PUT  = handleSaveMLS;
export const POST = handleSaveMLS;
