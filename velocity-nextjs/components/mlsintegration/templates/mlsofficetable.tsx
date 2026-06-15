"use client";

import React, { 
	useEffect, useRef, useState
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
import {
	faSpinner, faClose
} from "@fortawesome/free-solid-svg-icons";

import {
	LastUpdatedInfo, MlsOffice
} from "@/interfaces/components/MlsIntegration/IGetOfficesByMlsAndWebsite";

import { formatDateTime } from "@/src/utils/client-side";

import AddMlsOfficeModal, { AddMlsOfficeModalRefHandle } from "../modals/addMLSOffice";
import DeleteOfficeModal, { DeleteOfficeModalRefHandle } from "../modals/deleteOffice";

export default function TableView ({
	curIdWebsite,
	selectedMlsId,
	selectedMlsName,
	isMlsCoOrdinator
} : {
	curIdWebsite: number,
	selectedMlsId: any,
	selectedMlsName: any,
	isMlsCoOrdinator: boolean}
) {

	const [isLoading, setIsLoading] = useState(false);
	const [mlsOfficeData, setMlsOfficeData] = useState<MlsOffice[]>([]);
	const [lastUpdatedBy, setLastUpdatedBy] = useState<LastUpdatedInfo>();
	const [idWebsite, setIdWebsite] = useState<any>(curIdWebsite);

	interface SortDescriptor {
		column: string;
		direction: "ascending" | "descending";
	}

	const [sortDescriptor, setSortDescriptor] = useState<SortDescriptor>({
		column: "officeId",
		direction: "descending"
	});

	const addMlsOfficeRef = useRef<AddMlsOfficeModalRefHandle>(null);
	const deleteOfficeRef = useRef<DeleteOfficeModalRefHandle>(null);

	useEffect(() => {
		setMlsOfficeData([]);
		setIdWebsite(curIdWebsite);
		getMlsOfficesData(curIdWebsite, "officeId", "desc");
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [selectedMlsId]);

	const getMlsOfficesData = async (idWebsite: any, column: any, sortOrder: any, autoOpen = true) => {
		if (selectedMlsId) {
			const requestPayload = {
				idWebsite: parseInt(idWebsite),
				idMls: parseInt(selectedMlsId),
				sortBy: column,
				sortOrder: sortOrder
			};

			setIsLoading(true);
			setMlsOfficeData([]);

			const response = await fetch(
				"/api/mlsintegration/getOfficesByMlsAndWebsite",
				{
					method: "POST",
					headers: {
						"Content-Type": "application/json"
					},
					body: JSON.stringify(requestPayload)
				}
			);

			if (response.ok) {
				setIsLoading(false);

				const responseBE = await response.json(),
					getMlsOfficesData = responseBE?.data,
					lastUpdatedInfo = getMlsOfficesData?.lastUpdatedInfo || null,
					officesList = getMlsOfficesData?.mlsOffices || [];

				// Only auto-open on the initial MLS selection load, not after save/delete refreshes.
				if (autoOpen && getMlsOfficesData?.totalCount === 0 && !isMlsCoOrdinator) {
					addMlsOfficeRef.current?.open(selectedMlsId);
				}

				setLastUpdatedBy(lastUpdatedInfo);
				setMlsOfficeData(officesList);
			}
			else {
				console.error("Failed to get officesbymlsandwebsite");
			}

			setIsLoading(false);
		}
	};

	const handleSortChange = (descriptor: any) => {
		setSortDescriptor(descriptor);

		const { 
			column, direction 
		} = descriptor;
		const sortOrder = direction === "descending" ? "desc" : "asc";

		getMlsOfficesData(idWebsite, column, sortOrder);
	};

	const columns = [{
		label: "Office ID",
		key: "OfficeId",
		name: "officeId",
		width: "80px",
		orderable: true
	}, {
		label: "Office Name",
		key: "OfficeName",
		name: "officeName",
		width: "120px",
		orderable: true
	}, {
		label: "Office Address",
		key: "OfficeAddress",
		name: "officeAddress",
		width: "140px",
		orderable: true
	}, {
		label: "",
		key: "Actions",
		name: "Actions",
		width: "20px",
		orderable: false
	}];

	const rows = mlsOfficeData?.map((data: any, index: any) => {
		return {
			"key": index+1,
			"idWebsite": idWebsite,
			"officeId": data.office.Id,
			"officeName": data.office.name,
			"officeAddress": data.office?.address,
			"officeCity": data.office?.city,
			"officeState": data.office?.state,
			"mlsOfficeId": data.office?.mlsOfficeId
		};
	});

	const renderCell = React.useCallback((data: any, columnKey: any) => {

		const cellValue = data[columnKey];
		const address = data.officeAddress ? data.officeAddress + ", " : "",
			city = data.officeCity ? data.officeCity : "",
			state = data.officeState ? ", " + data.officeState : "",
			fullAddress = address + city + state;

		switch (columnKey) {
			case "officeId":
				return (
					<div className="text-[#58585a] pl-[10px]">{data.officeId}</div>
				);
			case "officeName":
				return (
					<div className="text-[#58585a]">{data.officeName}</div>
				);
			case "officeAddress":
				return (
					<div className="text-[#58585a]">{fullAddress}</div>
				);
			case "Actions":
				return (
					<>
						{ !isMlsCoOrdinator && (
							<div className="flex">
								<div className="mr-2">
									<Button color="default" radius="none"
										onPress={() => {
											deleteOfficeRef.current?.open(data);
										}}
										className="bg-[#ccc] p-[5px] rounded-sm min-w-92 h-[20px] w-[20px] hover:bg-[#000c57]"
									>
										<FontAwesomeIcon icon={faClose} color="#fff" size="sm"  />
									</Button>
								</div>
							</div>
						)}
					</>
				);
			default:
				return cellValue;
		}
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	return (
		<section>
			<div className="flex justify-between items-center mt-[22px] pb-[19px] pl-[10px] pr-[18px] leading-4">
				<div>
					<div className="text-[#000c5b] text-[13px] font-bold">{selectedMlsName}</div>
					{lastUpdatedBy !== null && (
						<div className="text-[#aaa] text-[11px] font-normal capitalize">Last Updated: {lastUpdatedBy?.name} 
							{lastUpdatedBy?.date ? formatDateTime(lastUpdatedBy?.date) : ""}
						</div>
					)}                    
				</div>
				{ !isMlsCoOrdinator && (
					<div className="flex items-end">
						<Button color="default" radius="sm"
							onPress={() => {
								addMlsOfficeRef.current?.open(selectedMlsId);
							}}
							className="flex justify-around content-around uppercase font-bold text-white text-[10px] bg-[#91a1c1] pt-[7px] pr-0 pb-[8px] pl-0 rounded-sm min-w-[100px] h-[30px] cursor-pointer"
						>
							Add Office <span className="text-[16px] ">+</span>
						</Button>
					</div>
				)}
			</div>

			<Table
				isStriped
				removeWrapper
				aria-label="MLS Office Table"
				shadow="none"
				radius={"none"}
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
						h-[34px]
					`,
					sortIcon: "opacity-100"
				}}
				sortDescriptor={sortDescriptor}
				onSortChange={handleSortChange}
			>
				<TableHeader columns={columns}>
					{column => <TableColumn
						key={column.name}
						align={column.name === "DataStatus" ? "center" : "start"} 
						className={column.name === "officeId" ? "p-3" : ""}
						allowsSorting={column.orderable}
						style={{width:`${column.width}`}}
					>
						{column.label}
					</TableColumn>}
				</TableHeader>
				<TableBody
					isLoading={isLoading}
					loadingContent={<>
						<span><FontAwesomeIcon icon={faSpinner} color="#707070" className="animate-spin text-[25px] mr-[4px]" /></span>
						<span className="text-xs text-[#707070]">Loading...</span>
					</>}					
					items={rows}
					emptyContent={<div className="text-[11px] text-[#58585a]">No records found.</div>}
				>
					{item => (
						<TableRow key={item.key}>
							{columnKey => (<TableCell>{renderCell(item, columnKey)}</TableCell>)}
						</TableRow>
					)}
				</TableBody>
			</Table>

			<AddMlsOfficeModal
				ref={addMlsOfficeRef}
				idWebsite={idWebsite}
				isOfficeAdded={() => getMlsOfficesData(idWebsite, "officeId", "desc", false)}
			/>

			<DeleteOfficeModal
				ref={deleteOfficeRef}
				idWebsite={idWebsite}
				isOfficeDeleted={() => getMlsOfficesData(idWebsite, "officeId", "desc")}
			/>
		</section>
	);
}
