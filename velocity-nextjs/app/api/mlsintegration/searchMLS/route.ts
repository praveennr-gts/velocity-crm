import { NextRequest, NextResponse } from "next/server";

async function parseBody(res: Response): Promise<unknown> {
	const text = await res.text();
	try { return JSON.parse(text); } catch { return text; }
}

export async function POST(req: NextRequest) {
	try {
		const requestBody = await req.json();
		const searchTerm = requestBody.searchTerm ?? requestBody.SearchTerm ?? "";

		const responseBE = await fetch(
			`${process.env.ADMIN_API_ENDPOINT}/api/MLS/Search?searchTerm=${encodeURIComponent(searchTerm)}`,
		);

		const body = await parseBody(responseBE);
		if (responseBE.ok) return NextResponse.json({ success: true, data: body });

		console.log("API MlsIntegration SearchMLS — admin API", responseBE.status, ":", body);
		return NextResponse.json({ success: false, error: body }, { status: responseBE.status });
	} catch (error) {
		console.log("API MlsIntegration SearchMLS error:", error);
		return NextResponse.json({ success: false, error: String(error) }, { status: 500 });
	}
}
