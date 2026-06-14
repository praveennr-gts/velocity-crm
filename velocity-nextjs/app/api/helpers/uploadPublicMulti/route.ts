import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
	try {
		const formData = await req.formData();

		const responseBE = await fetch(
			`${process.env.VELOCITY_API_ENDPOINT}/api/files/upload-public`,
			{
				method: "POST",
				body: formData,
				headers: {
					"X-API-Key": process.env.VELOCITY_API_KEY ?? "",
				},
			},
		);

		if (responseBE.ok) {
			const responseData = await responseBE.json();
			return NextResponse.json({
				success: true,
				data: responseData.data,
				IdParentFile: responseData.IdParentFile,
				refresh: responseData.refresh,
				text: responseData.text,
				title: responseData.title,
				type: responseData.type,
			});
		}

		const errorText = await responseBE.text();
		console.error("Helpers/uploadPublicMulti — backend error:", responseBE.status, errorText);
		return NextResponse.json({ success: false, error: errorText }, { status: responseBE.status });
	} catch (error) {
		console.error("Helpers/uploadPublicMulti error:", error);
		return NextResponse.json({ success: false, error: String(error) }, { status: 500 });
	}
}
