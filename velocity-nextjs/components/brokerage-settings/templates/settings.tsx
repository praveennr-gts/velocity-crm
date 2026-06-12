"use client";

import {
	useEffect, useState, ChangeEvent
} from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
	faPlusCircle, faRemove
} from "@fortawesome/free-solid-svg-icons";

import Image from "next/image";
import imageProxyLoader from "@/src/utils/imageLoader";

import {
	brokerInfo, mainOffice, idxLeadRecipient, contactUsRecipient, brokerageLogos, favIcon, brandingLogo, socialMedia, lastUpdatedInfo 
} from "../config/config";

type ImageUploadProps = {
	field: {
		id: string;
		label: string;
	}
};

export default function SettingsTab ({
	data,
	errors,
	onInputChange,
	onRemoveLogo
} : {
	data: any,
	errors: any,
	onInputChange: (_e: ChangeEvent<HTMLInputElement>) => void,
	onRemoveLogo: (_imageId: string) => void
}) {

	const [settingsTabData, setSettingsTabData] = useState<any>(data);

	useEffect(() => {
		setSettingsTabData(data);
	}, [data]);

	const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
		const {
			name, value 
		} = e.target;

		setSettingsTabData((prev: any) => {
			return {
				...prev,
				[name]: value 
			};
		});

		onInputChange(e); // notify parent
	};

	const ImageUpload = ({ field }: ImageUploadProps) => (
		<div className="bg-[#fff] relative">
			<label>
				<input
					id={field.id}
					name={field.id}
					type="file"
					onChange={onInputChange}
					className="hidden"
				/>
				{!settingsTabData?.[field.id] && (
					<div className="text-center p-[15px] h-[120px] border-3 border-dashed border-[#979797] text-[#999] text-xs">
						Drag & Drop or Click + to Load Image File
						<p className="absolute top-[40%] left-1/2">
							<FontAwesomeIcon
								icon={faPlusCircle} 
								className="text-2xl cursor-pointer opacity-60 hover:text-[#91a1c1]"
							/>
						</p>
					</div>
				)}
			</label>

			{settingsTabData?.[field.id] && (
				<div className="relative w-full h-[120px]">
					<span>
						<FontAwesomeIcon icon={faRemove} onClick={() => onRemoveLogo(field.id)} className="absolute top-[10px] right-[10px] w-[15px] h-[15px] bg-[#ccc] text-[#000c5b] text-xs text-center cursor-pointer z-10" />
					</span>
					<Image
						loader={imageProxyLoader}
						alt={field.id}
						src={`${settingsTabData?.[field.id]}?bestFit=true&permitphotoenlargement=true`}
						fill
						sizes="w-full"
						className="object-contain"
					/>
				</div>
			)}
		</div>
	);

	return (
		<div className="px-[15px]">
			<section className="mb-5">
				<div className="grid grid-cols-12">
					<div className="col-span-12 pl-0 text-[10px] text-[#58585a] font-bold border border-b-[#ccc] border-t-0 border-r-0 border-l-0 mt-3 mb-[6px]">
						<p className="mb-[10px]">BROKER INFORMATION</p> {settingsTabData.name}
					</div>

					{brokerInfo.map((field, i) => (
						<div key={field.id || i} className="col-span-12 lg:col-span-4" style={{paddingLeft: field.id === "brokerageName" || field.id === "executivePrimaryPhone" ? "0px" : "24px"}}>
							<label htmlFor={field.label} className="text-[#58585a] mt-[10px] mb-[10px] text-[11px] inline-block">
								{field.label}
							</label>
							<div className="flex">
								<input
									id={field.id}
									type="text"
									name={field.id}
									value={settingsTabData?.[field.id] ?? ""}
									onChange={handleChange}
									className="bg-[#fff] flex-grow rounded-sm text-[#858585] text-xs border border-[#d7d7d7] focus:outline-[#68a6ce] inline-block leading-9 pl-1" 
								/>
							</div>

							{errors[field.id] && (
								<p className="text-red-500 text-[10px]">{errors[field.id]}</p>
							)}
						</div>
					))}
				</div>
			</section>

			<section className="mb-5">
				<div className="grid grid-cols-12">
					<div className="col-span-12 pl-0 text-[10px] text-[#58585a] font-bold border border-b-[#ccc] border-t-0 border-r-0 border-l-0 mt-2 mb-[6px]">
						<p className="mb-[10px]">MAIN OFFICE</p>
					</div>

					{mainOffice.map((field, i) => (
						<div key={field.id || i} className="col-span-12 lg:col-span-4" style={{paddingLeft: field.id === "officeAddress" || field.id === "officeZipCode" ? "0px" : "24px"}}>
							<label htmlFor={field.label} className="text-[#58585a] mt-[10px] mb-[10px] text-[11px] inline-block">
								{field.label}
							</label>
							<div className="flex">
								<input
									id={field.id}
									type="text"
									name={field.id}
									value={settingsTabData?.[field.id] ?? ""}
									onChange={handleChange}
									className="bg-[#fff] flex-grow rounded-sm text-[#858585] text-xs border border-[#d7d7d7] focus:outline-[#68a6ce] inline-block leading-9 pl-1" 
								/>
							</div>
								
							{errors[field.id] && (
								<p className="text-red-500 text-[10px]">{errors[field.id]}</p>
							)}
						</div>
					))}
				</div>
			</section>

			<section className="mb-5">
				<div className="grid grid-cols-12">
					<div className="col-span-12 pl-0 text-[10px] text-[#58585a] font-bold border border-b-[#ccc] border-t-0 border-r-0 border-l-0 mt-2 mb-[6px]">
						<p className="mb-[10px]">IDX LEAD RECIPIENT</p>
					</div>

					{idxLeadRecipient.map((field, i) => (
						<div key={field.id || i} className="col-span-12 lg:col-span-4" style={{paddingLeft: field.id === "idxName" ? "0px" : "24px"}}>
							<label htmlFor={field.label} className="text-[#58585a] mt-[10px] mb-[10px] text-[11px] inline-block">
								{field.label}
							</label>
							<div className="flex">
								<input
									id={field.id}
									type="text"
									name={field.id}
									value={settingsTabData?.[field.id] ?? ""}
									onChange={handleChange}
									className="bg-[#fff] flex-grow rounded-sm text-[#858585] text-xs border border-[#d7d7d7] focus:outline-[#68a6ce] inline-block leading-9 pl-1" 
								/>
							</div>
								
							{errors[field.id] && (
								<p className="text-red-500 text-[10px]">{errors[field.id]}</p>
							)}
						</div>
					))}
				</div>
			</section>

			<section className="mb-5">
				<div className="grid grid-cols-12">
					<div className="col-span-12 pl-0 text-[10px] text-[#58585a] font-bold border border-b-[#ccc] border-t-0 border-r-0 border-l-0 mt-2 mb-[6px]">
						<p className="mb-[10px]">CONTACT US RECIPIENT</p>
					</div>

					{contactUsRecipient.map((field, i) => (
						<div key={field.id || i} className="col-span-12 lg:col-span-4" style={{paddingLeft: field.id === "contactPhone" ? "0px" : "24px"}}>
							<label htmlFor={field.label} className="text-[#58585a] mt-[10px] mb-[10px] text-[11px] inline-block">
								{field.label}
							</label>
							<div className="flex">
								<input
									id={field.id}
									type="text"
									name={field.id}
									value={settingsTabData?.[field.id] ?? ""}
									onChange={handleChange}
									className="bg-[#fff] flex-grow rounded-sm text-[#858585] text-xs border border-[#d7d7d7] focus:outline-[#68a6ce] inline-block leading-9 pl-1" 
								/>
							</div>
								
							{errors[field.id] && (
								<p className="text-red-500 text-[10px]">{errors[field.id]}</p>
							)}
						</div>
					))}
				</div>
			</section>

			<section className="mb-5">
				<div className="grid grid-cols-12">
					<div className="col-span-12 pl-0 text-[10px] text-[#58585a] font-bold border border-b-[#ccc] border-t-0 border-r-0 border-l-0 mt-2 mb-[6px]">
						<p className="mb-[10px]">BROKERAGE LOGOS</p>
					</div>

					{brokerageLogos.map((field, i) => (
						<div key={field.id || i} className="col-span-6" style={{paddingLeft: field.id === "darkLogo" ? "0px" : "24px"}}>
							<label htmlFor={field.label} className="text-[#58585a] mt-[10px] mb-[10px] text-[11px] inline-block">
								{field.label}
							</label>

							<ImageUpload
								key={field.id}
								field={field}
							/>
						</div>
					))}
				</div>
			</section>

			<section className="mb-5">
				<div className="grid grid-cols-12">
					<div className="col-span-12 pl-0 text-[10px] text-[#58585a] font-bold border border-b-[#ccc] border-t-0 border-r-0 border-l-0 mt-2 mb-[6px]">
						<p className="mb-[10px]">Favicon</p>
					</div>

					{favIcon.map((field, i) => (
						<div key={field.id || i} className="col-span-6" style={{paddingLeft: field.id === "favIcon" ? "0px" : "24px"}}>
							<label htmlFor={field.label} className="text-[#58585a] mt-[10px] mb-[10px] text-[11px] inline-block">
								{field.label}
							</label>

							<ImageUpload
								key={field.id}
								field={field}
							/>
						</div>
					))}
				</div>
			</section>

			<section className="mb-5">
				<div className="grid grid-cols-12">
					<div className="col-span-12 pl-0 text-[10px] text-[#58585a] font-bold border border-b-[#ccc] border-t-0 border-r-0 border-l-0 mt-2 mb-[6px]">
						<p className="mb-[10px]">Velocity CRM</p>
					</div>

					{brandingLogo.map((field, i) => (
						<div key={field.id || i} className="col-span-6" style={{paddingLeft: field.id === "brandingLogo" ? "0px" : "24px"}}>
							<label htmlFor={field.label} className="text-[#58585a] mt-[10px] mb-[10px] text-[11px] inline-block">
								{field.label}
							</label>

							<ImageUpload
								key={field.id}
								field={field}
							/>
						</div>
					))}
				</div>
			</section>

			<section className="mb-5">
				<div className="grid grid-cols-12">
					<div className="col-span-12 pl-0 text-[10px] text-[#58585a] font-bold border border-b-[#ccc] border-t-0 border-r-0 border-l-0 mt-2 mb-[6px]">
						<p className="mb-[10px]">SOCIAL MEDIA</p>
					</div>

					{socialMedia.map((field, i) => (
						<div key={field.id || i} className="col-span-12 lg:col-span-4" style={{paddingLeft: field.id === "facebookUrl" || field.id === "linkedInURL" ? "0px" : "24px"}}>
							<label htmlFor={field.label} className="text-[#58585a] mt-[10px] mb-[10px] text-[11px] inline-block">
								{field.label}
							</label>
							<div className="flex">
								<input
									id={field.id}
									type="text"
									name={field.id}
									value={settingsTabData?.[field.id] ?? ""}
									onChange={handleChange}
									className="bg-[#fff] flex-grow rounded-sm text-[#858585] text-xs border border-[#d7d7d7] focus:outline-[#68a6ce] inline-block leading-9 pl-1" 
								/>
							</div>
								
							{errors[field.id] && (
								<p className="text-red-500 text-[10px]">{errors[field.id]}</p>
							)}
						</div>
					))}
				</div>
			</section>

			<section className="mb-5">
				<div className="grid grid-cols-12">
					<div className="col-span-12 pl-0 text-[10px] text-[#58585a] font-bold border border-b-[#ccc] border-t-0 border-r-0 border-l-0 mt-2 mb-[6px]">
						<p className="mb-[10px]">LAST UPDATED</p>
					</div>

					{lastUpdatedInfo.map((field, i) => (
						<div key={field.id || i} className="col-span-12 lg:col-span-4" style={{paddingLeft: field.id === "updatedDate" ? "0px" : "24px"}}>
							<label htmlFor={field.label} className="text-[#58585a] mt-[10px] mb-[10px] text-[11px] inline-block">
								{field.label}
							</label>
							<div className="flex">
								<input
									id={field.id}
									type="text"
									name={field.id}
									value={settingsTabData?.[field.id]}
									className="bg-[#f9f9f9] flex-grow rounded-sm text-[#858585] text-xs border border-[#d7d7d7] focus:outline-[#68a6ce] inline-block leading-9 pl-1 cursor-not-allowed"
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
