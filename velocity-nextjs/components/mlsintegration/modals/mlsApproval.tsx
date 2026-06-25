"use client";

import React, {
	useRef, useState, useEffect, useImperativeHandle, forwardRef, FormEvent
} from "react";

import {
	Input, Select, SelectItem
} from "@nextui-org/react";

import { useAppStore } from "@/store/hooks";

import {
	ModalContent, ModalBody 
} from "@nextui-org/react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
	faCircle, faFolderOpen, faDatabase
} from "@fortawesome/free-solid-svg-icons";

import { IGetMlsStatusList } from "@/interfaces/components/MlsIntegration/IGetMlsStatusList";
import { pushNotification } from "@/store/slices/NotificationsModule";
import {
	addFiles, getLastUpdatedInfo
} from "@/src/utils/client-side";

import {
	AppModal, ModalHeaderBar, ModalSaveFooter, MODAL_SELECT
} from "@/components/ui/modal";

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
		if (getMlsStatusList?.length) {
			mlsStatusColorCodes();
		}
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
			<AppModal
				isDismissable={false}
				isKeyboardDismissDisabled={true}
				isOpen={isApprovalModal}
				onOpenChange={setIsApprovalModal}
				onClose={handleClearValues}
				baseClassName="w-[325px] max-w-[325px]"
			>
				<ModalContent>
					{() => (
						<>
							<form
								id="mlsApprovalForm"
								onSubmit={updateMLSApprovalStatus}
								className="flex flex-col min-h-0 flex-1 overflow-hidden"
							>
								<ModalHeaderBar
									icon={<FontAwesomeIcon icon={faDatabase} />}
									title="MLS Approval"
									subtitle={getMlsRecord.MlsName}
									onClose={handleClearValues}
								/>

								<ModalBody className="bg-[var(--modal-body)] min-h-0 flex-1 overflow-y-auto px-6 py-5">
									<div>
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
													classNames={{
														...MODAL_SELECT,
														base: "w-full",
														label: "text-[11px] font-semibold uppercase tracking-[.5px] text-[var(--text-label)] group-data-[filled=true]:text-[var(--text-label)] before:content-['*'] before:text-[var(--danger)] after:content-['']",
														trigger: `${MODAL_SELECT.trigger} h-[36px] min-h-[36px]`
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
																base:"rounded-[var(--radius-control)] pl-[6px] pr-0 gap-0 data-[hover=true]:bg-[var(--primary)] data-[selectable=true]:focus:bg-[var(--primary)] data-[hover=true]:text-[#fff] data-[selectable=true]:focus:text-[#fff]",
																title: "text-[13px]"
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

										<div className="w-full mt-[15px] mb-[15px]">
											<label className="text-[11px] font-semibold uppercase tracking-[.5px] text-[var(--text-label)] mt-[10px] mb-[10px] inline-block">Upload Agreement</label>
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
															fontSize: "14px", color: "var(--icon-indigo)", fontWeight: "400", cursor: "pointer"
														}}/>}
														classNames={{
															input: [
																"bg-[#fff]",
																"rounded-[6px]",
																"text-[#555]",
																"group-data-[has-value=true]:text-[#555]",
																"font-normal",
																"text-[13px]",
																"placeholder:text-[var(--placeholder)]",
																"placeholder:font-normal",
																"placeholder:text-[13px]",
																"data-[focus=true]:bg-[#fff]",
																"cursor-not-allowed"
															],
															inputWrapper: [
																"h-[36px]",
																"min-h-[36px]",
																"text-[#555]",
																"border-[#d4d4e8]",
																"bg-[#fff]",
																"hover:bg-[#fff]",
																"data-[focus=true]:bg-[#fff]",
																"data-[focus=true]:border-[var(--primary)]",
																"group-data-[focus=true]:bg-[#fff]",
																"data-[hover=true]:bg-[#fff]",
																"rounded-[6px]",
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
								<ModalSaveFooter formId="mlsApprovalForm" label="Save" />
							</form>
						</>
					)}
				</ModalContent>
			</AppModal>
		</>
	);
});

MlsApprovalModal.displayName = "MlsApprovalModal";

export default MlsApprovalModal;
