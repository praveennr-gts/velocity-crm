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
import AddTestimonial, { AddTestimonialModalRefHandle } from "../modals/addTestimonial";
import DeleteTestimonialModal from "../modals/deleteTestimonial";

export default function testimonialsTab ({
	testimonialData,
	onTestimonialUpdate
} : {
	testimonialData: any,
    onTestimonialUpdate: (_newdata: any, _action: string) => void
}) {

	const addTestimonialRef = useRef < AddTestimonialModalRefHandle > (null);
	const [testimonialsTabData, setTestimonialsTabData] = useState<any>(testimonialData || []);

	useEffect(() => {
		setTestimonialsTabData(testimonialData);
	}, [testimonialData]);

	const columns = [ {
		label: "Name",
		key: "Name",
		name: "Name",
		width: 150,
		orderable: false
	}, {
		label: "Date",
		key: "DatePublished",
		name: "DatePublished",
		width: 230,
		orderable: false
	}, {
		label: "Testimonial",
		key: "Content",
		name: "Content",
		width: 250,
		orderable: false
	}, {
		label: "",
		key: "Actions",
		name: "Actions",
		width: 50
	}];

	const rows = testimonialsTabData?.map((tabData: any, index: number) => {
		const dateFormatted = tabData?.datePublished ? formatDateToMMDDYYYY(tabData.datePublished) : "";

		return {
			"Key": index+1,
			"id": tabData?.id,
			"name": tabData?.name,
			"datePublished": tabData?.datePublished,
			"content": tabData?.content,
			"calendarDate": dateFormatted
		};
	});

	const renderCell = React.useCallback((data: any, columnKey: any) => {
		const cellValue = data[columnKey];

		let defaultBtnStyle = "p-[5px] rounded-sm min-w-92 h-[25px] w-[25px]";

		switch (columnKey) {
			case "Name":
				return (
					<div className="pl-2 max-w-[150px] overflow-ellipsis overflow-hidden whitespace-nowrap">{data.name}</div>
				);
			case "DatePublished":
				return (
					<div>{data.calendarDate}</div>
				);
			case "Content":
				return (
					<div className="max-w-[200px] overflow-ellipsis overflow-hidden whitespace-nowrap">{data.content}</div>
				);
			case "Actions":
				return (
					<>
						<div className="flex justify-end pr-2">
							<div className="mr-2 ml-2">
								<Button radius="none" title="Edit Testimonial" aria-label="Edit Testimonial" className={"bg-[#a2a2a2] hover:bg-[#000c57] " + defaultBtnStyle}
									onPress={() => {
										addTestimonialRef.current?.open(data);
									}}
								>
									<FontAwesomeIcon icon={faEdit} color="#fff" size="xs" />
								</Button>
							</div>
							<div>
								<DeleteTestimonialModal 
									testimonialId={data.id}
									isDeleteTestimonialConfirmed={handleDeleteTestimonialData}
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

	const handleAddTestimonialData = (data: any) => {
		onTestimonialUpdate(data, "add");
	};

	const handleDeleteTestimonialData = (id: any) => {
		onTestimonialUpdate(id, "delete");
	};

	return (
		<>
			<div className="px-[15px]">
				<section className="mb-5">
					<div className="flex justify-between border border-b-[#ccc] border-t-0 border-r-0 border-l-0 mt-2 mb-[6px]">
						<div className="mb-[10px] pl-0 text-[10px] text-[#58585a] font-bold">
						TESTIMONIALS
						</div>

						<div
							className="text-[10px] text-[#000c5b] cursor-pointer"
							onClick={() => {
								addTestimonialRef.current?.open(null);
							}}>Add Testimonial +</div>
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
								align={column.name === "Name" || column.name === "Content" ? "start" : "center"}
								className={column.name === "Name" ? "pl-2" : ""}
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

					<AddTestimonial
						ref={addTestimonialRef}
						onAddTestimonial={handleAddTestimonialData}
					/>
				</section>
			</div>
		</>
	);
}
