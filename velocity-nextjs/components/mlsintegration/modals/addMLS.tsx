"use client";

import React, {
	useState, useEffect, useRef, FormEvent, useImperativeHandle, forwardRef, ChangeEvent
} from "react";

import {
	ModalContent, ModalBody
} from "@nextui-org/react";
import {
	Input
} from "@nextui-org/react";

import {
	useAppSelector, useAppStore
} from "@/store/hooks";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
	faRemove, faSearch, faDatabase
} from "@fortawesome/free-solid-svg-icons";

import { TrialInfo } from "@/interfaces/components/MlsIntegration/IGetBWSTrialInfo";
import { pushNotification } from "@/store/slices/NotificationsModule";
import { getLastUpdatedInfo } from "@/src/utils/client-side";
import { AddMlsOfficeModalRefHandle } from "./addMLSOffice";
import {
	AppModal, ModalHeaderBar, ModalSaveFooter, MODAL_INPUT, MODAL_TEXTAREA, MODAL_SELECT_TRIGGER
} from "@/components/ui/modal";

export type AddMlsModalRefHandle = {
	open: () => void;
	close: () => void;
};

type ModalProps = {
	idWebsite: number,
	reloadMLSData: any
};

const AddMLSModal = forwardRef<AddMlsModalRefHandle, ModalProps>(({
	idWebsite, reloadMLSData 
}, ref) => {

	const store = useAppStore();
	const bwsTrialInfo = useAppSelector(state => state.getBWSTrialData) as TrialInfo;

	const [isAddMLSOpen, setIsAddMLSModal] = useState(false);
	const [loaderIcon, setLoaderIcon] = useState(false);
	const lastUpdatedInfo = getLastUpdatedInfo();

	useImperativeHandle(ref, () => {
		return {
			open: () => setIsAddMLSModal(true),
			close: () => setIsAddMLSModal(false)
		};
	});

	const [searchValue, setSearchValue] = useState<string>("");
	const [selectedMlsName, setSelectedMlsName] = useState("");
	const [mlsId, setMlsId] = useState(0);
	const [filteredOptions, setFilteredOptions] = useState([]);
	const [hasSearchData, setNoSearchData] = useState(false);
	const [isSearching, setIsSearching] = useState(false);

	const [addNewMLSModal, setAddNewMLSModal] = useState(0);
	const [isAddNewMLSOpen, setIsAddNewMLSModal] = useState(false);
	const [formData, setFormData] = useState<any | null>({
		name: "",
		phone: "",
		email: "",
		mlsName: "",
		serviceName: "",
		isMember: "",
		addtlnInfo: ""
	});
	const [errors, setErrors] = useState<any | null>({});
	const addMlsOfficeRef = useRef<AddMlsOfficeModalRefHandle>(null);

	useEffect(() => {
		setNoSearchData(false);
		setSearchValue("");
		setSelectedMlsName("");
		setFilteredOptions([]);
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [isAddMLSOpen]);

	useEffect(() => {
		setIsAddNewMLSModal(true);
		setFormData({});
		setErrors({});
	}, [addNewMLSModal]);

	useEffect(() => {
		const debounceTimer = setTimeout(() => {
			searchMLS(searchValue);
		}, 1000);

		return () => {
			clearTimeout(debounceTimer);
		};
	}, [searchValue]);

	// Clear the search loader as soon as results (or the "nothing found" flag) update.
	useEffect(() => {
		setIsSearching(false);
	}, [filteredOptions, hasSearchData]);

	const handleChange = (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
		const {
			name, value 
		} = e.target;

		setFormData((prevData: any) => {
			return {
				...prevData, [name]: value 
			};
		});

		if (value) {
			setErrors((prevData: any) => {
				return {
					...prevData, [name]: "" 
				};
			});
		}
	};

	const validate = (data: any) => {
		let newErrors: Record<string, any> = {} ;
		const usaPhoneRegex = /^(\+1[-.\s]?)?(\(\d{3}\)|\d{3})[-.\s]?\d{3}[-.\s]?\d{4}$/,
			emailRegex = /\S+@\S+\.\S+/;

		if (!data.name) {
			newErrors.name = "Name is required";
		}

		if (!data.phone) {
			newErrors.phone = "Phone is Required";
		}
		else if (data.phone && !usaPhoneRegex.test(data.phone)) {
			newErrors.phone = "Please enter valid phone number";
		}

		if (!data.email) {
			newErrors.email = "Email is Required";
		}
		else if (data.email && !emailRegex.test(data.email)) {
			newErrors.email = "Please enter valid email";
		}

		if (!data.mlsName) {
			newErrors.mlsName = "MLS Name is required";
		}

		if (!data.serviceName) {
			newErrors.serviceName = "Service Area is required";
		}

		return newErrors;
	};

	const handleInputChange = (value: any) => {
		setSearchValue(value);
		setIsSearching(Boolean(value));
	};

	const searchMLS = async (searchValue: any) => {
		if (searchValue) {
			const response = await fetch(
				"/api/mlsintegration/searchMLS",
				{
					method: "POST",
					headers: {
						"Content-Type": "application/json"
					},
					body: JSON.stringify({
						searchTerm: searchValue
					})
				}
			);

			if (response.ok) {
				const searchResponse = await response.json(),
					searchData = searchResponse?.data;

				setNoSearchData(false);
				setFilteredOptions(searchData);

				if (searchData.length === 0) {
					setNoSearchData(true);
				}
			}
		}
		else {
			setFilteredOptions([]);
		}
	};

	const handleSaveMLS = async (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault();

		const requestPayload = {
			idWebsite: idWebsite,
			idMls: mlsId,
			dataToSend: {
				meta: lastUpdatedInfo
			}
		};

		if (selectedMlsName !== "") {
			setLoaderIcon(true);

			try {
				const response = await fetch(
					"/api/mlsintegration/saveMLS",
					{
						method: "PUT",
						headers: {
							"Content-Type": "application/json"
						},
						body: JSON.stringify(requestPayload)
					});

				if (response.ok) {
					const paramsToDB = {
						IdMLS: mlsId,
						MlsName: selectedMlsName,
						IsNewMls: false
					};

					setLoaderIcon(false);
					setIsAddMLSModal(false);
					updateMLSApprovalStatus(mlsId, selectedMlsName);

					addMlsOfficeRef.current?.open(mlsId);

					saveMLSToDB(paramsToDB);
					setSelectedMlsName("");
				}
				else {
					setLoaderIcon(false);
					console.error("Failed to Save MLS");
				}
			}
			catch (error) {
				setLoaderIcon(false);
				console.error("Error saving MLS:", error);
			}
		}        
	};

	const handleSelectOption = (value: any) => {
		setSearchValue("");
		setSelectedMlsName(value.Name);
		setMlsId(value.IdMls);
		setFilteredOptions([]);
	};

	const handleSubmitMLS = async (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault();

		const newErrors = validate(formData);
		setErrors(newErrors);

		if (Object.keys(newErrors).length === 0) {
			setLoaderIcon(true);

			const requestPayload = {
				idWebsite: idWebsite,
				idMls: 0,
				dataToSend: {
					userName: formData.name,
					userPhone: formData.phone,
					userEmail: formData.email,
					mls: {
						name: formData.mlsName,
						generalServiceArea: formData.serviceName,
						isUserCurrentMember: formData.isMember === "YES"
					},
					additionalInformation: formData.info || "",
					active: true,
					meta: lastUpdatedInfo
				}
			};

			try {
				const response = await fetch(
					"/api/mlsintegration/createMLS",
					{
						method: "POST",
						headers: {
							"Content-Type": "application/json"
						},
						body: JSON.stringify(requestPayload)
					});

				if (response.ok) {
					const data = await response.json();
					const idMls = data?.Data?.idMls;
					const paramsToDB = {
						IdMLS: idMls,
						MlsName: formData.mlsName,
						IsNewMls: true
					};

					setLoaderIcon(false);
					setIsAddNewMLSModal(false);
					updateMLSApprovalStatus(idMls, formData.mlsName);
					saveMLSToDB(paramsToDB);
				}
				else {
					setLoaderIcon(false);
					console.error("Failed to Create MLS");
				}
			}
			catch (error) {
				setLoaderIcon(false);
				console.error("Error creating MLS:", error);
			}
		}
	};

	const updateMLSApprovalStatus = async(getIdMls: any, mlsName: any) => {

		const idStatus = bwsTrialInfo?.IsPaymentCompleted ? 3 : 1;
		const requestPayload = {
			idWebsite: idWebsite,
			idMls: getIdMls,
			idStatus: idStatus,
			aggrementDocumentUrl: "",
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
				reloadMLSData(idWebsite, getIdMls, mlsName, "AddMLS");
			}
			else {
				console.error("Failed to update MLS Approval Status");
			}
		}
		catch (error) {
			console.error("Error updating MLS Approval Status:", error);
		}
	};

	const saveMLSToDB = async(requestPayload: any) => {

		try {
			const response = await fetch(
				"/api/mlsintegration/saveMLSToDB",
				{
					method: "POST",
					headers: {
						"Content-Type": "application/json"
					},
					body: JSON.stringify(requestPayload)
				});

			if (response.ok) {
				store.dispatch(pushNotification({
					title: "MLS Integration",
					message: "MLS Notification Sent Successfully",
					type: "success"
				}));
			}
			else {
				store.dispatch(pushNotification({
					title: "MLS Integration",
					message: "MLS Notification not sent",
					type: "danger"
				}));
			}
		}
		catch (error) {
			console.error("Error saving MLS in DB:", error);
		}
	};

	return (
		<>
			<AppModal
				isDismissable={false}
				isKeyboardDismissDisabled={true}
				isOpen={isAddMLSOpen}
				onOpenChange={setIsAddMLSModal}
				onClose={() => setIsAddMLSModal(false)}
				baseClassName="w-[595px] max-w-[595px]"
				onClick={() => {
					setFilteredOptions([]);
					setNoSearchData(false);
					setSearchValue("");
				}}
			>
				<ModalContent>
					{onClose => (
						<>
							<form
								id="addMlsForm"
								onSubmit={handleSaveMLS}
								className="flex flex-col min-h-0 flex-1 overflow-hidden"
							>
								<ModalHeaderBar
									icon={<FontAwesomeIcon icon={faDatabase} />}
									title="Add Data Source"
									onClose={onClose}
								/>

								<ModalBody className="bg-[var(--modal-body)] min-h-0 flex-1 overflow-y-auto px-6 py-5">
									<div>
										<div className="flex text-11 text-crm-text mb-[15px]">
											Multiple Listing Services nationwide are integrated with Velocity, consistently updating listings and information. Search to find your MLS and select to add it as a data source for your website.
										</div>
										<div className="mb-[15px]">
											<Input
												type="text"
												placeholder="Enter MLS Name"
												classNames={{
													base: "border-[var(--border)]",
													input: [
														"bg-white",
														"rounded-md",
														"text-crm-text",
														"group-data-[has-value=true]:text-crm-text",
														"font-normal",
														"text-13",
														"placeholder:text-[var(--placeholder)]",
														"placeholder:font-normal",
														"placeholder:text-13",
														"data-[focus=true]:bg-white"
													],
													innerWrapper: "bg-white rounded-md",
													inputWrapper: [
														"w-full",
														"h-[37px]",
														"min-h-[37px]",
														"border-[var(--border)]",
														"bg-white",
														"hover:bg-white",
														"data-[focus=true]:bg-white",
														"data-[focus=true]:border-[var(--primary)]",
														"group-data-[focus=true]:bg-white",
														"data-[hover=true]:bg-white",
														"rounded-md",
														"border border-solid",
														"px-2"
													]
												}}
												startContent={<FontAwesomeIcon icon={faSearch} style={{
													fontSize: "12px", color: "#94a3b8", fontWeight: "400"
												}}/>}
												endContent={selectedMlsName ? <FontAwesomeIcon onClick={() => setSelectedMlsName("") } icon={faRemove} style={{
													fontSize: "12px", color: "#1e293b", fontWeight: "600", cursor: "pointer"
												}}/> : isSearching ? <span className="inline-block w-3.5 h-3.5 border-2 border-crm-border border-t-crm-primary rounded-full animate-spin" /> : ""}
												value={searchValue || selectedMlsName}
												onValueChange={handleInputChange}
												aria-label="Search MLS"
											/>
											{filteredOptions.length > 0 &&
												<div className="relative z-10">
													<ul
														className="border border-solid border-[var(--border)] bg-white w-full max-h-[215px] overflow-y-auto rounded-md mt-1"
													>
														{filteredOptions.map((option: any) => (
															<li
																key={option.IdMls}
																className="border-b border-solid border-[var(--border)] last:border-b-0 cursor-pointer py-1.5 px-[10px] text-13 text-crm-text leading-7 hover:bg-crm-header"
																onClick={() => handleSelectOption(option)}
															>
																{option.Name}
															</li>
														))}
													</ul>
												</div>
											}
											{ hasSearchData && (
												<div className="relative z-10">
													<ul className="border border-solid border-[var(--border)] bg-white w-full max-h-[215px] overflow-y-auto rounded-md mt-1">
														<li
															key="No Records"
															className="border-b border-solid border-[var(--border)] last:border-b-0 cursor-pointer py-1.5 px-[10px] text-13 text-crm-text leading-7 hover:bg-crm-header"
															onClick={ () => setNoSearchData(false) }
														>Nothing found</li>
													</ul>
												</div>
											)}
										</div>
										<div className="flex text-11 text-crm-text mb-[15px]">Can&apos;t Find Your MLS? Click <a
											className="text-crm-primary cursor-pointer font-semibold mx-[3px]"
											onClick={() => {
												setAddNewMLSModal(prev => prev + 1);
												setIsAddMLSModal(false);
											}}>here</a> and we will help you.</div>
									</div>
								</ModalBody>

								<ModalSaveFooter formId="addMlsForm" isDisabled={loaderIcon || !selectedMlsName} label="Save" accent />
							</form>
						</>
					)}
				</ModalContent>
			</AppModal>


			{ addNewMLSModal ? (
				<AppModal
					isDismissable={false}
					isKeyboardDismissDisabled={true}
					isOpen={isAddNewMLSOpen}
					onOpenChange={setIsAddNewMLSModal}
					baseClassName="w-[722px] max-w-[722px]"
				>
					<ModalContent>
						{onClose => (
							<>
								<form
									id="addNewMlsForm"
									onSubmit={handleSubmitMLS}
									className="flex flex-col min-h-0 flex-1 overflow-hidden"
								>
									<ModalHeaderBar
										icon={<FontAwesomeIcon icon={faDatabase} />}
										title="Add New MLS"
										onClose={onClose}
									/>

									<ModalBody className="bg-[var(--modal-body)] min-h-0 flex-1 overflow-y-auto px-6 py-5">
										<div>
											<div className="grid grid-cols-12 mb-[20px]">
												<div className="col-span-12 lg:col-span-4 pl-0">
													<label className="text-crm-text mt-[10px] mb-[10px] text-11 inline-block">* Name</label>
													<div className="flex">
														<input 
															type="text"
															id="name"
															name="name"
															value={formData.name ?? ""}
															onChange={handleChange}
															className={MODAL_INPUT}
														/>
													</div>
													{errors.name && <p className="text-red-500 text-10">{errors.name}</p>}
												</div>
												<div className="col-span-12 lg:col-span-4 pl-6">
													<label className="text-crm-text mt-[10px] mb-[10px] text-11 inline-block">* Phone</label>
													<div className="flex">
														<input
															type="text"
															id="phone"
															name="phone"
															value={formData.phone ?? ""}
															onChange={handleChange}
															className={MODAL_INPUT}
														/>
													</div>
													{errors.phone && <p className="text-red-500 text-10">{errors.phone}</p>}
												</div>
												<div className="col-span-12 lg:col-span-4 pl-6">
													<label className="text-crm-text mt-[10px] mb-[10px] text-11 inline-block">* Email</label>
													<div className="flex">
														<input
															id="text"
															name="email"
															value={formData.email ?? ""}
															onChange={handleChange}
															className={MODAL_INPUT}
														/>
													</div>
													{errors.email && <p className="text-red-500 text-10">{errors.email}</p>}
												</div>
												<div className="col-span-12 lg:col-span-4 pl-0">
													<label className="text-crm-text mt-[10px] mb-[10px] text-11 inline-block">* MLS Name</label>
													<div className="flex">
														<input
															type="text"
															id="mlsName"
															name="mlsName"
															value={formData.mlsName ?? ""}
															onChange={handleChange}
															className={MODAL_INPUT}
														/>
													</div>
													{errors.mlsName && <p className="text-red-500 text-10">{errors.mlsName}</p>}
												</div>
												<div className="col-span-12 lg:col-span-4 pl-6">
													<label className="text-crm-text mt-[10px] mb-[10px] text-11 inline-block">* MLS General Service Area</label>
													<div className="flex">
														<input
															type="text"
															id="serviceName"
															name="serviceName"
															value={formData.serviceName ?? ""}
															onChange={handleChange}
															className={MODAL_INPUT}
														/>
													</div>
													{errors.serviceName && <p className="text-red-500 text-10">{errors.serviceName}</p>}
												</div>
												<div className="col-span-12 lg:col-span-4 pl-6">
													<label className="text-crm-text mt-[10px] mb-[10px] text-11 inline-block">* Are You Currently a Member?</label>
													<div className="flex">
														<select
															id="isMember"
															name="isMember"
															value={formData.isMember ?? ""}
															onChange={handleChange}
															className={MODAL_SELECT_TRIGGER}
														>
															<option value="Yes">Yes</option>
															<option value="No">No</option>
														</select>
													</div>
												</div>
												<div className="col-span-12 pl-0">
													<label className="text-crm-text mt-[10px] mb-[10px] text-11 inline-block">Additional Information</label>
													<div className="flex">
														<textarea
															id="addtlnInfo"
															name="addtlnInfo"
															value={formData.addtlnInfo ?? ""}
															onChange={handleChange}
															rows={3}
															cols={50}
															className={MODAL_TEXTAREA}
														/>
													</div>
												</div>
											</div>
										</div>
									</ModalBody>

									<ModalSaveFooter formId="addNewMlsForm" isDisabled={loaderIcon} label="Submit" />
								</form>
							</>
						)}
					</ModalContent>
				</AppModal>
			) : "" }
		</>
	);
});

AddMLSModal.displayName = "AddMLSModal";

export default AddMLSModal;
