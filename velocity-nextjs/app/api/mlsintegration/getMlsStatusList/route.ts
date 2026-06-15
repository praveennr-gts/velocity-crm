import { NextResponse } from "next/server";

async function parseBody(res: Response): Promise<unknown> {
	const text = await res.text();
	try { return JSON.parse(text); } catch { return text; }
}

export async function GET() {
	try {
		const responseBE = await fetch(
			`${process.env.ADMIN_API_ENDPOINT}/api/MLS/status`,
		);

		const body = await parseBody(responseBE);
		if (responseBE.ok) return NextResponse.json({ success: true, data: body });

		console.log("API MlsIntegration GetMlsStatusList — admin API", responseBE.status, ":", body);
		return NextResponse.json({ success: false, error: body }, { status: responseBE.status });
	} catch (error) {
		console.log("API MlsIntegration GetMlsStatusList error:", error);
		return NextResponse.json({ success: false, error: String(error) }, { status: 500 });
	}
}
