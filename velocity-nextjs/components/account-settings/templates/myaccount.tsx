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
	Button
} from "@nextui-org/react";

// import Loader from "@/components/custom/loader/render";

// import {
// // userProfilePic
// } from "../config/config";

export default function SettingsTab ({
	data,
	// errors,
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

	return (
		<div className="px-[15px]">

			<section className="mb-5">
				<div className="grid grid-cols-12">
					<div className="col-span-12 pl-0 text-[10px] text-[#58585a] font-bold border border-b-[#ccc] border-t-0 border-r-0 border-l-0 mt-2 mb-[6px]">
						<p className="mb-[10px] uppercase">Master user account</p>
					</div>

				</div>
				
				<div className="grid grid-flow-col grid-rows-1 gap-3">
					
					<div key="Name" className="col-span-12">
						<label htmlFor="Name" className="text-[#58585a] mt-[10px] mb-[10px] text-[11px] inline-block">
						* Name
						</label>
						<div className="flex">
							<input
								id="Name"
								type="text"
								name="Name"
								value={settingsTabData?.Name ?? ""}
								onChange={handleChange}
								className="bg-[#fff] flex-grow rounded-sm text-[#858585] text-xs border border-[#d7d7d7] focus:outline-[#68a6ce] inline-block leading-9 pl-1" 
							/>
						</div>
							
						{/* {errors[field.id] && (
						<p className="text-red-500 text-[10px]">{errors[field.id]}</p>
					)} */}
					</div>

					<div key="Email" className="col-span-12">
						<label htmlFor="Email" className="text-[#58585a] mt-[10px] mb-[10px] text-[11px] inline-block">
						* Email
						</label>
						<div className="flex">
							<input
								id="Email"
								type="text"
								name="Email"
								value={settingsTabData?.Email ?? ""}
								onChange={handleChange}
								className="bg-[#fff] flex-grow rounded-sm text-[#858585] text-xs border border-[#d7d7d7] focus:outline-[#68a6ce] inline-block leading-9 pl-1" 
							/>
						</div>
							
						{/* {errors[field.id] && (
						<p className="text-red-500 text-[10px]">{errors[field.id]}</p>
					)} */}
					</div>

					<div key="Password" className="col-span-12">
						<label htmlFor="Password" className="text-[#58585a] mt-[10px] mb-[10px] text-[11px] inline-block">
						Password
						</label>
						<div className="flex">
							<Button color="primary"
							// disabled={loaderIcon}
								type="submit"
								className="rounded-sm bg-[#92a2c1] hover:bg-[#92a2c1] data-[hover=true]:bg-[#92a2c1] data-[hover=true]:opacity-100 text-[#ffffff] text-center min-w-full h-[24px] text-[10px] font-semibold uppercase tracking-widest"
							>
								{/* { loaderIcon ? <Loader /> : "" } Change Password */}
							Change Password
							</Button>
						</div>
							
						{/* {errors[field.id] && (
						<p className="text-red-500 text-[10px]">{errors[field.id]}</p>
					)} */}
					</div>

					<div key="userPhoto" className="col-span-6 row-span-3">
						<label htmlFor="userPhoto" className="text-[#58585a] mt-[10px] mb-[10px] text-[11px] inline-block">
							Photo
						</label>
						<div className="bg-[#efefef] relative text-center">
							<label>
								<input
									id="userPhoto"
									name="userPhoto"
									type="file"
									onChange={onInputChange}
									className="hidden"
								/>
								{!settingsTabData?.userPhoto && (
									<div className="text-center px-4 py-10 w-[205px] h-[205px] border-3 border-dashed border-[#979797] text-[#999] bg-white text-xs rounded-full inline-block">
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

							{settingsTabData?.userPhoto && (
								<>
									<div className="relative block">
										<span>
											<FontAwesomeIcon icon={faRemove} onClick={() => onRemoveLogo("userPhoto")} className="absolute top-[10px] right-[10px] w-[15px] h-[15px] bg-[#ccc] text-[#000c5b] text-xs text-center pointer" />
										</span>
										<Image
											loader={imageProxyLoader}
											alt="userPhoto"
											src={settingsTabData?.userPhoto}
											height={32}
											width={330}
											className={ "w-auto h-auto "}
										/>
									</div>
								</>
							)}
						</div>
					</div>
				</div>
			</section>
			
		</div>
	);
}
