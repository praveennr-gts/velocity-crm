import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
	try {
		const formData = await req.formData();

		const responseBE = await fetch(
			`${process.env.VELOCITY_API_ENDPOINT}/api/files/upload-public`,
			{
				method: "POST",
				body: formData,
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

		const errorMessage = await responseBE.text();
		return NextResponse.json({ success: false, error: errorMessage }, { status: 500 });
	} catch (error) {
		console.log("Helpers/uploadPublicMulti error: ", error);
		return NextResponse.json({ success: false, error: error }, { status: 500 });
	}
}
