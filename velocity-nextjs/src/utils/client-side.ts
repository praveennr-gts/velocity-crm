"use client";

import { useAppSelector } from "@/store/hooks";
import { Data as IUserData } from "@/interfaces/global/IUserDetail";

export const getLastUpdatedInfo = () => {
	const userDetail = useAppSelector(state => state.userDetail) as IUserData,
		appUserName = userDetail?.user?.AppUserName,
		email = userDetail?.user?.Email;

	const timezoneOffset = (new Date()).getTimezoneOffset() * 60000,
		lastUpdated = (new Date(Date.now() - timezoneOffset)).toISOString();

	const metaInfo = {
		updated: {
			date: lastUpdated,
			name: appUserName,
			email: email
		}
	};

	return metaInfo;
};

export const formatDateTime = (dateString: string) => {
	const date = new Date(dateString),
		month = date.getMonth() + 1,
		day = date.getDate(),
		year = date.getFullYear();

	let hours = date.getHours();
	const minutes = date.getMinutes().toString().padStart(2, "0"),
		ampm = hours >= 12 ? "PM" : "AM";

	hours = hours % 12;
	hours = hours ? hours : 12;

	return `${month}/${day}/${year} ${hours}:${minutes}${ampm}`;
};

export const formValidation = (modalData: Record<string, any>, requiredFields: string[], phoneNumber: string[], emailValidation: string[], urlValidation: string[]) => {
	let isValid = true;
	let errors: Record<string, any> = {};

	const usaPhoneRegex = /^(\+1[-.\s]?)?(\(\d{3}\)|\d{3})[-.\s]?\d{3}[-.\s]?\d{4}$/,
		emailRegex = /\S+@\S+\.\S+/,
		isValidURL = /^(http:\/\/www\.|https:\/\/www\.)[a-z0-9]+([\\-\\.]{1}[a-z0-9]+)*\.[a-z]{2,5}(:[0-9]{1,5})?(\/.*)?$/;

	for (let field of requiredFields) {
		if (!modalData[field] || !modalData[field].trim()) {
			errors[field] = "This is Required";
			isValid = false;
		}
	}

	for (let field of phoneNumber) {
		if (modalData[field] && !usaPhoneRegex.test(modalData[field])) {
			errors[field] = "Please enter valid phone number";
			isValid = false;
		}
	}

	for (let field of emailValidation) {
		if (modalData[field] && !emailRegex.test(modalData[field])) {
			errors[field] = "Please enter valid email";
			isValid = false;
		}
	}

	for (let field of urlValidation) {
		if (modalData[field] && !isValidURL.test(modalData[field])) {
			errors[field] = "Please enter valid URL";
			isValid = false;
		}
	}

	const validationResults = {
		errorField: errors,
		isValid: isValid
	};

	return validationResults;
};

export async function addFiles(files: File[], allowedTypes: string[]): Promise<any> {

	const tag = "",
		IdFileType = "10",
		IdParentFile = "0",
		postMessageToParent = "false";
	let formData = new FormData();

	console.log("[addFiles] called with", files.length, "files, types:", files.map(f => f.type));

	for (let i = 0; i < files.length; i++) {
		const file = files[i],
			invalidFiles = files.filter(file => !allowedTypes.includes(file.type));

		console.log("[addFiles] file[" + i + "] name:", file.name, "type:", file.type, "invalid:", invalidFiles.length > 0);

		if (invalidFiles.length > 0) {
			console.log("[addFiles] MIME type rejected — returning false");
			return false;
		}

		formData.append("uploadedFile", file);
	}

	formData.append("IdFileType", IdFileType);
	formData.append("Tag", tag);
	formData.append("IdParentFile", IdParentFile);
	formData.append("postMessageToParent", postMessageToParent);

	console.log("[addFiles] calling fetch /api/helpers/uploadPublicMulti");
	try {
		const response = await fetch(
			"/api/helpers/uploadPublicMulti",
			{
				method: "POST",
				body: formData
			});

		console.log("[addFiles] fetch response status:", response.status);
		const responseData = await response.json();
		return responseData;
	}
	catch (error) {
		console.error("[addFiles] fetch error:", error);
	}
}

export const updatePhoneFormat = (phoneNo: string) => {
	const onlyDigits = /^[0-9]+$/;

	if (onlyDigits.test(phoneNo)) {
		const phoneFormat = phoneNo.replace(/(\d{3})(\d{3})(\d{4})/, "$1-$2-$3");
		return phoneFormat;
	}

	return phoneNo;
};

export const formatDateToMMDDYYYY = (isoDate: string) => {
	const date = new Date(isoDate);

	const month = (date.getMonth() + 1).toString().padStart(2, "0");
	const day = date.getDate().toString().padStart(2, "0");
	const year = date.getFullYear();

	return `${month}/${day}/${year}`;
};

export const getUtcDateTime = (datePublished: string) => {
	const now = new Date();

	const [year, month, day] = datePublished.split("-").map(Number);

	const dateObj = new Date(
		year,
		month - 1,
		day,
		now.getHours(),
		now.getMinutes(),
		now.getSeconds()
	);

	return dateObj.toISOString();
};
  
