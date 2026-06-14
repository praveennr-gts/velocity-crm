import { NextResponse } from "next/server";

/** Safely parse a fetch Response — falls back to raw text if not JSON. */
async function parseBody(res: Response): Promise<unknown> {
	const text = await res.text();
	try { return JSON.parse(text); } catch { return text; }
}

/** Forward a fetch Response from the admin API as a Next.js JSON response. */
export async function adminApiResponse(res: Response, label: string): Promise<NextResponse> {
	const body = await parseBody(res);

	if (res.ok) {
		return NextResponse.json({ success: true, data: body });
	}

	console.log(`API MlsIntegration ${label} — admin API ${res.status}:`, body);
	return NextResponse.json({ success: false, error: body }, { status: res.status });
}
