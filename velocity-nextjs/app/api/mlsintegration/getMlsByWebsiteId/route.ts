import { NextRequest, NextResponse } from "next/server";

async function parseBody(res: Response): Promise<unknown> {
	const text = await res.text();
	try { return JSON.parse(text); } catch { return text; }
}

export async function POST(req: NextRequest) {
	try {
		const requestBody = await req.json();
		const idWebsite = requestBody.idWebsite ?? requestBody.IdWebsite;

		if (!idWebsite) {
			return NextResponse.json({ success: false, error: "idWebsite is required" }, { status: 400 });
		}

		const responseBE = await fetch(
			`${process.env.ADMIN_API_ENDPOINT}/api/MLS/GetMLSByWebsiteId?idWebsite=${idWebsite}`,
		);

		const body = await parseBody(responseBE);
		if (responseBE.ok) return NextResponse.json({ success: true, data: body });

		console.log("API MlsIntegration GetMLSByWebsiteId — admin API", responseBE.status, ":", body);
		return NextResponse.json({ success: false, error: body }, { status: responseBE.status });
	} catch (error) {
		console.log("API MlsIntegration GetMLSByWebsiteId error:", error);
		return NextResponse.json({ success: false, error: String(error) }, { status: 500 });
	}
}
