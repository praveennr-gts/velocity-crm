"use client";

import React, {
	useRef,
	useState,
	FormEvent,
	useImperativeHandle,
	forwardRef
} from "react";

import {
	Input,
	Select,
	SelectItem
} from "@nextui-org/react";

import {
	useAppSelector, useAppStore
} from "@/store/hooks";

import {
	Modal, ModalContent, ModalHeader, ModalBody, ModalFooter, Button
} from "@nextui-org/react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
	faCaretDown, faClose, faComments
} from "@fortawesome/free-solid-svg-icons";

import { Data as IUserData } from "@/interfaces/global/IUserDetail";
import { TicketConfiguration } from "@/interfaces/components/SupportService/IGetTicketsConfiguration";
import { pushNotification } from "@/store/slices/NotificationsModule";
import { baseSelectClassNames } from "@/components/primitives";

export type CreateTicketModalRefHandle = {
	open: () => void;
	close: () => void;
};

type ModalProps = {
	isTicketCreated?: (_status: boolean) => void;
};

const selectClassNames = {
	...baseSelectClassNames,
	trigger: [
		"h-9",
		"min-h-9",
		...baseSelectClassNames.trigger
	]
};

const CreateTicketModal = forwardRef < CreateTicketModalRefHandle, ModalProps> (({ isTicketCreated }, ref) => {

	const store = useAppStore();
	const [isCreateTicketModal, setIsCreateTicketModal] = useState(false);

	useImperativeHandle(ref, () => {
		return {
			open: () => setIsCreateTicketModal(true),
			close: () => setIsCreateTicketModal(false)
		};
	});

	const [requestType, setRequestType] = useState("");
	const [uploadImg, setUploadImg] = useState({
		fileName: "",
		fileUrl: ""
	});

	const ticketConfiguration = useAppSelector(state => state.ticketConfiguration) as TicketConfiguration;

	const productTypeRef = useRef < HTMLSelectElement > (null);
	const requestTitleRef = useRef < HTMLInputElement > (null);
	const requestTypeRef = useRef < HTMLSelectElement > (null);
	const descriptionRef = useRef < HTMLTextAreaElement > (null);
	const formRef = useRef < HTMLFormElement > (null);

	const userDetail = useAppSelector(state => state.userDetail) as IUserData;
	const idAppUser = userDetail?.user?.IdAppUser;

	const handleNewRequest = async function (e: FormEvent<HTMLFormElement>) {
		e.preventDefault();

		const IdProduct = productTypeRef.current?.value.toString();
		const Title = requestTitleRef.current?.value;
		const IdType = requestTypeRef.current?.value.toString();
		const Comment = descriptionRef.current?.value;

		const AttachedName = uploadImg.fileName;
		const AttachedUrl = uploadImg.fileUrl;
		const IdSSLTicketStatusType = "0";
		const IdAppUser = idAppUser; // 10667;

		try {
			const response = await fetch(
				"/api/supportservices/createTicket",
				{
					method: "POST",
					headers: {
						"Content-Type": "application/json"
					},
					body: JSON.stringify({
						IdProduct,
						Title,
						IdType,
						Comment,
						AttachedName,
						AttachedUrl,
						IdSSLTicketStatusType,
						IdAppUser
					})
				});

			if (response.ok) {
				setIsCreateTicketModal(false);

				if (window.location.pathname.indexOf("supportservice") === -1) {
					store.dispatch(pushNotification({
						title: "Support Services",
						message: "New ticket created with success!",
						type: "success"
					}));
				}
				else if (typeof isTicketCreated === "function") {
					isTicketCreated(true);
				}
			}
			else {
				console.error("Failed to create ticket");
			}
		}
		catch (error) {
			console.error("Error creating ticket:", error);
		}
	};

	const handleUploadImage = () => {
		const fileInput = document.getElementById("fileInput") as HTMLInputElement;
		const files = fileInput.files;

		if (files) {
			for (let i = 0; i < files.length; i++) {
				const file = files[i];
				addFiles(file);
			}
		}
	};

	const addFiles = async function (files: File) {
		const tag = "";
		const IdFileType = "10";
		const IdParentFile = "0";
		const postMessageToParent = "false";
		let formData = new FormData();

		formData.append("uploadedFile", files);
		formData.append("IdFileType", IdFileType);
		formData.append("Tag", tag);
		formData.append("IdParentFile", IdParentFile);
		formData.append("postMessageToParent", postMessageToParent);

		try {
			const response = await fetch(
				"/api/helpers/uploadPublicMulti",
				{
					method: "POST",
					body: formData
				});

			if (response.ok) {
				const responseData = await response.json();

				setUploadImg((prevValues) => {
					return {
						...prevValues,
						fileName: responseData.data[0].FileName,
						fileUrl: responseData.data[0].Url
					};
				});

				return responseData;
			}
			else {
				console.error("Failed to upload image");
			}
		}
		catch (error) {
			console.error("Error uploading image:", error);
		}
	};

	const handleHideFileName = () => {
		setIsCreateTicketModal(false);
		setUploadImg((prevValues) => {
			return {
				...prevValues,
				fileName: "",
				fileUrl: ""
			};
		});
	};

	return (

		<>
			<Modal
				isDismissable={false}
				isKeyboardDismissDisabled={true}
				isOpen={isCreateTicketModal}
				onOpenChange={setIsCreateTicketModal}
				onClose={handleHideFileName}
				className="absolute top-[30px] rounded w-[580px] max-w-[580px] my-0 sm:my-0"
				classNames={{
					closeButton: "text-[#000000] font-bold text-[20px] opacity-30 hover:bg-transparent hover:text-[#000000] hover:opacity-75"
				}}
			>
				<ModalContent>
					{() => (
						<>
							<form
								onSubmit={handleNewRequest}
								ref={formRef}
							>
								<ModalHeader className="flex flex-col justify-center gap-1 bg-[#e7e7e8] text-sm font-bold h-[45px] text-[#5f5f5f] uppercase  px-[10px] py-[13px]">
									<>
										<span className=""><FontAwesomeIcon icon={faComments} className="mr-[5px]" />Support Request</span>
									</>
								</ModalHeader>

								<ModalBody className="gap-2 bg-[#f9f9f9] p-5">

									<div className="w-full">
										<Select
											isRequired
											ref={productTypeRef}
											name="product"
											variant="bordered"
											label="Product"
											labelPlacement="outside"
											placeholder=" "
											radius="none"
											selectorIcon={<FontAwesomeIcon icon={faCaretDown} style={{
												width: "11px", height: "11px", top: "8px", right: "6px"
											}} />}
											classNames={selectClassNames}
											defaultSelectedKeys={["3"]}
											onChange={(event) => {
												{
													setRequestType(event.target.value);
													console.log("EventHandler", requestType);
												}
											}}
										>
											{ticketConfiguration?.ProductTypes?.map((prodType: any) => (
												<SelectItem
													key={prodType.Key}
													hideSelectedIcon={true}
													classNames={{
														base: "rounded-none pl-[6px] pr-0 gap-0 data-[hover=true]:bg-[#1b75d0] data-[selectable=true]:focus:bg-[#1b75d0] data-[hover=true]:text-[#fff] data-[selectable=true]:focus:text-[#fff]",
														title: "text-xs"
													}}
												>
													{prodType.Value}
												</SelectItem>
											))}
										</Select>
									</div>
									<div className="w-full mb-2">
										<label className="text-[#5f5f5f] group-data-[filled=true]:text-[#5f5f5f] text-[11px] font-normal ">*Request Title</label>
										<div>
											<input
												required
												ref={requestTitleRef}
												key="title"
												type="text"
												placeholder="Brief Summary"
												name="requestTitle"
												className="w-full h-[35px] min-h-[35px] border border-solid border-[#d7d7d7] &:focus:outline-none text-[#666] bg-[#fff] rounded-none text-xs placeholder:text-[#666] placeholder:font-normal pl-[4px] mt-[6px]"
											/>
										</div>
									</div>
									<div className="w-full">
										<Select
											isRequired
											ref={requestTypeRef}
											name="requestType"
											variant="bordered"
											label="Request Type"
											labelPlacement="outside"
											placeholder=" "
											radius="none"
											selectorIcon={<FontAwesomeIcon icon={faCaretDown} style={{
												width: "11px", height: "11px", top: "8px", right: "6px"
											}} />}
											classNames={selectClassNames}
											defaultSelectedKeys={["1"]}
											onChange={(event) => {
												{
													setRequestType(event.target.value);
													console.log("EventHandler", requestType);
												}
											}}
										>
											{ticketConfiguration?.TicketTypes?.map((ticketType: any) => (
												<SelectItem
													key={ticketType.Key}
													hideSelectedIcon={true}
													classNames={{
														base: "rounded-none pl-[6px] pr-0 gap-0 data-[hover=true]:bg-[#1b75d0] data-[selectable=true]:focus:bg-[#1b75d0] data-[hover=true]:text-[#fff] data-[selectable=true]:focus:text-[#fff]",
														title: "text-xs"
													}}
												>
													{ticketType.Value}
												</SelectItem>
											))}
										</Select>
									</div>
									<div className="flex justify-between items-baseline">
										<label className="text-[#5f5f5f] group-data-[filled=true]:text-[#5f5f5f] text-[11px] font-normal ">*Description</label>
										<label>
											<Input
												id="fileInput"
												className="js-select-image hidden"
												multiple
												name="file"
												type="file"
												accept="image/jpeg, image/gif, image/png, image/bmp"
												onChange={handleUploadImage}
											/>
											{!uploadImg.fileName && (
												<span
													className="text-[#000c5b] text-xs cursor-pointer hover:text-[#5a6573]"
													onClick={handleUploadImage}
												>Attach File +</span>
											)}
										</label>

										{uploadImg.fileName && (
											<span className="text-xs text-[#707070]">{uploadImg.fileName}
												<FontAwesomeIcon
													icon={faClose}
													color="#707070"
													onClick={handleHideFileName}
													style={{
														fontSize: "14px", fontWeight: "700", cursor: "pointer"
													}}
												/>
											</span>
										)}
									</div>
									<div>
										<textarea
											required
											ref={descriptionRef}
											name="description"
											placeholder=" "
											className="w-full rounded-none border border-solid border-[#d7d7d7] text-xs text-[#666] font-normal h-[80px] min-h-[80px] max-h-[300px] px-2 resize-y leading-9"
										></textarea>
									</div>
								</ModalBody>
								<ModalFooter className="bg-[#ccc] h-11 justify-center py-2.5">
									<Button color="primary"
										type="submit"
										className="rounded-sm bg-[#000c5b] hover:bg-[#000c5b] data-[hover=true]:bg-[#000c5b] data-[hover=true]:opacity-100 text-center min-w-[92px] h-[24px] text-[10px] font-semibold uppercase tracking-widest"
									>
										SUBMIT
									</Button>
								</ModalFooter>
							</form>
						</>
					)}
				</ModalContent>
			</Modal>
		</>
	);

});

CreateTicketModal.displayName = "CreateTicketModal";

export default CreateTicketModal;
