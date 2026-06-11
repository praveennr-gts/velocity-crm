"use client";

import React, {
	useEffect, useState, useRef
} from "react";

import {
	Table,
	TableHeader,
	TableColumn,
	TableBody,
	TableRow,
	TableCell,
	Button
} from "@nextui-org/react";

import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faEdit } from "@fortawesome/free-solid-svg-icons";

import { formatDateToMMDDYYYY } from "@/src/utils/client-side";
import AddPress, { AddPressModalRefHandle } from "../modals/addPress";
import DeletePressModal from "../modals/deletePress";

import Image from "next/image";
import imageProxyLoader from "@/src/utils/imageLoader";

export default function pressTab ({
	pressData,
	onPressUpdate
} : {
	pressData: any,
    onPressUpdate: (_newdata: any, _action: string) => void
}) {

	const addPressRef = useRef < AddPressModalRefHandle > (null);
	const [pressTabData, setPressTabData] = useState<any>(pressData || []);

	useEffect(() => {
		setPressTabData(pressData);
	}, [pressData]);

	const columns = [ {
		label: "Title",
		key: "Title",
		name: "Title",
		width: 250,
		orderable: false
	}, {
		label: "Source",
		key: "Source",
		name: "Source",
		width: 150,
		orderable: false
	}, {
		label: "Date",
		key: "DatePublished",
		name: "DatePublished",
		width: 50,
		orderable: false
	}, {
		label: "",
		key: "Actions",
		name: "Actions",
		width: 50
	}];

	const rows = pressTabData?.map((tabData: any, index: number) => {
		const dateFormatted = tabData?.datePublished ? formatDateToMMDDYYYY(tabData.datePublished) : "";

		return {
			"Key": index+1,
			"id": tabData?.id,
			"title": tabData?.title,
			"imageThumbnail": tabData?.imageThumbnail === "" ? null : tabData?.imageThumbnail,
			"source": tabData?.source,
			"datePublished": tabData?.datePublished,
			"articleUrl": tabData?.articleUrl,
			"content": tabData?.content,
			"calendarDate": dateFormatted
		};
	});

	const renderCell = React.useCallback((data: any, columnKey: any) => {
		const cellValue = data[columnKey];
        
		let defaultBtnStyle = "p-[5px] rounded-sm min-w-92 h-[25px] w-[25px]";

		const noImage = "https://s3.amazonaws.com/gabriels-velocity.xcelerate-us/assets/templatestudio/no-image.png";
        
		switch (columnKey) {
			case "Title":
				return (
					<>
						<div className="flex items-center">
							<Image
								loader={imageProxyLoader}
								alt={data.title}
								src={data?.imageThumbnail ?? noImage}
								height={38}
								width={54}
								className={"w-[54px] h-[38px] leading-8 rounded-none mr-[5px] flex-shrink-0"}
								unoptimized
							/>
							<div className="pl-1 max-w-[250px] overflow-ellipsis overflow-hidden whitespace-nowrap">{data.title}</div>
						</div>
					</>
				);
			case "Source":
				return (
					<div>{data.source}</div>
				);
			case "DatePublished":
				return (
					<div>{data.calendarDate}</div>
				);
			case "Actions":
				return (
					<>
						<div className="flex justify-end pr-2">
							<div className="mr-2 ml-2">
								<Button radius="none" title="Edit Press" aria-label="Edit Press" className={"bg-[#a2a2a2] hover:bg-[#000c57] " + defaultBtnStyle}
									onPress={() => {
										addPressRef.current?.open(data);
									}}
								>
									<FontAwesomeIcon icon={faEdit} color="#fff" size="xs" />
								</Button>
							</div>
							<div>
								<DeletePressModal 
									pressId={data.id}
									isDeletePressConfirmed={handleDeletePressData}
								/>
							</div>
						</div>
					</>
				);                
			default:
				return cellValue;
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	const handleAddPressData = (data: any) => {
		onPressUpdate(data, "add");
	};

	const handleDeletePressData = (id: any) => {
		onPressUpdate(id, "delete");
	};

	return (
		<>
			<div className="px-[15px]">
				<section className="mb-5">
					<div className="flex justify-between border border-b-[#ccc] border-t-0 border-r-0 border-l-0 mt-2 mb-[6px]">
						<div className="mb-[10px] pl-0 text-[10px] text-[#58585a] font-bold">
						PRESS
						</div>

						<div
							className="text-[10px] text-[#000c5b] cursor-pointer"
							onClick={() => {
								addPressRef.current?.open(null);
							}}>Add Press +</div>
					</div>

					<Table
						isStriped
						removeWrapper
						aria-label="Agent Management"
						shadow="none"
						radius={"none"}
						className="gap-0 rounded-none z-0 border border-solid border-[#d7d7d7] mt-5"
						classNames={{
							wrapper: "p-0",
							th: "bg-[#e8e8e8] text-[#8d8d8d] text-[11px] font-bold rounded-none data-[hover=true]:text-[#8d8d8d] p-0 first:rounded-none last:rounded-none",
							thead: "rounded-none h-[34px]",
							td: "text-[11px] p-0",
							tr:  `
                            data-[first=true]:bg-[#f6f8fb]
                            data-[odd=true]:bg-[#ffffff]
                            data-[middle=true]:bg-[#f6f8fb]
                            data-[last=true]:bg-[#f6f8fb]
                            text-[#58585a]
                            text-[11px]
                            h-[40px]
                        `,
							sortIcon: "opacity-100"
						}}
					>
						<TableHeader columns={columns}>
							{column => <TableColumn
								key={column.name}
								align={column.name === "Title" ? "start" : "center"}
								className={column.name === "Title" ? "pl-16" : ""}
								width={column.width}
								allowsSorting={column.orderable}
							>
								{column.label}
							</TableColumn>}
						</TableHeader>
						<TableBody
							items={rows}
							emptyContent={<div className="text-[11px] text-[#58585a]">No matching records found</div>}
						>
							{(item: any) => (
								<TableRow key={item.Key}>
									{columnKey => (<TableCell>{renderCell(item, columnKey)}</TableCell>)}
								</TableRow>
							)}
						</TableBody>
					</Table>

					<AddPress
						ref={addPressRef}
						onAddPress={handleAddPressData}
					/>
				</section>
			</div>
		</>
	);
}
