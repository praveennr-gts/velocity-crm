import { NextRequest, NextResponse } from "next/server";

async function parseBody(res: Response): Promise<unknown> {
	const text = await res.text();
	try { return JSON.parse(text); } catch { return text; }
}

export async function POST(req: NextRequest) {
	try {
		const requestBody = await req.json();
		const idWebsite = requestBody.idWebsite ?? requestBody.IdWebsite ?? "";
		const idMls     = requestBody.idMls     ?? requestBody.IdMls     ?? "";
		const sortBy    = requestBody.sortBy    ?? requestBody.SortBy    ?? "";
		const sortOrder = requestBody.sortOrder ?? requestBody.SortOrder ?? "";

		const responseBE = await fetch(
			`${process.env.ADMIN_API_ENDPOINT}/api/Office/GetOfficesByMlsAndWebsite?IdWebsite=${idWebsite}&IdMls=${idMls}&SortBy=${encodeURIComponent(sortBy)}&SortOrder=${encodeURIComponent(sortOrder)}`,
		);

		const body = await parseBody(responseBE);
		if (responseBE.ok) return NextResponse.json({ success: true, data: body });

		console.log("API MlsIntegration GetOfficesByMlsAndWebsite — admin API", responseBE.status, ":", body);
		return NextResponse.json({ success: false, error: body }, { status: responseBE.status });
	} catch (error) {
		console.log("API MlsIntegration GetOfficesByMlsAndWebsite error:", error);
		return NextResponse.json({ success: false, error: String(error) }, { status: 500 });
	}
}
