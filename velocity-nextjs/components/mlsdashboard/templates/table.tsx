"use client";

import React, {
	useCallback, useEffect, useRef, useState 
} from "react";

import {
	Table,
	TableHeader,
	TableColumn,
	TableBody,
	TableRow,
	TableCell,
	Button,
	Input,
	Select,
	SelectItem
} from "@nextui-org/react";
import { useRouter } from "next/navigation";

import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
	faCaretDown, faSpinner, faGlobe, faEye 
} from "@fortawesome/free-solid-svg-icons";

import {
	IGetWebsiteAssociations, MlsResult 
} from "@/interfaces/components/MlsIntegration/IGetWebsiteAssociations";
import { IGetMlsStatusList } from "@/interfaces/components/MlsIntegration/IGetMlsStatusList";

import { useStateGlobal } from "@/misc/hooks/useStateGlobal";
import CustomPagination from "@/components/custom/pagination/render";
import {
	baseInputClassNames, baseSelectClassNames
} from "@/components/primitives";

export default function MlsDashboardTableView ({  
	getWebsiteAssociations,
	getMlsStatusList
}: {
	getWebsiteAssociations: IGetWebsiteAssociations,
	getMlsStatusList: IGetMlsStatusList
}) {

	const router = useRouter();
	const [isLoading, setIsLoading] = useState(false);
	const [mlsDashboardData, setMlsDashboardData] = useState<MlsResult[]>(getWebsiteAssociations?.mlsResult);
	const [mlsDashboarCount, setMlsDashboardCount] = useState(getWebsiteAssociations?.totalCount);

	const [currentPage, setCurrentPage, _prevPageRef, prevPage] = useStateGlobal(1);
	const pageRef = useRef(currentPage);

	const [searchIdWebsite, setSearchIdWebsite, searchIdWebsiteRef, _prevSearchIdWebsiteRef] = useStateGlobal<any|null>(null);
	const [searchMlsName, setSearchMlsName, searchMlsNameRef, _prevSearchMlsNameRef] = useStateGlobal<any|null>(null);
	const [_mlsStatusId, setMlsStatusId, mlsStatusIdRef, _prevMlsStatusIdRef] = useStateGlobal<number>(3);

	const rowsPerPage = 10;
	const maxRecords = 500;
	const totalRecords = mlsDashboarCount > maxRecords
		? maxRecords
		: mlsDashboarCount;
	const pageLength = Math.ceil(totalRecords / rowsPerPage);

	interface SortDescriptor {
		column: string;
		direction: "ascending" | "descending";
	}

	const [sortDescriptor, setSortDescriptor] = useState<SortDescriptor>({
		column: "MLSName",
		direction: "ascending"
	});
	
	const sortRef = useRef(sortDescriptor);

	type basePayload = {
		IdApprovalStatus: number;
		SortBy: string;
		SortOrder: string;
		PageNumber: number;
		PageSize: number;
		IdWebsite?: number;
		MLSName?:string;
	};

	const inputClassNames = {
		...baseInputClassNames,
		base: "mr-3",
		inputWrapper: [
			"w-36",
			"h-9",
			"min-h-9",
			...baseInputClassNames.inputWrapper
		]
	};

	const selectClassNames = {
		...baseSelectClassNames,
		base: "mt-0",
		trigger: [
			"w-36",
			"h-9",
			"min-h-9",
			...baseSelectClassNames.trigger
		]
	};

	useEffect(() => {
		pageRef.current = currentPage;
		sortRef.current = sortDescriptor;
	}, [currentPage, sortDescriptor]);

	useEffect(() => {
		if (searchIdWebsiteRef?.current !== null || searchMlsNameRef?.current !== null) {
			const debounceTimer = setTimeout(() => {
				const {
					column, direction 
				} = sortRef.current;
				const sortBy = direction === "descending" ? "desc" : "asc";

				setIsLoading(true);
				getMlsDashboardData(1, column, sortBy);

			}, 1000);

			return () => {
				clearTimeout(debounceTimer);
			};
		}
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [searchIdWebsite, searchMlsName]);

	const getMlsDashboardData = async (fromPage: number, column: any, sortBy: any) => {
		const idStatus: any = mlsStatusIdRef?.current;
		const idWebsite: any = parseInt(searchIdWebsiteRef?.current);
		const shouldIncludeWebsite = searchIdWebsiteRef?.current !== null && searchIdWebsiteRef?.current !== "";
		const shouldIncludeMlsName = searchMlsNameRef?.current !== null && searchMlsNameRef?.current !== "";

		const requestPayload: basePayload = {
			IdApprovalStatus: parseInt(idStatus),
			SortBy: column,
			SortOrder: sortBy,
			PageNumber: fromPage,
			PageSize: 10,
			...(shouldIncludeWebsite && { IdWebsite: idWebsite }),
			...(shouldIncludeMlsName && { MLSName: searchMlsNameRef?.current })
		};

		try {
			setMlsDashboardData([]);
			const response = await fetch(
				"/api/mlsintegration/getWebsiteAssociations",
				{
					method: "POST",
					headers: {
						"Content-Type": "application/json"
					},
					body: JSON.stringify(requestPayload)
				});

			if (response.ok) {
				const data = await response.json();
				const mlsAssociations = data?.data?.mlsResult as MlsResult[];
				setIsLoading(false);
				setMlsDashboardData(mlsAssociations);
				setMlsDashboardCount(data?.data?.totalCount);
			}
			else {
				console.error("Failed to get MLS Website Associations");
			}
		}
		catch (error) {
			console.error("Error getting mls website associatons:", error);
		}
	};

	const columns = [ {
		label: "IdWebsite",
		key: "IdWebsite",
		name: "IdWebsite",
		orderable: false
	}, {
		label: "Website Name",
		key: "WebsiteName",
		name: "WebsiteName",
		orderable: true
	}, {
		label: "MLS Name",
		key: "MLSName",
		name: "MLSName",
		orderable: true
	}, {
		label: "IdMls",
		key: "IdMls",
		name: "IdMls",
		orderable: true
	}, {
		label: "Approval Status",
		key: "ApprovalStatus",
		name: "ApprovalStatus",
		orderable: false
	}, {
		label: "Data Status",
		key: "DataStatus",
		name: "DataStatus",
		orderable: false
	}, {
		label: "",
		key: "Actions",
		name: "Actions"
	}];

	const rows = mlsDashboardData?.map((data: any, index: number) => {
		return {
			"Key": index+1,
			"Active": data.Active,
			"DataStatus": data.DataStatus,
			"DisplayName": data.DisplayName,
			"IdMls": data.IdMls,
			"IdWebsite": data.IdWebsite,
			"MLSApproval": data.MLSApproval,
			"Name": data.Name,
			"WebsiteName": data.WebsiteName,
			"LastUpdatedDate": data.LastUpdatedDate
		};
	});

	const renderCell = React.useCallback((data: any, columnKey: any) => {
		const cellValue = data[columnKey];
		let formattedDate = "";

		switch (columnKey) {
			case "IdWebsite":
				return (
					<div className="p-3">{data.IdWebsite}</div>
				);            
			case "WebsiteName":
				return (
					<div>{data.WebsiteName}</div>
				);
			case "MLSName":
				return (
					<div>{data.Name}</div>
				);
			case "IdMls":
				return (
					<div>{data.IdMls}</div>
				);
			case "ApprovalStatus":
				return (
					<div>{data.MLSApproval}</div>
				);
			case "DataStatus":
				if (data?.LastUpdatedDate) {
					const date: Date = new Date(data.LastUpdatedDate);
					formattedDate = `${String(date.getMonth() + 1).padStart(2, "0")}/${String(date.getDate()).padStart(2, "0")}/${date.getFullYear()}`;
				}
				return (
					<>
						{data.DataStatus}<br />
						{ data?.LastUpdatedDate ? "Last Updated: " + `${formattedDate}` : "" }
					</>
				);
			case "Actions":
				return (
					<>
						<Button 
							className="bg-[#999] p-[5px] rounded-sm min-w-92 h-[25px] w-[25px] hover:bg-[#000c57]"
							onClick={() => handleIdWebsite(data.IdWebsite)}
						>
							<FontAwesomeIcon icon={faEye} color="#d7d7d7" size="sm" />
						</Button>
					</>
				);                
			default:
				return cellValue;
		}
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	const handleIdWebsite = (idWebsite: any) => {
		sessionStorage.setItem("idWebsite", idWebsite);
		router.push("/mlsintegration");
	};

	const handleMlsStatusChange = (e: any) => {
		let {
			_name, value 
		} = e.target;

		const {
			column, direction 
		} = sortDescriptor;
		const sortBy = direction === "descending" ? "desc" : "asc";

		setMlsStatusId(value);
		setCurrentPage(1);
		setIsLoading(true);

		getMlsDashboardData(1, column, sortBy);
	};

	const fetchSortData = useCallback(async (sortDescriptor: any) => {
		const {
			column, direction 
		} = sortDescriptor;
		const sortBy = direction === "descending" ? "desc" : "asc";

		setCurrentPage(1);
		setIsLoading(true);

		getMlsDashboardData(1, column, sortBy);

	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	const handleSearchIdWebsite = useCallback(async (searchIdWebsite: any) => {
		setSearchIdWebsite(searchIdWebsite);
		setCurrentPage(1);
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);
	
	const handleSearchMLSName = useCallback(async (searchMLSName: any) => {
		setSearchMlsName(searchMLSName);
		setCurrentPage(1);
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	const handleSortChange = (descriptor: any) => {
		setSortDescriptor(descriptor);
		fetchSortData(descriptor);
	};

	const onPageChange = async (newPage: any) => {
		setCurrentPage(newPage, async (newPage) => {
			await refreshPageRecords(newPage);
		});
	};

	const refreshPageRecords = async (newPage: number) => {
		if (newPage !== prevPage?.current) {
			const from = newPage;
			const {
				column, direction 
			} = sortDescriptor;
			const sortBy = direction === "descending" ? "desc" : "asc";

			setIsLoading(true);
			getMlsDashboardData(from, column, sortBy);
		}
	};

	return (
		<section>
			<div className="mt-[20px] mb-[20px]">
				<div className="flex items-center bg-[#8d8d8d] rounded-t-lg text-[12px] text-[#fff] font-semibold h-[40px] uppercase pl-[12px]">
					<FontAwesomeIcon icon={faGlobe} /> <span className="ml-[6px]">MLS Website Associations</span>
				</div>

				<div className="border border-solid border-[#d7d7d7]">
					<div className="inline-flex px-[16px] py-[10px]">
						<Input
							placeholder="Search By IdWebsite"
							classNames={inputClassNames}
							onValueChange={handleSearchIdWebsite}
							aria-label="Search"
						/>

						<Input
							placeholder="Search By MLS Name"
							classNames={inputClassNames}
							onValueChange={handleSearchMLSName}
							aria-label="Search"
						/>

						<Select
							variant="bordered"
							placeholder=" "
							radius="none"
							selectorIcon={<FontAwesomeIcon icon={faCaretDown} style={{
								width: "11px", height: "11px", top: "10px", right: "4px"
							}}/>}
							classNames={selectClassNames}
							defaultSelectedKeys={["3"]}
							onChange={handleMlsStatusChange}
							aria-label="MLS Status List"
						>
							{getMlsStatusList.map((data: any) => (
								<SelectItem 
									key={data.idStatus}
									hideSelectedIcon={true}
									classNames={{
										base:"rounded-none pl-[6px] pr-0 gap-0 text-[#666] data-[hover=true]:bg-[#1b75d0] data-[selectable=true]:focus:bg-[#1b75d0] data-[hover=true]:text-[#fff] data-[selectable=true]:focus:text-[#fff]",
										title: "text-xs"
									}}
								>
									{data.statusName}
								</SelectItem>
							))}
							
						</Select>
					</div>

					<Table
						isStriped
						removeWrapper
						aria-label="MLS Dashboard"
						shadow="none"
						radius={"none"}
						className="gap-0 rounded-none z-0"
						classNames={{
							wrapper: "p-0",
							th: "bg-[#e8e8e8] text-[#58585a] text-[11px] font-bold rounded-none data-[hover=true]:text-[#8d8d8d] p-0 first:rounded-none last:rounded-none",
							thead: "rounded-none h-[34px]",
							td: "text-[11px] p-0",
							tr:  `
								data-[first=true]:bg-[#f6f8fb]
								data-[odd=true]:bg-[#ffffff]
								data-[middle=true]:bg-[#f6f8fb]
								data-[last=true]:bg-[#f6f8fb]
								h-[45px]
							`,
							sortIcon: "opacity-100"
						}}
						sortDescriptor={sortDescriptor}
						onSortChange={handleSortChange}
						bottomContent={
							<>
								{(mlsDashboarCount > rowsPerPage) && (
									<div className="flex w-full justify-center items-center h-10 bg-[#d7d7d7]">
										<CustomPagination 
											pageLength={pageLength || 0}
											currentPage={currentPage}
											onChange={onPageChange}
										/>
									</div>
								)}
							</>
						}
					>
						<TableHeader columns={columns}>
							{column => <TableColumn
								key={column.name}
								align={column.name === "IdWebsite" ? "start" : "center"}
								className={column.name === "IdWebsite" ? "p-3" : ""}
								allowsSorting={column.orderable}
							>
								{column.label}
							</TableColumn>}
						</TableHeader>
						<TableBody
							isLoading={isLoading}
							loadingContent={<>
								<FontAwesomeIcon icon={faSpinner} color="#707070" className="animate-spin text-[25px] mr-[4px]" />
								<span className="text-xs text-[#707070]">Loading...</span>
							</>}					
							items={rows}
							emptyContent={<div className="text-[11px] text-[#58585a]">No records found.</div>}
						>
							{item => (
								<TableRow key={item.Key}>
									{columnKey => (<TableCell>{renderCell(item, columnKey)}</TableCell>)}
								</TableRow>
							)}
						</TableBody>
					</Table>
				</div>
			</div>
		</section>
	);
}
