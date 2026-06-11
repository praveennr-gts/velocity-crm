
import {
	NextRequest,
	NextResponse
} from "next/server";

import {
	IFileListData, IUploadPublicMulti 
} from "@/interfaces/components/SupportService/IUploadPublicMulti";

export async function POST(req: NextRequest) {

	try {
		// TODO: in future maybe we can cache this one to REDIS side

		// Parse the body explicitly
		const formDataUploadImg = await req.formData();

		// get FedAuth cookie from the request

			return NextResponse.json({
				success: false
			}, {
				status: 401
			});
		}

		const responseBE = await fetch(
			`${process.env.CRM_BE_ENDPOINT}${process.env.AWSSERVICE_SERVICEPROXY_UPLOADPUBLICMULTI}`,
			{
				method: "POST",
				body: formDataUploadImg,
				}
		);

		if (responseBE.ok) {

			const responseData: IUploadPublicMulti = await responseBE.json();
            
			const fileData: IFileListData[] = responseData?.data,
				idParentFile = responseData?.IdParentFile,
				refreh = responseData?.refresh,
				text = responseData?.text,
				title = responseData?.title,
				type = responseData?.type;

			return NextResponse.json({
				success: true,
				data: fileData,
				IdParentFile:idParentFile,
				refresh: refreh,
				text: text,
				title: title,
				type: type
			});
		}
		else {
			const errorMessage = await responseBE.text();
			return NextResponse.json({
				success: false,
				error: errorMessage
			}, {
				status: 500
			});
		}
	}
	catch (error) {
		console.log("Helpers/uploadPublicMulti error: ", error);
		return NextResponse.json({
			success: false,
			error: error
		}, {
			status: 500
		});
	}
}
