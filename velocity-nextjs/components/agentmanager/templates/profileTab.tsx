"use client";

import {
	useEffect, useState, useRef, ChangeEvent	
} from "react";
import { Input } from "@nextui-org/react";
import {
	agentInfo, contactDetails, mlsInfo, socialMedia, lastUpdatedInfo 
} from "../config/agent.config";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
	faCaretDown, faMobileAlt, faPhone, faPlusCircle, faRemove
} from "@fortawesome/free-solid-svg-icons";

import Image from "next/image";
import imageProxyLoader from "@/src/utils/imageLoader";

import PhoneTypeDropdown from "@/components/custom/phoneType/render";

export default function profileTab ({
	idWebsite,
	idAgent,
	data,
	errors,
	onInputChange,
	onRemoveLogo,
	onAddressUpdate,
	onPhoneTypeChange
} : {
	idWebsite: any,
	idAgent: any,
	data: any,
	errors: any,
	onInputChange: (_e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void,
	onRemoveLogo: (_imageId: string) => void,
	onAddressUpdate: (_data: any) => void,
	onPhoneTypeChange: (_type: string, _data: any) => void
}) {

	type contactType = "primary" | "secondary" | null;

	const phoneTypes = [
		{
			value: "Mobile", label: "Mobile", icon: faMobileAlt 
		},
		{
			value: "Work", label: "Work", icon: faPhone 
		}
	];

	const [profileTabData, setProfileTabData] = useState<any>(data || {});
	const [searchValue, setSearchValue] = useState<string>("");
	const [filteredOptions, setFilteredOptions] = useState([]);
	const [hasNoSearchData, setNoSearchData] = useState<any>(false);
	const [primaryPhoneSelected, setPrimaryPhoneSelected] = useState(phoneTypes[0]);
	const [secondaryPhoneSelected, setSecondaryPhoneSelected] = useState(phoneTypes[1]);
	const [openDropdown, setOpenDropdown] = useState<contactType>(null);
	const officeDropdownRef = useRef<HTMLDivElement>(null);

	const [tempOfficeName, setTempOfficeName] = useState(data?.officeName);
	const [officePlaceHolder, setOfficePlaceHolder] = useState("");

	useEffect(() => {
		onAddressUpdate(profileTabData);
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [profileTabData?.officeId]);

	useEffect(() => {
		setProfileTabData(data);
	}, [data]);

	useEffect(() => {
		const defaultPrimary = phoneTypes.find(option => option.value === profileTabData?.agentPrimaryPhoneType);

		setPrimaryPhoneSelected(defaultPrimary ?? phoneTypes[0]);

		onPhoneTypeChange("primary", profileTabData);
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [profileTabData?.agentPrimaryPhoneType]);

	useEffect(() => {
		const defaultSecondary = phoneTypes.find(option => option.value === profileTabData?.agentSecondaryPhoneType);

		setSecondaryPhoneSelected(defaultSecondary ?? phoneTypes[1]);

		onPhoneTypeChange("secondary", profileTabData);
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [profileTabData?.agentSecondaryPhoneType]);

	useEffect(() => {
		function handleClickOutside(e: MouseEvent) {
			if (
				officeDropdownRef.current && 
				!officeDropdownRef.current.contains(e.target as Node)
			) {
				setSearchValue("");
				setNoSearchData(false);
				setProfileTabData((prev: any) => {
					return {
						...prev,
						officeName: tempOfficeName
					};
				});
				setFilteredOptions([]);
			}
		}

		if (filteredOptions.length > 0 || hasNoSearchData) {
			document.addEventListener("mousedown", handleClickOutside);
		}
		
		return () => {
			document.removeEventListener("mousedown", handleClickOutside);
		};
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [filteredOptions, hasNoSearchData]);

	const handleChange = (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
		const target = e.target;
		const {
			name, value 
		} = target;

		if (target instanceof HTMLInputElement && target.type === "checkbox") {
			setProfileTabData((prev: any) => {
				return {
					...prev,
					[target.name]: target.checked 
				};
			});
		}
		else {
			setProfileTabData((prev: any) => {
				return {
					...prev,
					[name]: value 
				};
			});
		}

		onInputChange(e);
	};

	useEffect(() => {
		const debounceTimer = setTimeout(() => {
			if (searchValue) {
				searchOffice(searchValue);
			}
		}, 1000);

		return () => {
			clearTimeout(debounceTimer);
		};
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [searchValue]);

	const handleOfficeSelection = (value: any) => {
		setSearchValue(value);
	};

	const searchOffice = async (searchValue: any) => {
		const response = await fetch(
			"/api/agentmanager/searchOffice",
			{
				method: "POST",
				headers: {
					"Content-Type": "application/json"
				},
				body: JSON.stringify({
					IdWebsite: idWebsite,
					SearchValue: searchValue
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
		else {
			setFilteredOptions([]);
		}
	};

	const formatAddress = (item: any) => {
		const address = item.address ? item.address + ", " : "",
			city = item.city ? item.city + ", " : "",
			state = item.state ? item.state : "",
			addressWithoutZip = address + city + state;

		const postalLine = addressWithoutZip;

		return postalLine;
	};

	const handleSelectOption = (office: any) => {
		const city = office.city ? office.city + ", " : "",
			state = office.state ? office.state : "",
			zip = office.zip ? " " + office.zip : "";
		const addressWithZip = city + state + zip;

		setSearchValue("");
		setFilteredOptions([]);

		setProfileTabData((prev: any) => {
			return {
				...prev,
				officeId: office.mlsOfficeId || "",
				officeName: office.name || "",
				streetAddress: office.address || "",
				cityStateZip: addressWithZip || ""
			};
		});
	};

	const handleOfficeDropdown = () => {
		setOfficePlaceHolder("Type to search");
		setTempOfficeName(profileTabData.officeName);

		setProfileTabData((prev: any) => {
			return {
				...prev,
				officeName: ""
			};
		});

		searchOffice("");
	};

	const handlePhoneTypeChange = (type: string, option: any) => {
		if (type === "primary") {
			setPrimaryPhoneSelected(option);

			setProfileTabData((prev: any) => {
				return {
					...prev,
					agentPrimaryPhoneType: option.value
				};
			});
		}

		if (type === "secondary") {
			setSecondaryPhoneSelected(option);

			setProfileTabData((prev: any) => {
				return {
					...prev,
					agentSecondaryPhoneType: option.value
				};
			});
		}
	};

	return (
		<div>
			<section className="mb-5">
				<div className="flex justify-between border border-b-[#ccc] border-t-0 border-r-0 border-l-0 mt-2 mb-[6px]">
					<div className="mb-[10px] pl-0 text-[11px] text-[#738094] font-semibold uppercase tracking-[.5px]">
						NAME
					</div>
					<label className="mb-[10px] pl-0 flex items-center gap-[5px] text-[11px] text-[#94a3b8] font-semibold uppercase tracking-[.5px] cursor-pointer">
						<span>FEATURED</span>
						<input
							type="checkbox"
							name="isFeaturedAgent"
							className="h-4 w-4 accent-[#5a52e0] cursor-pointer"
							checked={profileTabData.isFeaturedAgent}
							onChange={handleChange}
						/>
					</label>
				</div>

				<div className="grid grid-cols-12 gap-y-6">
					{agentInfo.map((field, i) => (
						<div key={field.id || i} className="col-span-12 lg:col-span-4" style={{paddingLeft: field.id === "firstName" ? "0px" : "24px"}}>
							<label htmlFor={field.label} className="text-[#94a3b8] mb-[8px] text-[11px] font-semibold uppercase tracking-[.5px] inline-block">
								{field.label}
							</label>
							<div className="flex">
								<input
									id={field.id}
									type="text"
									name={field.id}
									value={profileTabData?.[field.id] ?? ""}
									onChange={handleChange}
									className="bg-[#fff] flex-grow rounded-md text-[#555] text-[13px] border border-[#d4d4e8] focus:outline-[#5a52e0] inline-block leading-9 pl-3" 
								/>
							</div>

							{errors[field.id] && (
								<p className="text-[10px] font-semibold text-[var(--danger)]">{errors[field.id]}</p>
							)}
						</div>
					))}
				</div>
			</section>

			<section className="mb-5">
				<div className="grid grid-cols-12 gap-y-6">
					<div className="col-span-12 pl-0 text-[11px] text-[#738094] font-semibold uppercase tracking-[.5px] border border-b-[#ccc] border-t-0 border-r-0 border-l-0 mt-2 mb-[6px]">
						<p className="mb-[10px]">CONTACT</p>
					</div>

					{contactDetails.map((field, i) => (
						<div key={field.id || i} className="col-span-12 lg:col-span-4" style={{paddingLeft: field.id === "agentPrimaryPhone" ? "0px" : "24px"}}>
							<label htmlFor={field.label} className="text-[#94a3b8] mb-[8px] text-[11px] font-semibold uppercase tracking-[.5px] inline-block">
								{field.label}
							</label>
							<div className="flex">
								<input
									id={field.id}
									type="text"
									name={field.id}
									value={profileTabData?.[field.id] ?? ""}
									onChange={handleChange}
									className="bg-[#fff] flex-grow rounded-md text-[#555] text-[13px] border border-[#d4d4e8] border-r-0 focus:outline-[#5a52e0] inline-block leading-9 pl-3"
									style={{width: field.id === "agentSecondaryPhone" ? "120px" : "auto" }}
								/>
								
								{field.id === "agentPrimaryPhone" && (
									<PhoneTypeDropdown
										open={openDropdown === "primary"}
										setOpen={() => setOpenDropdown(openDropdown === "primary" ? null : "primary")}
										selected={primaryPhoneSelected}
										phoneTypes={phoneTypes}
										onSelect={option => handlePhoneTypeChange("primary", option)}
									/>
								)}
								{field.id === "agentSecondaryPhone" && (
									<PhoneTypeDropdown
										open={openDropdown === "secondary"}
										setOpen={() => setOpenDropdown(openDropdown === "secondary" ? null : "secondary")}
										selected={secondaryPhoneSelected}
										phoneTypes={phoneTypes}
										onSelect={option => handlePhoneTypeChange("secondary", option)}
									/>
								)}
							</div>
								
							{errors[field.id] && (
								<p className="text-[10px] font-semibold text-[var(--danger)]">{errors[field.id]}</p>
							)}
						</div>
					))}
				</div>
			</section>

			<section className="mb-5">
				<div className="flex justify-between border border-b-[#ccc] border-t-0 border-r-0 border-l-0 mt-2 mb-[6px]">
					<div className="mb-[10px] pl-0 text-[11px] text-[#738094] font-semibold uppercase tracking-[.5px]">
						ADDRESS
					</div>
					{idAgent === 0 && (
						<div className="mb-[10px] pl-0 text-[10px] text-[#000c5b] font-bold cursor-pointer">Add Office +</div>
					)}
				</div>

				<div className="grid grid-cols-12 gap-y-6">
					<div className="col-span-12 lg:col-span-4">
						<label htmlFor="officeName" className="text-[#94a3b8] mb-[8px] text-[11px] font-semibold uppercase tracking-[.5px] inline-block">
							* Office Name
						</label>
						<div 
							ref={officeDropdownRef}
						>
							<Input
								type="text"
								name="officeName"
								placeholder={officePlaceHolder}
								aria-label="Search Office"
								classNames={{
									base: "border-[#d4d4e8]",
									input: [
										"bg-white",
										"text-[#555]",
										"group-data-[has-value=true]:text-[#555]",
										"font-normal",
										"text-[13px]",
										"placeholder:text-[var(--placeholder)]",
										"placeholder:font-normal",
										"placeholder:text-[13px]",
										"data-[focus=true]:bg-white"
									],
									innerWrapper: "bg-transparent",
									inputWrapper: [
										"w-full",
										"h-[38px]",
										"min-h-[38px]",
										"border-[#d4d4e8]",
										"bg-white",
										"hover:bg-white",
										"data-[focus=true]:bg-white",
										"group-data-[focus=true]:bg-white",
										"data-[hover=true]:bg-white",
										"data-[focus=true]:border-[var(--primary)]",
										"rounded-[6px]",
										"border border-solid",
										"px-3"
									]
								}}
								onFocus={handleOfficeDropdown}
								endContent={<FontAwesomeIcon
									icon={faCaretDown}
									style={{
										fontSize: "12px", color: "var(--icon-indigo)", fontWeight: "600", cursor: "pointer"
									}}
									onClick={() => { 
										handleOfficeDropdown();
									}} />
								}
								value={searchValue || profileTabData?.officeName}
								onValueChange={handleOfficeSelection}
							/>
							{filteredOptions.length > 0 &&  
								<div className="relative z-10">
									<ul className="absolute border border-solid border-[#d7d7d7] border-t-0 bg-[#fff] max-h-[215px] overflow-y-auto">
										{filteredOptions.map((option: any) => (
											<li
												key={option.office.mlsOfficeId}
												className="text-[#666] border border-solid border-[#d7d7d7] border-t-0 border-l-0 cursor-pointer pt-[5px] pb-[3px] px-[5px] text-xs leading-4"
												onClick={() => {
													handleSelectOption(option.office);
												}}
											>
												<div className="text-[11px] font-bold">{option.office.name}</div>
												<div className="text-[12px]">{formatAddress(option.office)}</div>
											</li>
										))} 
									</ul>
								</div>
							} 
							{hasNoSearchData && (
								<div className="relative z-10">
									<ul className="absolute border border-solid border-[#68a6ce] bg-[#fff] max-h-[215px] overflow-y-auto">
										<li
											key="No Records"
											className="border border-solid border-[#d9d9d9] cursor-pointer py-0 px-[10px] text-xs leading-7"
											onClick={() => setNoSearchData(false)}
										>Nothing found</li>
									</ul>
								</div>
							)}
							{errors.officeName && (
								<p className="text-[10px] font-semibold text-[var(--danger)]">{errors.officeName}</p>
							)}
						</div>
					</div>
					<div className="col-span-12 lg:col-span-4 pl-[24px]">
						<label htmlFor="officeName" className="text-[#94a3b8] mb-[8px] text-[11px] font-semibold uppercase tracking-[.5px] inline-block">
							Street Address
						</label>
						<div className="flex">
							<input
								id="streetAddress"
								type="text"
								name="streetAddress"
								value={profileTabData.streetAddress}
								onChange={handleChange}
								className="bg-[#f9f9f9] flex-grow rounded-md text-[#555] text-[13px] border border-[#d4d4e8] inline-block leading-9 pl-3 cursor-not-allowed"
								readOnly
							/>
						</div>
					</div>
					<div className="col-span-12 lg:col-span-4 pl-[24px]">
						<label htmlFor="officeName" className="text-[#94a3b8] mb-[8px] text-[11px] font-semibold uppercase tracking-[.5px] inline-block">
							City, State Zip
						</label>
						<div className="flex">
							<input
								id="cityStateZip"
								type="text"
								name="cityStateZip"
								value={profileTabData.cityStateZip}
								onChange={handleChange}
								className="bg-[#f9f9f9] flex-grow rounded-md text-[#555] text-[13px] border border-[#d4d4e8] inline-block leading-9 pl-3 cursor-not-allowed"
								readOnly
							/>
						</div>
					</div>
				</div>
			</section>

			{ idAgent !== 0 && (
				<section className="mb-5">
					<div className="grid grid-cols-12 gap-y-6">
						<div className="col-span-12 pl-0 text-[11px] text-[#738094] font-semibold uppercase tracking-[.5px] border border-b-[#ccc] border-t-0 border-r-0 border-l-0 mt-2 mb-[6px]">
							<p className="mb-[10px]">MLS LINK</p>
						</div>

						{mlsInfo.map((field, i) => (
							<div key={field.id || i}
								className={field.id === "mlsName" ? "col-span-12 lg:col-span-8" : "col-span-12 lg:col-span-4"}
								style={{paddingLeft: field.id === "mlsName" ? "0px" : "24px"}}
							>
								<label htmlFor={field.label} className="text-[#94a3b8] mb-[8px] text-[11px] font-semibold uppercase tracking-[.5px] inline-block">
									{field.label}
								</label>
								<div className="flex">
									<input
										id={field.id}
										type="text"
										name={field.id}
										value={profileTabData?.[field.id] ?? ""}
										className="bg-[#f9f9f9] flex-grow rounded-md text-[#555] text-[13px] border border-[#d4d4e8] inline-block leading-9 pl-3 cursor-not-allowed" 
										readOnly
									/>
								</div>
							</div>
						))}
					</div>
				</section>
			)}
			
			<section className="mb-5">
				<div className="grid grid-cols-12 gap-y-6">
					<div className="col-span-12 pl-0 text-[11px] text-[#738094] font-semibold uppercase tracking-[.5px] border border-b-[#ccc] border-t-0 border-r-0 border-l-0 mt-2 mb-[6px]">
						<p className="mb-[10px]">ABOUT</p>
					</div>

					<div className="col-span-12 lg:col-span-8">
						<label htmlFor="about" className="text-[#94a3b8] mb-[8px] text-[11px] font-semibold uppercase tracking-[.5px] inline-block">
							Biography
						</label>
						<div className="flex">
							<textarea
								id="biography"
								name="biography"
								rows={10}
								cols={10}
								value={profileTabData?.biography}
								onChange={handleChange}
								className="bg-[#fff] flex-grow rounded-md text-[#555] text-[13px] border border-[#d4d4e8] focus:outline-[#5a52e0] inline-block leading-6 pl-3 resize-none" 
							/>
						</div>
						
					</div>
					<div key="agentPhoto" className="col-span-12 lg:col-span-4 pl-[24px]">
						<label htmlFor="agentPhoto" className="text-[#94a3b8] mb-[8px] text-[11px] font-semibold uppercase tracking-[.5px] inline-block">
							Agent Photo
						</label>
						<div className="bg-[#fff] relative">
							<label>
								<input
									id="agentPhoto"
									name="agentPhoto"
									type="file"
									onChange={onInputChange}
									className="hidden"
								/>
								{!profileTabData?.agentPhoto && (
									<div className="text-center p-[15px] pt-[28px] h-[235px] border-3 border-dashed border-[#979797] text-[#999] text-xs">
										Drag & Drop or Click + to Load Image File
										<p className="absolute top-[45%] left-[45%]">
											<FontAwesomeIcon
												icon={faPlusCircle} 
												className="text-2xl cursor-pointer opacity-60 hover:text-[#91a1c1]"
											/>
										</p>
									</div>
								)}
							</label>

							{profileTabData?.agentPhoto && (
								<>
									<div className="relative block">
										<span>
											<FontAwesomeIcon icon={faRemove} onClick={() => onRemoveLogo("agentPhoto")} className="absolute top-[10px] right-[10px] w-[15px] h-[15px] bg-[#ccc] text-[#000c5b] text-xs text-center pointer" />
										</span>
										<Image
											loader={imageProxyLoader}
											alt="agentPhoto"
											src={profileTabData?.agentPhoto}
											height={32}
											width={330}
											className={"w-auto h-auto "}
										/>
									</div>
								</>
							)}
						</div>
					</div>
				</div>
			</section>

			<section className="mb-5">
				<div className="grid grid-cols-12 gap-y-6">
					<div className="col-span-12 pl-0 text-[11px] text-[#738094] font-semibold uppercase tracking-[.5px] border border-b-[#ccc] border-t-0 border-r-0 border-l-0 mt-2 mb-[6px]">
						<p className="mb-[10px]">SOCIAL MEDIA</p>
					</div>

					{socialMedia.map((field, i) => (
						<div key={field.id || i} className="col-span-12 lg:col-span-4" style={{paddingLeft: field.id === "facebookUrl" || field.id === "linkedInURL" ? "0px" : "24px"}}>
							<label htmlFor={field.label} className="text-[#94a3b8] mb-[8px] text-[11px] font-semibold uppercase tracking-[.5px] inline-block">
								{field.label}
							</label>
							<div className="flex">
								<input
									id={field.id}
									type="text"
									name={field.id}
									value={profileTabData?.[field.id] ?? ""}
									onChange={handleChange}
									className="bg-[#fff] flex-grow rounded-md text-[#555] text-[13px] border border-[#d4d4e8] focus:outline-[#5a52e0] inline-block leading-9 pl-3" 
								/>
							</div>
								
							{errors[field.id] && (
								<p className="text-[10px] font-semibold text-[var(--danger)]">{errors[field.id]}</p>
							)}
						</div>
					))}
				</div>
			</section>

			<section className="mb-5">
				<div className="grid grid-cols-12 gap-y-6">
					<div className="col-span-12 pl-0 text-[11px] text-[#738094] font-semibold uppercase tracking-[.5px] border border-b-[#ccc] border-t-0 border-r-0 border-l-0 mt-2 mb-[6px]">
						<p className="mb-[10px]">LAST UPDATED</p>
					</div>

					{lastUpdatedInfo.map((field, i) => (
						<div key={field.id || i} className="col-span-12 lg:col-span-4" style={{paddingLeft: field.id === "updatedDate" ? "0px" : "24px"}}>
							<label htmlFor={field.label} className="text-[#94a3b8] mb-[8px] text-[11px] font-semibold uppercase tracking-[.5px] inline-block">
								{field.label}
							</label>
							<div className="flex">
								<input
									id={field.id}
									type="text"
									name={field.id}
									value={profileTabData?.[field.id]}
									className="bg-[#f9f9f9] flex-grow rounded-md text-[#555] text-[13px] border border-[#d4d4e8] inline-block leading-9 pl-3 cursor-not-allowed"
									readOnly
								/>
							</div>
						</div>
					))}
				</div>
			</section>
		</div>
	);
}
