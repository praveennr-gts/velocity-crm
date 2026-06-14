import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/app/api/auth/[...nextauth]/options";

export async function POST(req: NextRequest) {
	try {
		const formData = await req.formData();

		const session  = await getSession();
		const idAppUser: number | undefined = (session?.user as any)?.idAppUser;

		const fileServiceUrl = process.env.AWS_FILE_SERVICE_URL;

		// If the legacy file service is configured and this user has a legacy IdAppUser,
		// forward to the AWS microservice (S3-backed, persisted to the files DB).
		// Otherwise fall back to the local .NET storage endpoint.
		if (fileServiceUrl && idAppUser) {
			formData.set("IdAppUser", String(idAppUser));

			const idAppUserContext: number | undefined = (session?.user as any)?.idAppUserContext;
			if (idAppUserContext) formData.set("IdAppUserContext", String(idAppUserContext));

			const responseBE = await fetch(
				`${fileServiceUrl}/uploadpublicmulti`,
				{ method: "POST", body: formData },
			);

			if (responseBE.ok) {
				const responseData = await responseBE.json();
				return NextResponse.json({
					success: responseData.status === true,
					data:          responseData.data,
					IdParentFile:  responseData.IdParentFile,
					refresh:       responseData.refresh,
					text:          responseData.text,
					title:         responseData.title,
					type:          responseData.type,
				});
			}

			const errorText = await responseBE.text();
			console.error("uploadPublicMulti — file service error:", responseBE.status, errorText);
			return NextResponse.json({ success: false, error: errorText }, { status: responseBE.status });
		}

		// Fallback: local .NET storage (used for Velocity-native users without a legacy IdAppUser)
		const responseBE = await fetch(
			`${process.env.VELOCITY_API_ENDPOINT}/api/files/upload-public`,
			{
				method: "POST",
				body:   formData,
				headers: { "X-API-Key": process.env.VELOCITY_API_KEY ?? "" },
			},
		);

		if (responseBE.ok) {
			const responseData = await responseBE.json();
			return NextResponse.json({
				success: true,
				data:         responseData.data,
				IdParentFile: responseData.IdParentFile,
				refresh:      responseData.refresh,
				text:         responseData.text,
				title:        responseData.title,
				type:         responseData.type,
			});
		}

		const errorText = await responseBE.text();
		console.error("uploadPublicMulti — local storage error:", responseBE.status, errorText);
		return NextResponse.json({ success: false, error: errorText }, { status: responseBE.status });

	} catch (error) {
		console.error("uploadPublicMulti error:", error);
		return NextResponse.json({ success: false, error: String(error) }, { status: 500 });
	}
}
