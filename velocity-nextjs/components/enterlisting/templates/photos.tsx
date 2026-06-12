"use Client";

import React, {
	useRef, useEffect 
} from "react";
import {
	PlusCircleIcon, TrashIcon
} from "@heroicons/react/20/solid";
import { MoveIcon } from "@/components/icons";
import {
	Spinner, Image, Button
} from "@nextui-org/react";
import {
	useAppSelector, useAppStore 
} from "@/store/hooks";
import {
	pushNotification
} from "@/store/slices/NotificationsModule";
// import {
// 	setUploadPublicMulti, clearUploadPublicMulti 
// } from "@/store/slices/UploadPublicMultiState";

import {
	IUploadPublicMulti/*, IFileListData */
} from "@/interfaces/components/IUploadPublicMulti";

// ======================
// MIDDEWARE FETCHES
import { AwsServiceUploadPublicMulti } from "@/services/awsservice/UploadPublicMulti";
import { IUser } from "@/interfaces/global/IUser";
// ======================

	
const PhotosTabContent = (
	props: {
		id: string;
	}
) => {

	const {
		id
	} = props;

	const fileTypeDescription = "Maximum upload file size: 5MB, Type: JPG, GIF, BMP and PNG.";
	const errorNotificationTitle = "Image Error";

	const fileUploaderRef = useRef<HTMLInputElement>(null);

	const [showLoader, setShowLoader] = React.useState(false);

	const store = useAppStore();

	const onFileChange = (event: any) => {
		const activeTab = "photos";
		const promise = addFiles(event.currentTarget.files, activeTab);
		handleNewImage(promise, activeTab);
	};

	const handleClick = () => {
		fileUploaderRef?.current?.click();
	};

	const addFiles = async function (files: FileList, activeTab: string) {
		console.log(files);
		const fileTypes = ["image/jpeg", "image/gif", "image/png", "image/bmp"];
		let promise: Promise<IUploadPublicMulti | null>;
		let error;

		const tag = "";
		const IdListing = "";
		const IdFileType = "10";
		const IdParentFile = "0";
		const postMessage = "";

		setShowLoader(true);

		for (let i = 0; i < files.length; i++) {
			console.log(files[i].type);
			if (!fileTypes.includes(files[i].type)) {
				error = "Unsupported Image Type is used. Please retry.";
				store.dispatch(pushNotification({
					title: errorNotificationTitle,
					message: error,
					type: "danger"
				}));
				setShowLoader(false);
				promise = Promise.reject(error);
				return promise;
			}
			
			const fileSizeinMB = files[i].size / 1024 / 1024,
				fileSizeLimit = activeTab === "photos" ? 5 : 20;
			
			if (fileSizeinMB > fileSizeLimit) {
				error = "Image Size is exceeded the limit. Please retry.";
				store.dispatch(pushNotification({
					title: errorNotificationTitle,
					message: error,
					type: "danger"
				}));
				setShowLoader(false);
				promise = Promise.reject(error);
				return promise;
			}
		}

		const userSelector = useAppSelector(state => state.user) as IUser;

		const fileUploadMultiResponse: IUploadPublicMulti | null = await AwsServiceUploadPublicMulti(
			userSelector?.FedAuth,
			files,
			tag,
			IdFileType,
			IdParentFile,
			IdListing,
			postMessage
		);
		
		const uploadedPhotos = fileUploadMultiResponse?.data;

		console.log(uploadedPhotos);

		if (fileUploadMultiResponse?.status) {
			store.dispatch(pushNotification({
				title: fileUploadMultiResponse.title,
				message: fileUploadMultiResponse?.text,
				type: "success"
			}));
			promise = Promise.resolve(fileUploadMultiResponse);
		}
		else {
			store.dispatch(pushNotification({
				title: fileUploadMultiResponse?.title,
				message: fileUploadMultiResponse?.text,
				type: "danger"
			}));
			promise = Promise.reject(fileUploadMultiResponse);
		}
		
		return promise;
	};

	const handleNewImage = function (promise:Promise<IUploadPublicMulti | null>, activeTab: string) {
		promise
			.then(function (response: any) {
				console.log(response);
				console.log(activeTab);
			})
			.catch((error) => {
				console.error("Promise rejected with error: " + error);
				setShowLoader(false);
			});
	};

	useEffect(() => {
		// const fetchData = async () => {
		// };
	}, [store]);

	return (
		<div data-id={id}
		>
			<div
				onClick={handleClick}
				className="text-center mx-4 my-5 bg-white border-2 border-gray-400 border-dashed text-xs p-9 text-gray-600"
			>
				<div className={!showLoader ? " " : "hidden"}>
					<p className="mb-2.5">Drag and Drop Image to Upload</p>
					<PlusCircleIcon className="inline-block mb-2.5 w-6 h-6 text-black/70" />
					<p className="mb-2.5">{fileTypeDescription}</p>
					<input
						className="js-select-image hidden"
						multiple
						name="file"
						type="file"
						accept="image/jpeg, image/gif, image/png, image/bmp"
						ref={fileUploaderRef}
						onChangeCapture={onFileChange}
					/>
				</div>

				<Spinner color="default"
					label="Processing file(s) Please wait"
					classNames={{
						label: "text-xs",
						base: showLoader ? " " : "hidden"
					}}
				/>
			</div>

			<div className="flex mx-4">
				<div className="flex flex-col flex-[0_0_15%] relative group" data-id="1">
					<div className="justify-between bg-black bg-opacity-50 p-2 h-12 absolute left-0 right-0 z-20 hidden group-hover:block">
						<Button isIconOnly
							color="default"
							size="sm"
							className="bg-DarkNavyBlue absolute left-2"
							title="Delete Image"
							data-id="1">
							<TrashIcon
								className="text-white text-xs p-2"
							/>
						</Button>
						<span
							className="text-sm text-white bg-gray-700 px-2 leading-8 absolute right-2"
						>
							1
						</span>
					</div>
					<MoveIcon
						className="h-7 w-7 text-3xl text-light-blue absolute left-2/4 top-2/4 z-20 -ml-4 -mt-4 hidden group-hover:block"
					/>
					<Image
						alt="test"
						src="https://s3.amazonaws.com/gabriels-velocity.media/%5B6402742e-3d8f-4769-8cc6-8adf737d9e88%5Duser-images.png"
						className="w-full"
						removeWrapper
					/>
					<div className="text-gray-700 text-xs flex justify-between m-2">
						<span>Source: <strong>Agent Added</strong></span>
						<span>01/02/2025</span>
					</div>
				</div>
			</div>
		</div>
	);
};

export default PhotosTabContent;
