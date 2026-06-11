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

export default function AboutUsTab ({
	data,
	onInputChange,
	onRemoveLogo
} : {
	data: any,
	onInputChange: (_e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void,
	onRemoveLogo: (_imageId: string) => void
}) {

	const [aboutusData, setAboutusData] = useState<any>(data);

	useEffect(() => {
		setAboutusData(data);
	}, [data]);

	const handleChange = (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
		const {
			name, value 
		} = e.target;

		setAboutusData((prev: any) => {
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
					<div className="col-span-12">
						<label className="text-[#58585a] mt-[10px] mb-[10px] text-[11px] inline-block">Title</label>
						<div className="flex">
							<input
								type="text"
								id="aboutTitle"
								name="aboutTitle"
								value={aboutusData?.aboutTitle}
								onChange={handleChange}
								className="bg-[#fff] flex-grow rounded-sm text-[#858585] text-xs border border-[#d7d7d7] focus:outline-[#68a6ce] inline-block leading-9 pl-1" 
							/>
						</div>
					</div>
					
					<div className="col-span-12">
						<label className="text-[#58585a] mt-[10px] mb-[10px] text-[11px] inline-block">Text</label>
						<div className="flex">
							<textarea
								id="aboutContent"
								name="aboutContent"
								rows={7}
								cols={10}
								value={aboutusData?.aboutContent}
								onChange={handleChange}
								className="bg-[#fff] flex-grow rounded-sm text-[#858585] text-xs border border-[#d7d7d7] focus:outline-[#68a6ce] inline-block leading-6 pl-1 resize-none" 
							/>
						</div>
					</div>

					<div className="col-span-12">
						<label className="text-[#58585a] mt-[10px] mb-[10px] text-[11px] inline-block">Image</label>
						<div className="bg-[#fff] relative">
							<label>
								<input
									id="aboutImage"
									className="js-select-image hidden"
									name="aboutImage"
									type="file"
									onChange={onInputChange}
								/>
								{!aboutusData?.aboutImage && (
									<div className="text-center p-[15px] h-[234px] border-3 border-dashed border-[#979797] text-[#999] text-xs">
										<div className="text-[#999] text-xs mt-8 ">Drag & Drop or Click + to Load Image File</div>
										<p className="absolute top-[40%] left-1/2">
											<FontAwesomeIcon
												icon={faPlusCircle} 
												className="text-2xl cursor-pointer opacity-60 hover:text-[#91a1c1]"
											/>
										</p>
									</div>
								)}
							</label>

							{aboutusData?.aboutImage && (
								<div className="relative w-full h-[234px]">
									<span>
										<FontAwesomeIcon icon={faRemove} onClick={() => onRemoveLogo("aboutImage")} className="absolute top-[10px] right-[10px] w-[15px] h-[15px] bg-[#ccc] text-[#000c5b] text-xs text-center cursor-pointer z-10" />
									</span>
									<Image
										loader={imageProxyLoader}
										alt="About Image"
										src={`${aboutusData.aboutImage}?bestFit=true&permitphotoenlargement=true `}
										fill
										sizes="w-full"
										className="object-contain"
									/>
								</div>
							)}
						</div>
					</div>
				</div>
			</section>
		</div>
	);
}
