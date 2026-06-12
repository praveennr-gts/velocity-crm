"use client";

import React, {
	useState, useEffect, useRef, FormEvent, useImperativeHandle, forwardRef, ChangeEvent
} from "react";

import {
	Modal, ModalContent, ModalHeader, ModalBody, ModalFooter, Button
} from "@nextui-org/react";
import {
	Input
} from "@nextui-org/react";

import {
	useAppSelector, useAppStore 
} from "@/store/hooks";
import Image from "next/image";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
	faRemove, faSearch 
} from "@fortawesome/free-solid-svg-icons";

import { TrialInfo } from "@/interfaces/components/MlsIntegration/IGetBWSTrialInfo";
import { pushNotification } from "@/store/slices/NotificationsModule";
import Loader from "@/components/custom/loader/render";
import imageProxyLoader from "@/src/utils/imageLoader";
import { getLastUpdatedInfo } from "@/src/utils/client-side";
import { AddMlsOfficeModalRefHandle } from "./addMLSOffice";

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
			<Modal
				isDismissable={false}
				isKeyboardDismissDisabled={true}
				isOpen={isAddMLSOpen}
				onOpenChange={setIsAddMLSModal}
				onClose={() => setIsAddMLSModal(false)}
				className="absolute top-0 rounded w-[595px] max-w-[595px] overflow-y-visible"
				classNames={{
					closeButton:"text-[#000000] font-bold text-[20px] opacity-30 hover:bg-transparent hover:text-[#000000] hover:opacity-75"
				}}
				onClick={() => {
					setFilteredOptions([]);
					setNoSearchData(false);
					setSearchValue("");
				}}
			>
				<ModalContent>
					{() => (
						<>
							<form
								onSubmit={handleSaveMLS}
							>
								<ModalHeader className="flex flex-col justify-center gap-1 bg-[#e7e7e8] text-sm font-bold h-[45px] px-[10px] py-[13px]">
									<>
										<div className="text-[#5f5f5f] uppercase inline-block">
											<Image
												loader={imageProxyLoader}
												alt="Data Source"
												src={"https://s3.amazonaws.com/gabriels-velocity.xcelerate-us/assets/Velocity/svg/icon-database-solid.svg"}
												height={16}
												width={18}
												className={"w-[18px] h-[16px] mr-[4px] bg-no-repeat inline-block"}
											/> Add Data Source
										</div>
									</>
								</ModalHeader>
						
								<ModalBody className="bg-[#f9f9f9] pt-[10px] px-[5px] pb-[4px]" >
									<div className="px-[15px]">
										<div className="flex text-[11px] text-[#58585a] mb-[15px]">
											Multiple Listing Services nationwide are integrated with Velocity, consistently updating listings and information. Search to find your MLS and select to add it as a data source for your website.
										</div>
										<div className="mb-[15px]">
											<Input
												type="text"
												placeholder="Enter MLS Name"
												classNames={{
													base: "border-[#d2d2d2]",
													input: [
														"bg-[#fff]",
														"rounded-none",
														"text-[#666]",
														"group-data-[has-value=true]:text-[#666]",
														"font-normal",
														"text-[11px]",
														"placeholder:text-[#b2b2b2]",
														"placeholder:font-normal",
														"placeholder:text-[11px]",
														"data-[focus=true]:bg-[#fff]"
													],
													innerWrapper: "bg-[#fff] rounded-none",
													inputWrapper: [
														"w-full",
														"h-[37px]",
														"min-h-[37px]",
														"border-[#d2d2d2]",
														"bg-[#fff]",
														"hover:bg-[#fff]",
														"data-[focus=true]:bg-[#fff]",
														"group-data-[focus=true]:bg-[#fff]",
														"data-[hover=true]:bg-[#fff]",
														"rounded-none",
														"border border-solid",
														"px-2"
													]
												}}
												startContent={<FontAwesomeIcon icon={faSearch} style={{
													fontSize: "12px", color: "#b2b2b2", fontWeight: "400"
												}}/>}
												endContent={selectedMlsName ? <FontAwesomeIcon onClick={() => setSelectedMlsName("") } icon={faRemove} style={{
													fontSize: "12px", color: "#000", fontWeight: "600", cursor: "pointer"
												}}/> : ""}
												value={searchValue || selectedMlsName}
												onValueChange={handleInputChange}
												aria-label="Search MLS"
											/>
											{filteredOptions.length > 0 &&  
												<div className="relative z-10">
													<ul
														className="absolute border border-solid border-[#68a6ce] bg-[#fff] w-full max-h-[215px] overflow-y-auto"
													>
														{filteredOptions.map((option: any) => (
															<li
																key={option.IdMls}
																className="border border-solid border-[#d9d9d9] cursor-pointer py-0 px-[10px] text-xs leading-7"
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
													<ul className="absolute border border-solid border-[#68a6ce] bg-[#fff] w-full max-h-[215px] overflow-y-auto">
														<li
															key="No Records"
															className="border border-solid border-[#d9d9d9] cursor-pointer py-0 px-[10px] text-xs leading-7"
															onClick={ () => setNoSearchData(false) }
														>Nothing found</li>
													</ul>
												</div>
											)}
										</div>
										<div className="flex text-[11px] text-[#58585a] mb-[15px]">Can&apos;t Find Your MLS? Click <a 
											className="text-[#000c5b] cursor-pointer font-semibold mx-[3px]"
											onClick={() => {
												setAddNewMLSModal(prev => prev + 1);
												setIsAddMLSModal(false);
											}}>here</a> and we will help you.</div>
									</div>
								</ModalBody>

								<ModalFooter className="flex justify-center bg-[#ccc] h-[46px] py-[10px]">
									<Button 
										type="submit"
										disabled={loaderIcon}
										className="rounded-sm bg-[#000c5b] hover:bg-[#000c5b] data-[hover=true]:bg-[#000c5b] data-[hover=true]:opacity-100 text-[#ffffff] text-center min-w-[92px] h-[26px] text-[10px] font-semibold uppercase"
									>
										{ loaderIcon ? <Loader /> : "" } Save
									</Button>
								</ModalFooter>
							</form>
						</>
					)}
				</ModalContent>
			</Modal>


			{ addNewMLSModal ? (
				<Modal
					isDismissable={false}
					isKeyboardDismissDisabled={true}
					isOpen={isAddNewMLSOpen}
					onOpenChange={setIsAddNewMLSModal}
					className="absolute top-0 rounded w-[722px] max-w-[722px] overflow-y-visible"
					classNames={{
						closeButton:"text-[#000000] font-bold text-[20px] opacity-30 hover:bg-transparent hover:text-[#000000] hover:opacity-75"
					}}
				>
					<ModalContent>
						{() => (
							<>
								<form
									onSubmit={handleSubmitMLS}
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
												/> Add New MLS
											</div>
										</>
									</ModalHeader>
						
									<ModalBody className="bg-[#f9f9f9] pt-[10px] px-[5px] pb-[4px]">
										<div className="px-[15px]">
											<div className="grid grid-cols-12 mb-[20px]">
												<div className="col-span-12 lg:col-span-4 pl-0">
													<label className="text-[#58585a] mt-[10px] mb-[10px] text-[11px] inline-block">* Name</label>
													<div className="flex">
														<input 
															type="text"
															id="name"
															name="name"
															value={formData.name ?? ""}
															onChange={handleChange}
															className="bg-[#fff] flex-grow rounded-sm text-[#858585] text-xs border border-[#d7d7d7] focus:outline-[#68a6ce] inline-block leading-9 pl-[5px]" 
														/>
													</div>
													{errors.name && <p className="text-red-500 text-[10px]">{errors.name}</p>}
												</div>
												<div className="col-span-12 lg:col-span-4 pl-6">
													<label className="text-[#58585a] mt-[10px] mb-[10px] text-[11px] inline-block">* Phone</label>
													<div className="flex">
														<input
															type="text"
															id="phone"
															name="phone"
															value={formData.phone ?? ""}
															onChange={handleChange}
															className="bg-[#fff] flex-grow rounded-sm text-[#858585] text-xs border border-[#d7d7d7] focus:outline-[#68a6ce] inline-block leading-9 pl-[5px]" 
														/>
													</div>
													{errors.phone && <p className="text-red-500 text-[10px]">{errors.phone}</p>}
												</div>
												<div className="col-span-12 lg:col-span-4 pl-6">
													<label className="text-[#58585a] mt-[10px] mb-[10px] text-[11px] inline-block">* Email</label>
													<div className="flex">
														<input
															id="text"
															name="email"
															value={formData.email ?? ""}
															onChange={handleChange}
															className="bg-[#fff] flex-grow rounded-sm text-[#858585] text-xs border border-[#d7d7d7] focus:outline-[#68a6ce] inline-block leading-9 pl-[5px]"
														/>
													</div>
													{errors.email && <p className="text-red-500 text-[10px]">{errors.email}</p>}
												</div>
												<div className="col-span-12 lg:col-span-4 pl-0">
													<label className="text-[#58585a] mt-[10px] mb-[10px] text-[11px] inline-block">* MLS Name</label>
													<div className="flex">
														<input
															type="text"
															id="mlsName"
															name="mlsName"
															value={formData.mlsName ?? ""}
															onChange={handleChange}
															className="bg-[#fff] flex-grow rounded-sm text-[#858585] text-xs border border-[#d7d7d7] focus:outline-[#68a6ce] inline-block leading-9 pl-[5px]"
														/>
													</div>
													{errors.mlsName && <p className="text-red-500 text-[10px]">{errors.mlsName}</p>}
												</div>
												<div className="col-span-12 lg:col-span-4 pl-6">
													<label className="text-[#58585a] mt-[10px] mb-[10px] text-[11px] inline-block">* MLS General Service Area</label>
													<div className="flex">
														<input
															type="text"
															id="serviceName"
															name="serviceName"
															value={formData.serviceName ?? ""}
															onChange={handleChange}
															className="bg-[#fff] flex-grow rounded-sm text-[#858585] text-xs border border-[#d7d7d7] focus:outline-[#68a6ce] inline-block leading-9 pl-[5px]"
														/>
													</div>
													{errors.serviceName && <p className="text-red-500 text-[10px]">{errors.serviceName}</p>}
												</div>
												<div className="col-span-12 lg:col-span-4 pl-6">
													<label className="text-[#58585a] mt-[10px] mb-[10px] text-[11px] inline-block">* Are You Currently a Member?</label>
													<div className="flex">
														<select
															id="isMember"
															name="isMember"
															value={formData.isMember ?? ""} 
															onChange={handleChange}
															className="bg-[#fff] flex-grow rounded-sm text-[#858585] text-xs border border-[#d7d7d7] focus:outline-[#68a6ce] inline-block py-[10px] px-[4px]"
														>
															<option value="Yes">Yes</option>
															<option value="No">No</option>
														</select>
													</div>
												</div>
												<div className="col-span-12 pl-0">
													<label className="text-[#58585a] mt-[10px] mb-[10px] text-[11px] inline-block">Additional Information</label>
													<div className="flex">
														<textarea
															id="addtlnInfo"
															name="addtlnInfo"
															value={formData.addtlnInfo ?? ""}
															onChange={handleChange}
															rows={3}
															cols={50}
															className="bg-[#fff] flex-grow rounded-sm text-[#858585] text-xs border border-[#d7d7d7] focus:outline-[#68a6ce] inline-block leading-9 pl-[5px] resize-none"
														/>
													</div>
												</div>
											</div>
										</div>
									</ModalBody>

									<ModalFooter className="flex justify-center bg-[#ccc] h-[46px] py-[10px] rounded-sm">
										<Button
											type="submit"
											disabled={loaderIcon}
											className="rounded-sm bg-[#000c5b] hover:bg-[#000c5b] data-[hover=true]:bg-[#000c5b] data-[hover=true]:opacity-100 text-[#ffffff] text-center min-w-[92px] h-[26px] text-[10px] font-semibold uppercase"
										>
											{ loaderIcon ? <Loader /> : "" } Submit
										</Button>
									</ModalFooter>
								</form>
							</>
						)}
					</ModalContent>
				</Modal>
			) : "" }
		</>
	);
});

AddMLSModal.displayName = "AddMLSModal";

export default AddMLSModal;
