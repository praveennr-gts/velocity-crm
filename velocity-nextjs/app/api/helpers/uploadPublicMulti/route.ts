import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/app/api/auth/[...nextauth]/options";

export async function POST(req: NextRequest) {
	try {
		const formData = await req.formData();
		const session  = await getSession();
		const u = session?.user as any;
		// Temporary debug — remove after upload 401 is resolved
		console.log("[uploadPublicMulti] session state:", JSON.stringify({
			hasSession: !!session,
			idAppUser:  u?.idAppUser,
			idAppUserType: typeof u?.idAppUser,
			sub:        u?.id,
			email:      u?.email,
			hasToken:   !!u?.token,
		}));
		const idAppUser: number | undefined = u?.idAppUser;

		if (!idAppUser) {
			return NextResponse.json(
				{ success: false, error: "Session expired. Please log out and log back in, then try again." },
				{ status: 401 },
			);
		}

		const fileServiceUrl = process.env.AWS_FILE_SERVICE_URL;
		if (!fileServiceUrl) {
			console.error("uploadPublicMulti — AWS_FILE_SERVICE_URL is not configured");
			return NextResponse.json(
				{ success: false, error: "File service is not configured. Please contact support." },
				{ status: 503 },
			);
		}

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
				data:         responseData.data,
				IdParentFile: responseData.IdParentFile,
				refresh:      responseData.refresh,
				text:         responseData.text,
				title:        responseData.title,
				type:         responseData.type,
			});
		}

		const errorText = await responseBE.text();
		console.error("uploadPublicMulti — file service error:", responseBE.status, errorText);
		return NextResponse.json(
			{ success: false, error: "File upload failed. Please try again or contact support." },
			{ status: responseBE.status },
		);

	} catch (error) {
		console.error("uploadPublicMulti error:", error);
		return NextResponse.json(
			{ success: false, error: "An unexpected error occurred. Please try again." },
			{ status: 500 },
		);
	}
}
