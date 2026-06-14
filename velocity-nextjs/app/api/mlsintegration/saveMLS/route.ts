import { NextRequest, NextResponse } from "next/server";

async function parseBody(res: Response): Promise<unknown> {
	const text = await res.text();
	try { return JSON.parse(text); } catch { return text; }
}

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

		const body = await parseBody(responseBE);
		if (responseBE.ok) return NextResponse.json({ success: true, data: body });

		console.log("API MlsIntegration SaveMLS — admin API", responseBE.status, ":", body);
		return NextResponse.json({ success: false, error: body }, { status: responseBE.status });
	} catch (error) {
		console.log("API MlsIntegration SaveMLS error:", error);
		return NextResponse.json({ success: false, error: String(error) }, { status: 500 });
	}
}

export const PUT  = handleSaveMLS;
export const POST = handleSaveMLS;
