import { NextRequest, NextResponse } from "next/server";

async function handleDeleteMLS(req: NextRequest) {
	try {
		const requestBody = await req.json();
		const idWebsite  = requestBody.idWebsite ?? requestBody.IdWebsite;
		const idMLS      = requestBody.idMLS     ?? requestBody.idMls ?? requestBody.IdMls ?? requestBody.IdMLS ?? "";
		const dataToSend = requestBody.dataToSend ?? requestBody.DataToSend;

		if (!idWebsite) {
			return NextResponse.json({ success: false, error: "idWebsite is required" }, { status: 400 });
		}

		const responseBE = await fetch(
			`${process.env.ADMIN_API_ENDPOINT}/api/MLS/WebsiteLink?idWebsite=${idWebsite}&idMLS=${idMLS}`,
			{
				method: "DELETE",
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
		console.log("API MlsIntegration DeleteMLS error:", error);
		return NextResponse.json({ success: false, error: error }, { status: 500 });
	}
}

export const DELETE = handleDeleteMLS;
export const POST   = handleDeleteMLS;
