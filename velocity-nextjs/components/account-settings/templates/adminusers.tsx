"use client";

import {
	// useEffect,
	// useState, 
	ChangeEvent 
} from "react";
// import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
// import {
// 	faPlusCircle, faRemove
// } from "@fortawesome/free-solid-svg-icons";

import { Link } from "@nextui-org/link";
// import Image from "next/image";
// import imageProxyLoader from "@/src/utils/imageLoader";

export default function AboutUsTab ({
	data
	// onInputChange
} : {
	data: any,
	onInputChange: (_e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void,
	onRemoveLogo: (_imageId: string) => void
}) {

	// const [aboutusData, setAdminUsersData] = useState<any>(data);

	// useEffect(() => {
	// 	setAdminUsersData(data);
	// }, [data]);

	// const handleChange = (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
	// 	const {
	// 		name, value 
	// 	} = e.target;

	// 	setAdminUsersData((prev: any) => {
	// 		return {
	// 			...prev,
	// 			[name]: value 
	// 		};
	// 	});

	// 	onInputChange(e); // notify parent
	// };
	
	console.log(data);

	return (
		<div className="px-[15px]">
			<section className="mb-5">
				<div className="grid grid-cols-12">

					<div className="col-span-12 pl-0 text-[10px] text-[#58585a] font-bold border border-b-[#ccc] border-t-0 border-r-0 border-l-0 mt-2 mb-[6px] grid grid-flow-col">
						<p className="mb-[10px] uppercas col-start-1">
							ADMIN USER ACCOUNTS
						</p>

						<Link
							color="foreground"
							href="#"
							size="sm"
							className="mb-[10px] text-[10px] font-normal text-DarkNavyBlue block text-right"
						>
							Add User +
						</Link>
					</div>

					<div className="col-span-12">
						User Table goes here
					</div>
					
				</div>
			</section>
		</div>
	);
}
