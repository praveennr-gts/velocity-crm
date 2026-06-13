import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
	try {
		const requestBody = await req.json();

		if (!requestBody.IdWebsite && !requestBody.IdAgent) {
			return NextResponse.json({ success: false, error: "body parameters are required" }, { status: 400 });
		}

		const queryString = "IdWebsite=" + requestBody.IdWebsite + "&IdAgent=" + requestBody.IdAgent;

		const responseBE = await fetch(
			`${process.env.ADMIN_API_ENDPOINT}/api/Agents?` + queryString,
		);

		if (responseBE.ok) {
			const responseData = await responseBE.json();
			return NextResponse.json({ success: true, data: responseData });
		}

		const errorResponse = await responseBE.json();
		return NextResponse.json({ success: false, error: errorResponse }, { status: responseBE.status });
	} catch (error) {
		console.log("API AgentManager Get Agent error: ", error);
		return NextResponse.json({ success: false, error: error }, { status: 500 });
	}
}
