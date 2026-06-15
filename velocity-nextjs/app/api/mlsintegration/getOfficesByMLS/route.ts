import { NextRequest, NextResponse } from "next/server";

async function parseBody(res: Response): Promise<unknown> {
	const text = await res.text();
	try { return JSON.parse(text); } catch { return text; }
}

export async function POST(req: NextRequest) {
	try {
		const requestBody = await req.json();
		const idMls       = requestBody.IdMls       ?? requestBody.idMls       ?? "";
		const searchTerm  = requestBody.SearchTerm  ?? requestBody.searchTerm  ?? "";
		const searchValue = requestBody.SearchValue ?? requestBody.searchValue ?? "";

		const responseBE = await fetch(
			`${process.env.ADMIN_API_ENDPOINT}/api/Office/GetOfficesByMLS?IdMls=${idMls}&SearchTerm=${encodeURIComponent(searchTerm)}&SearchValue=${encodeURIComponent(searchValue)}`,
		);

		const body = await parseBody(responseBE);
		if (responseBE.ok) return NextResponse.json({ success: true, data: body });

		console.log("API MlsIntegration GetOfficesByMLS — admin API", responseBE.status, ":", body);
		return NextResponse.json({ success: false, error: body }, { status: responseBE.status });
	} catch (error) {
		console.log("API MlsIntegration GetOfficesByMLS error:", error);
		return NextResponse.json({ success: false, error: String(error) }, { status: 500 });
	}
}
