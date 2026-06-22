import { NextRequest, NextResponse } from "next/server";

export async function PUT(req: NextRequest) {
	try {
		const requestBody = await req.json();

		if (!requestBody.idWebsite || !requestBody.dataToSend) {
			return NextResponse.json({ success: false, error: "idWebsite and dataToSend are required" }, { status: 400 });
		}

		const responseBE = await fetch(
			`${process.env.ADMIN_API_ENDPOINT}/api/Broker?idWebsite=${requestBody.idWebsite}`,
			{
				method: "PUT",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(requestBody.dataToSend),
			},
		);

		if (responseBE.ok) {
			const responseData = await responseBE.text();
			return NextResponse.json({ success: true, data: responseData });
		}

		const errorResponse = await responseBE.json();
		return NextResponse.json({ success: false, error: errorResponse }, { status: responseBE.status });
	} catch (error) {
		console.log("API Brokerage updateBroker error: ", error);
		return NextResponse.json({ success: false, error: error }, { status: 500 });
	}
}
