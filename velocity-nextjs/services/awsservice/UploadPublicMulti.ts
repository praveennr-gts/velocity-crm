import { AwsService } from "@/types/BackEndActions";
import { IUploadPublicMulti } from "@/interfaces/components/IUploadPublicMulti";

export const AwsServiceUploadPublicMulti = async (
	token: string | null,
	files: FileList,
	tag: string,
	IdFileType: string,
	IdParentFile: string,
	IdListing: string | null,
	postMessageToParent: string
): Promise< IUploadPublicMulti | null> => {

	try {
		const formDataUploadPublicMulti = new FormData();

		for (let i in files) {
			formDataUploadPublicMulti.append("uploadedFile", files[i]);
		}

		formDataUploadPublicMulti.append("IdListing", IdListing || "");
		formDataUploadPublicMulti.append("IdFileType", IdFileType || "10"); // TODO: extension.js import FileTypeEnum.MEDIA
		formDataUploadPublicMulti.append("Tag", tag || "");
		formDataUploadPublicMulti.append("IdParentFile", IdParentFile || "0");
		formDataUploadPublicMulti.append("postMessageToParent", postMessageToParent || "false");
		formDataUploadPublicMulti.append("action", AwsService.UploadPubliMulti);
        
		const uploadPubliMulti = await fetch(
			`${process.env.CRM_BE_ENDPOINT}${process.env.AWSSERVICE_SERVICEPROXY}`,
			{
				method: "POST",
				body: formDataUploadPublicMulti,
				headers: token ? {
					"Cookie": `FedAuth=${token}`
				} : {}
			}
		);

		const responseuploadPubliMultiRaw = await uploadPubliMulti.text();
		const responseuploadPubliMulti: IUploadPublicMulti = JSON.parse(responseuploadPubliMultiRaw);
        

		return responseuploadPubliMulti;
	}
	catch (error) {
		console.log("Awsservice uploadpublicmulti error: ", error);
		return null;
	}

};
