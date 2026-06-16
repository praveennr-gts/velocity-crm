"use client";

import React, {
	useRef, useState, useEffect, useImperativeHandle, forwardRef, FormEvent
} from "react";

import {
	Input, Select, SelectItem
} from "@nextui-org/react";

import { useAppStore } from "@/store/hooks";

import {
	Modal, ModalContent, ModalHeader, ModalBody, ModalFooter, Button
} from "@nextui-org/react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
	faCaretDown, faCircle, faFolderOpen
} from "@fortawesome/free-solid-svg-icons";

import { IGetMlsStatusList } from "@/interfaces/components/MlsIntegration/IGetMlsStatusList";
import { pushNotification } from "@/store/slices/NotificationsModule";
import { 
	addFiles, getLastUpdatedInfo
} from "@/src/utils/client-side";

import Image from "next/image";
import imageProxyLoader from "@/src/utils/imageLoader";

export type MlsApprovalModalRefHandle = {
    open: () => void;
    close: () => void;
};

type ModalProps = {
    idWebsite: number,
    getMlsRecord: any,
    getMlsStatusList: IGetMlsStatusList,
    reloadMLSData: any
};

const MlsApprovalModal = forwardRef<MlsApprovalModalRefHandle, ModalProps>(({
	idWebsite, getMlsRecord, getMlsStatusList, reloadMLSData 
}, ref) => {

	const store = useAppStore();

	const lastUpdatedInfo = getLastUpdatedInfo();
	const [isApprovalModal, setIsApprovalModal] = useState(false);

	useImperativeHandle(ref, () => {
		return {
			open: () => setIsApprovalModal(true),
			close: () => setIsApprovalModal(false)
		};
	});

	const [mlsStatusList, setMlsStatusList] = useState<any | null>([]);
	const [statusColor, setStatusColor] = useState(getMlsRecord.StatusColorCode);
	const [approvalParams, setApprovalParams] = useState({
		idWebsite: idWebsite,
		idMls: getMlsRecord.IdMls,
		idStatus: "",
		agreementDocumentUrl: ""
	});

	const approvalListRef = useRef<HTMLSelectElement>(null);

	const statusColorList = [
		{
			idStatus: 1,
			statusColor: "#91a1c1"
		},
		{
			idStatus: 2,
			statusColor: "#91a1c1"
		},
		{
			idStatus: 3,
			statusColor: "#ffc90d"
		},
		{
			idStatus: 4,
			statusColor: "#6ab785"
		},
		{
			idStatus: 5,
			statusColor: "#d87271"
		},
		{
			idStatus: 6,
			statusColor: "#d67449"
		},
		{
			idStatus: 7,
			statusColor: "#d87271"
		}
	];

	const mlsStatusColorCodes = () => {

		const mlsStatusOptions = [],
			statusList = getMlsStatusList.slice(0);

		for (let i = 0; i < statusList.length; i++) {
			mlsStatusOptions.push({
				...statusList[i],
				...statusColorList.find(data => data.idStatus === statusList[i].idStatus)
			});
		}

		setMlsStatusList(mlsStatusOptions);
	};

	useEffect(() => {
		setStatusColor(getMlsRecord.StatusColorCode);
	}, [getMlsRecord]);

	useEffect(() => {
		if (getMlsStatusList?.length) mlsStatusColorCodes();
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [getMlsStatusList]);

	const handleUploadImage = async () => {
		const supportedImageFileTypes = [ "image/jpeg", "image/gif", "image/png", "image/bmp", "image/svg+xml" ],
			supportedDocFileTypes = [ "application/pdf", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ],
			supportedAllFileTypes = supportedImageFileTypes.concat(supportedDocFileTypes);

		const fileInput = document.getElementById("fileInput") as HTMLInputElement;
		const files = fileInput.files;
		if (!files) {
			return;
		}

		try {
			const response = await addFiles(Array.from(files), supportedAllFileTypes);

			if (!response) {
				store.dispatch(pushNotification({
					title: "Image Error",
					message: "Unsupported Image Type is used.",
					type: "danger"
				}));
			}
			else if (response.success) {
				setApprovalParams((prevValues) => {
					return {
						...prevValues,
						agreementDocumentUrl: response.data[0].Url
					};
				});

				store.dispatch(pushNotification({
					title: response.title,
					message: response.text,
					type: "success"
				}));
			}
			else {
				store.dispatch(pushNotification({
					title: response.title,
					message: response.text,
					type: "danger"
				}));
			}
		}
		catch (error) {
			console.error("Error uploading image:", error);
		}
	};

	const handleApprovalOption = (e: any) => {
		let {
			_name, value 
		} = e.target;

		setApprovalParams((prevValues) => {
			return {
				...prevValues,
				idStatus: value
			};
		});

		const matchedObject = mlsStatusList.find((obj: any) => obj.idStatus === parseInt(value));
		setStatusColor(matchedObject.statusColor);
	};

	const updateMLSApprovalStatus = async (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault();

		const requestPayload = {
			idWebsite: idWebsite,
			idMls: getMlsRecord.IdMls,
			idStatus: parseInt(approvalListRef.current?.value || ""),
			aggrementDocumentUrl: approvalParams.agreementDocumentUrl || "",
			dataToSend: {
				meta: lastUpdatedInfo
			}
		};

		try {
			const response = await fetch(
				"/api/mlsintegration/updateMLSApprovalStatus",
				{
					method: "PUT",
					headers: {
						"Content-Type": "application/json"
					},
					body: JSON.stringify(requestPayload)
				});

			if (response.ok) {
				handleClearValues();
				setIsApprovalModal(false);
				reloadMLSData(idWebsite, getMlsRecord.IdMls, getMlsRecord.MlsName);

				if (approvalListRef.current?.value === "4") {
					const paramsToDB = {
						IdWebsite: idWebsite,
						IdMLS: getMlsRecord.IdMls
					};
                
					saveApprovedMlsToDB(paramsToDB);
				}

				store.dispatch(pushNotification({
					title: "MLS Integration",
					message: "MLS Status Updated Successfully",
					type: "success"
				}));
			}
			else {
				store.dispatch(pushNotification({
					title: "MLS Integration",
					message: "Failed to update MLS Status",
					type: "danger"
				}));
			}
		}
		catch (error) {
			console.error("Error updating MLS Approval Status:", error);
		}

	};

	const saveApprovedMlsToDB = async (requestPayload: any) => {
    
		try {
			const response = await fetch(
				"/api/mlsintegration/saveApprovedMLSToDB",
				{
					method: "POST",
					headers: {
						"Content-Type": "application/json"
					},
					body: JSON.stringify(requestPayload)
				});

			if (!response.ok) {
				console.error("Failed saving MLS in DB");
			}
		}
		catch (error) {
			console.error("Error saving MLS in DB", error);
		}
	};

	const handleClearValues = () => {
		setApprovalParams((prevValues) => {
			return {
				...prevValues,
				idWebsite: idWebsite,
				idMls: "",
				idStatus: "",
				agreementDocumentUrl: ""
			};
		});
		setStatusColor("");
	};

	return (
		<>
			<Modal
				isDismissable={false}
				isKeyboardDismissDisabled={true}
				isOpen={isApprovalModal}
				onOpenChange={setIsApprovalModal}
				onClose={handleClearValues}
				className="rounded w-[325px] max-w-[325px]"
				classNames={{
					closeButton:"text-[#000000] font-bold text-[20px] opacity-30 hover:bg-transparent hover:text-[#000000] hover:opacity-75"
				}}
			>
				<ModalContent>
					{() => (
						<>
							<form
								onSubmit={updateMLSApprovalStatus}
							>
								<ModalHeader className="flex flex-col justify-center gap-1 bg-[#e7e7e8] text-sm font-bold h-[45px] px-[10px] py-[13px] rounded-sm">
									<>
										<div className="text-[#5f5f5f] uppercase inline-block">
											<Image
												loader={imageProxyLoader}
												alt="Data Source"
												src={"https://s3.amazonaws.com/gabriels-velocity.xcelerate-us/assets/Velocity/svg/icon-database-solid.svg"}
												height={16}
												width={18}
												className={"w-[18px] h-[16px] bg-no-repeat inline-block"}
											/> MLS Approval
										</div>
									</>
								</ModalHeader>
						
								<ModalBody className="bg-[#f9f9f9] pt-[10px] px-[5px] pb-[4px]">
									<div className="px-[15px]">
										<div className="flex justify-center items-center text-[#91a1c1] text-[11px] font-bold mt-[10px] mx-[0px] mb-[21px]">
											{getMlsRecord.MlsName}
										</div>

										<div className="w-full">
											<div className="flex">
												<Select
													ref={approvalListRef}
													variant="bordered"
													label="MLS Approval"
													labelPlacement="outside"
													placeholder=" "
													radius="none"
													name="mlsApproval"
													selectorIcon={<FontAwesomeIcon icon={faCaretDown} style={{
														color: "#333333", width: "11px", height: "11px", top: "8px", right: "6px"
													}}/>}
													classNames={{
														base: "w-full",
														label: "text-[#5f5f5f] group-data-[filled=true]:text-[#5f5f5f] text-[11px] font-normal before:content-['*'] before:text-[#666] after:content-['']",
														popoverContent: "rounded-none p-0 ",
														listbox: "p-0 ",
														listboxWrapper: "border border-solid border-black",
														trigger: [
															"h-[35px]",
															"min-h-[35px]",
															"px-0",
															"pl-[5px]",
															"pr-0",
															"bg-[#fff]",
															"[&[data-hover=true]]:border-[#d7d7d7]",
															"border-[#d7d7d7]",
															"data-[focus=true]:border-[#d7d7d7]",
															"data-[open=true]:border-[#d7d7d7]"
														],
														value: "text-xs text-[#666] group-data-[has-value=true]:text-[#666]"
													}}
													startContent={<FontAwesomeIcon icon={faCircle} style={{
														fontSize: "10px", color: `${statusColor}`, fontWeight: "400"
													}}/>}
													defaultSelectedKeys={[getMlsRecord.IdStatus.toString()]}
													onChange={handleApprovalOption}
												>
													{mlsStatusList.map((data: any) => (
														<SelectItem 
															key={data.idStatus}
															hideSelectedIcon={true}
															classNames={{
																base:"rounded-none pl-[6px] pr-0 gap-0 data-[hover=true]:bg-[#1b75d0] data-[selectable=true]:focus:bg-[#1b75d0] data-[hover=true]:text-[#fff] data-[selectable=true]:focus:text-[#fff]",
																title: "text-xs"
															}}
															startContent={<FontAwesomeIcon icon={faCircle} style={{
																fontSize: "10px", color: `${data.statusColor}`, fontWeight: "400", marginRight: "6px"
															}}/>}
														>
															{data.statusName}
														</SelectItem>
													))}
												</Select>
											</div>
										</div>

										<div className="w-full mb-[15px]">
											<label className="text-[#58585a] mt-[10px] mb-[10px] text-[11px] inline-block">Upload Agreement</label>
											<div className="flex">
												<label className="w-full">
													<Input
														id="fileInput"
														className="js-select-image hidden"
														multiple
														name="file"
														type="file"
														onChange={handleUploadImage}
													/>
													<Input
														type="text"
														id="name"
														name="name"
														placeholder="Browse"
														value={approvalParams.agreementDocumentUrl}
														onChange={handleUploadImage}
														endContent={<FontAwesomeIcon icon={faFolderOpen} style={{
															fontSize: "14px", color: "#92a2c1", fontWeight: "400", cursor: "pointer"
														}}/>}
														classNames={{
															input: [
																"bg-[#fff]",
																"rounded-none",
																"text-[#b2b2b2]",
																"group-data-[has-value=true]:text-[#b2b2b2]",
																"font-normal",
																"text-[11px]",
																"placeholder:text-[#b2b2b2]",
																"placeholder:font-normal",
																"placeholder:text-[11px]",
																"data-[focus=true]:bg-[#fff]",
																"cursor-not-allowed"
															],
															inputWrapper: [
																"h-[37px]",
																"text-[#b2b2b2]",
																"border-[#d7d7d7]",
																"bg-[#fff]",
																"hover:bg-[#fff]",
																"data-[focus=true]:bg-[#fff]",
																"group-data-[focus=true]:bg-[#fff]",
																"data-[hover=true]:bg-[#fff]",
																"rounded-sm",
																"border border-solid",
																"px-2"
															]
														}}
														readOnly
													/>
												</label>
											</div>
										</div>
									</div>
								</ModalBody>
								<ModalFooter className="bg-[#ccc] h-11 justify-center py-2.5">
									<Button color="primary" 
										type="submit"
										className="rounded-sm bg-[#000c5b] hover:bg-[#000c5b] data-[hover=true]:bg-[#000c5b] data-[hover=true]:opacity-100 text-[#ffffff] text-center min-w-[92px] h-[24px] text-[10px] font-semibold uppercase tracking-widest"
									>
										SAVE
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

MlsApprovalModal.displayName = "MlsApprovalModal";

export default MlsApprovalModal;
