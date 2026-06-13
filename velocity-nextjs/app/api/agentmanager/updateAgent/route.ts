import { NextRequest, NextResponse } from "next/server";

async function handleUpdate(req: NextRequest) {
	try {
		const requestBody = await req.json();

		// Accept both camelCase (addAgent modal) and PascalCase (AgentManagerPage) callers.
		const idWebsite  = requestBody.idWebsite  ?? requestBody.IdWebsite;
		const idAgent    = requestBody.idAgent    ?? requestBody.IdAgent;
		const dataToSend = requestBody.dataToSend ?? requestBody.DataToSend;

		if (!idWebsite && !idAgent && !dataToSend) {
			return NextResponse.json({ success: false, error: "body parameters are required" }, { status: 400 });
		}

		const queryString = "IdWebsite=" + idWebsite + "&IdAgent=" + idAgent;

		const responseBE = await fetch(
			`${process.env.ADMIN_API_ENDPOINT}/api/Agents?` + queryString,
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
		console.log("API Update Agent error: ", error);
		return NextResponse.json({ success: false, error: error }, { status: 500 });
	}
}

// addAgent.tsx uses PUT; AgentManagerPage.tsx uses POST — accept both.
export const PUT  = handleUpdate;
export const POST = handleUpdate;
