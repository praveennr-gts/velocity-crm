import React, {
	useEffect, useRef, useState 
} from "react";

import { useAppSelector } from "@/store/hooks";

import {
	Table,
	TableHeader,
	TableColumn,
	TableBody,
	TableRow,
	TableCell,
	cn
} from "@nextui-org/react";

import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
	faSpinner, faEnvelope, faChevronUp, faChevronDown
} from "@fortawesome/free-solid-svg-icons";

import { IUserConfig } from "@/interfaces/global/IUserConfig";
import { IGetLastPublishDate } from "@/interfaces/components/BrokerWebsiteManagement/IGetLastPublishDate";
import { LeadMessage } from "@/interfaces/components/Dashboard/IGetWebsiteLeads";

import { baseSelectClassNames } from "@/components/primitives";
import LeadIntervalSelect from "@/components/custom/select/render";

export default function WebsiteLeads() {

	const [isLoading, setIsLoading] = useState(false);
	const [selectedInterval, setSelectedInterval] = useState("1");
	const [count, setCount] = useState(5);
	const [endOfFile, setEndOfFile] = useState(false);
	
	const getLastPublishData = useAppSelector(state => state.getLastPublishDate) as IGetLastPublishDate,
		lastPublishDate = getLastPublishData?.Data?.LastPublishDate,
		isLastPublish = lastPublishDate !== null && "undefined" !== typeof lastPublishDate;

	const userConfig = useAppSelector(state => state.userConfig) as IUserConfig,
		configData = userConfig?.Data?.config,
		isEnableBrokerWebsite = configData?.enableBrokerWebsite;

	const [websiteLeadsData, setWebsiteLeadsData] = useState<LeadMessage[]>([]);

	interface SortDescriptor {
		column: string;
		direction: "ascending" | "descending";
	}

	const [sortDescriptor, setSortDescriptor] = useState<SortDescriptor>({
		column: "DateCreated",
		direction: "descending"
	});
	
	const sortRef = useRef(sortDescriptor);

	const selectClassNames = {
		...baseSelectClassNames,
		base: "mt-0",
		innerWrapper: "w-full",
		listboxWrapper: "border border-[#d7d7d7]",
		trigger: [
			...baseSelectClassNames.trigger,
			"bg-[#9c9c9c]",
			"rounded",
			"w-32",
			"h-6",
			"min-h-6"
		],
		value: "text-[10px] text-[#fff] group-data-[has-value=true]:text-[#fff] uppercase"
	};

	const leadsIntervals = [ {
		id: 1,
		value: "1",
		text: "Past 30 days"
	}, {
		id: 2,
		value: "2",
		text: "Past 60 days"
	}, {
		id: 3,
		value: "3",
		text: "Past 90 days"
	}, {
		id: 4,
		value: "4",
		text: "Past 6 months"
	}, {
		id: 5,
		value: "5",
		text: "Past 12 months"
	} ];

	const tempData = {
		Name: "",
		Message: "",
		LeadAggregationSource: "",
		DateCreated: "",
		ContactEmail: "",
		ContactPhone: "",
		AgentName: ""
	};

	const dataBeforeLaunch = new Array(6).fill(tempData);
	
	useEffect(() => {
		sortRef.current = sortDescriptor;
	}, [sortDescriptor]);

	useEffect(() => {
		if (!isLastPublish) {
			setWebsiteLeadsData(dataBeforeLaunch);
		}
		else {
			getWebsiteLeads(parseInt(selectedInterval), 5, "DateCreated", "desc");
		}
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [isLastPublish]);

	useEffect(() => {
		const {
			column, direction 
		} = sortDescriptor;

		const sortBy = direction === "descending" ? "desc" : "asc";

		getWebsiteLeads(parseInt(selectedInterval), count, column, sortBy);
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [count, selectedInterval, sortDescriptor]);

	const getWebsiteLeads = async (interval: any, pagination: any, column: any, sortBy: any, _showLessData?: boolean) => {
		if (isLastPublish) {
			setIsLoading(true);

			const requestPayload = {
				timeUnit: interval,
				count: pagination,
				orderBy: column,
				orderAscending: sortBy === "asc",
				dataFromLog: isEnableBrokerWebsite
			};

			try {
				setWebsiteLeadsData([]);
				const response = await fetch(
					"/api/dashboard/getLeadMessage",
					{
						method: "POST",
						headers: {
							"Content-Type": "application/json"
						},
						body: JSON.stringify(requestPayload)
					});

				if (response.ok) {
					const leadsResponse = await response.json(),
						leadsData = leadsResponse?.data?.Data,
						websiteLeads = leadsData?.leadMessage;

					if (leadsData?.eof) {
						setEndOfFile(true);
					}
					else {
						setEndOfFile(false);
					}

					setIsLoading(false);
					setWebsiteLeadsData(websiteLeads);					
				}
				else {
					setIsLoading(false);
					console.error("Failed to get website leads");
				}
			}
			catch (error) {
				console.error("Error getting website leads:", error);
			}
		}
	};

	const columns = [ {
		label: "Date",
		key: "DateCreated",
		name: "DateCreated",
		width: "10px",
		orderable: true
	}, {
		label: "Sender",
		key: "Name",
		name: "Name",
		width: "160px",
		orderable: true
	}, {
		label: "Phone",
		key: "ContactPhone",
		name: "ContactPhone",
		width: "100px",
		orderable: false
	}, {
		label: "Source",
		key: "LeadAggregationSource",
		name: "LeadAggregationSource",
		width: "120px",
		orderable: true
	}, {
		label: "Recipient",
		key: "AgentName",
		name: "AgentName",
		width: "100px",
		orderable: true
	}, {
		label: "Message",
		key: "Message",
		name: "Message",
		width: "100px",
		orderable: false
	} ];

	const rows = websiteLeadsData?.map((data: any, index: number) => {
		return {
			"Key": index+1,
			"DateCreated": data?.DateCreated && data?.DateCreated.split(" ")[0],
			"Name": data?.Name,
			"Email": data?.ContactEmail,
			"ContactPhone": data?.ContactPhone,
			"LeadAggregationSource": data?.LeadAggregationSource,
			"AgentName": data?.AgentName,
			"Message": data?.Message
		};
	});

	const renderCell = React.useCallback((data: any, columnKey: any) => {
		const cellValue = data[columnKey];

		switch (columnKey) {
			case "DateCreated":
				return (
					<div className="text-sm pl-0 pr-20 text-[#707070]">{data.DateCreated}</div>
				);            
			case "Name":
				return (
					<div className="py-3">
						<div className="font-bold text-sm text-[#707070]">{data.Name}</div>
						<div className="text-xs text-[#707070]">{data.Email}</div>
					</div>
				);
			case "ContactPhone":
				return (
					<div className="text-sm text-[#707070]">{data.ContactPhone}</div>
				);
			case "LeadAggregationSource":
				return (
					<div className="text-sm text-[#0d1964]">{data.LeadAggregationSource}</div>
				);
			case "AgentName":
				return (
					<div className="text-sm text-[#0d1964]">{data.AgentName}</div>
				);
			case "Message":
				return (
					<div className="text-sm text-[#707070] max-w-[250px] overflow-hidden text-ellipsis whitespace-nowrap">{data.Message}</div>
				);
			default:
				return cellValue;
		}
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	const handleIntervalsChange = (value: string) => {
		setSelectedInterval(value);
		setCount(5);
	};

	const handleSortChange = (descriptor: any) => {
		setSortDescriptor(descriptor);
		setCount(5);
	};

	const handleNext = () => {
		setCount((prev: any) => prev + 6);
	};

	const handlePrev = () => {
		setCount((prev: any) => prev - 6);
		setEndOfFile(false);
	};

	return (
		<section>
			<div>
				<div className="flex justify-between items-center bg-[#8d8d8d] rounded-t-lg text-xs text-white font-semibold h-10 uppercase pl-3">
					<div className="flex">
						<FontAwesomeIcon icon={faEnvelope} style={{fontSize: "16px"}} /> 
						<span className="ml-1">Website Leads</span>
					</div>

					<div className="mr-3">
						<LeadIntervalSelect
							options={leadsIntervals}
							defaultValue="1"
							ariaLabel="Lead Intervals List"
							onChange={handleIntervalsChange}
							classNames={selectClassNames}
						/>
					</div>
				</div>

				<div className="relative border border-solid border-[#d7d7d7]">
					<Table
						isStriped
						removeWrapper
						aria-label="Website Leads"
						className={cn(isLoading && "bg-white/80 [&_tr]:bg-white/80 [&_td]:bg-white/80", "rounded-none border border-solid border-[#d7d7d7]")}
						classNames={{
							wrapper: "p-0",
							thead: "",
							th: `
								h-[34px]
								bg-[#e8e8e8]
								text-[#8d8d8d]
								text-[11px]
								font-bold
								p-0
								align-middle
								first:rounded-none
								last:rounded-none
							`,
							tr: `
								data-[first=true]:bg-[#f6f8fb]
								data-[odd=true]:bg-white
								data-[middle=true]:bg-[#f6f8fb]
								data-[last=true]:bg-[#f6f8fb]
							`,
							td: `
								h-[40px]
								text-[11px]
								text-[#58585a]
								p-0
								align-middle
							`,
							emptyWrapper: "bg-white",
							sortIcon: "opacity-100"
						}}
						sortDescriptor={sortDescriptor}
						onSortChange={handleSortChange}
					>
						<TableHeader columns={columns}>
							{column => <TableColumn
								key={column.name}
								align={column.name === "Name" || column.name === "Message" ? "start" : "center"}
								className={column.name === "DateCreated" ? "pl-0 pr-20" : ""}
								style={{width:`${column.width}`}}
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
							emptyContent={<div className="text-[11px] text-[#58585a]">
								{isLastPublish && `${"No records found."}`}
							</div>}
						>
							{(item: any) => (
								<TableRow key={item.Key}>
									{columnKey => (<TableCell>{renderCell(item, columnKey)}</TableCell>)}
								</TableRow>
							)}
						</TableBody>
					</Table>

					{!isLastPublish && (
						<div className="absolute left-0 right-0 bottom-0 top-9 flex items-center justify-center bg-black/30 z-10">
							<p className="text-white text-4xl">
								Data Available Upon Launch
							</p>
						</div>
					)}
				</div>

				{isLastPublish && websiteLeadsData?.length > 0 && (
					<div className="flex justify-center items-center bg-[#e8e8e8] rounded-t-none rounded-b-lg h-5">
						{count > 5 && (
							<button onClick={handlePrev} className="flex mx-1">
								<FontAwesomeIcon icon={faChevronUp} style={{ 
									color: "#8d8d8d", fontSize: "12px", fontWeight: "bold"
								}} />
							</button>
						)}

						{!endOfFile && (
							<button onClick={handleNext} className="flex">
								<FontAwesomeIcon icon={faChevronDown} style={{ 
									color: "#8d8d8d", fontSize: "12px", fontWeight: "bold"
								}} />
							</button>
						)}
					</div>
				)}
			</div>
		</section>
	);
}
