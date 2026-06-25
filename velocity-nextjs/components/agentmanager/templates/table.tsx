"use client";

import React, {
	useCallback, useEffect, useRef, useState, ChangeEvent
} from "react";
import { useAppStore } from "@/store/hooks";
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
	SelectItem,
	cn,
	Tooltip
} from "@nextui-org/react";

import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
	faSpinner, faSearch, faPhone, faMobileAlt, 
	faCircle, faPowerOff, faEdit, faCaretDown, 
	faFilter, faRocket, faUser, faGlobe
} from "@fortawesome/free-solid-svg-icons";

import {
	IAgentManager, SearchAgent
} from "@/interfaces/components/AgentManager/IAgentManager";

import Image from "next/image";
import imageProxyLoader from "@/src/utils/imageLoader";

import { useStateGlobal } from "@/misc/hooks/useStateGlobal";
import Loader from "@/components/custom/loader/render";
import CustomPagination from "@/components/custom/pagination/render";
import { pushNotification } from "@/store/slices/NotificationsModule";

import AddAgentModal, { AddAgentModalRefHandle } from "@/components/agentmanager/modals/addAgent";
import DeleteAgentModal from "../modals/deleteAgent";
import { filterByAgents } from "../config/agent.config";
import {
	updatePhoneFormat, getLastUpdatedInfo
} from "@/src/utils/client-side";
import LaunchAgentWebsiteModal, { LaunchAgentWebsiteModalRefHandle } from "@/components/agentmanager/modals/launchAgentWebsite";
import WebsiteActionsPopover from "./websiteActionsPopover";
import DefaultAgentWebsiteModal, { DefaultAgentWebsiteModalRefHandle } from "../modals/defaultAgentWebsite";

export default function AgentManagerTableView ({
	getIdWebsite,
	getAgentsData
}: {
	getIdWebsite: any,
	getAgentsData: IAgentManager
}) {

	const store = useAppStore();
	const [isLoading, setIsLoading] = useState(false);
	const [agentsData, setAgentsData] = useState<SearchAgent[]>(getAgentsData?.searchAgents || []);
	const [agentsCount, setAgentsCount] = useState(getAgentsData?.totalCount);
	const [loaderIcon, setLoaderIcon] = useState(false);
	const [showFilters, setShowFilters] = useState(false);
	const lastUpdatedInfo = getLastUpdatedInfo();

	const [currentPage, setCurrentPage, _prevPageRef, prevPage] = useStateGlobal(1);
	const pageRef = useRef(currentPage);

	const [searchValue, setSearchValue, searchRef, _prevSearchRef] = useStateGlobal < string > ("");

	const rowsPerPage = 10;
	const maxRecords = 500;
	const totalRecords = agentsCount > maxRecords
		? maxRecords
		: agentsCount;
	const pageLength = Math.ceil(totalRecords / rowsPerPage);

	interface SortDescriptor {
		column: string;
		direction: "ascending" | "descending";
	}

	const [sortDescriptor, setSortDescriptor] = useState<SortDescriptor>({
		column: "AgentName",
		direction: "ascending"
	});
	
	const sortRef = useRef(sortDescriptor);
	const isFirstRun = useRef(true);

	const addAgentRef = useRef<AddAgentModalRefHandle>(null);
	const launchAgentWebsiteRef = useRef<LaunchAgentWebsiteModalRefHandle>(null);
	const defaultAgentWebsiteRef = useRef<DefaultAgentWebsiteModalRefHandle>(null);

	const [agentFilter, setAgentFilter, agentFilterRef, _prevAgentFilterRef] = useStateGlobal < string > ("All Agents");

	useEffect(() => {
		pageRef.current = currentPage;
		sortRef.current = sortDescriptor;
	}, [currentPage, sortDescriptor]);

	useEffect(() => {
		setAgentsData(getAgentsData?.searchAgents || []);
		setAgentsCount(getAgentsData?.totalCount ?? 0);
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [getAgentsData]);

	useEffect(() => {
		if (isFirstRun.current) {
			isFirstRun.current = false;
			return;
		}

		if (searchValue.trim() !== null) {
			const debounceTimer = setTimeout(() => {
				const {
					column, direction 
				} = sortRef.current;
				const sortBy = direction === "descending" ? "desc" : "asc";
				const filterByAgents = agentFilterRef.current;

				setIsLoading(true);
				getAgentsBySearch(1, column, sortBy, filterByAgents);

			}, 1000);

			return () => {
				clearTimeout(debounceTimer);
			};
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [searchValue]);

	const getPrimaryPhoneIcon = (data: any) => {
		let phoneIcon;
		if (data.PrimaryPhone !== null) {
			phoneIcon = data.PrimaryPhoneType === "Mobile" ? faMobileAlt : faPhone;
		}
		return phoneIcon;
	};

	const getSecondaryPhoneIcon = (data: any) => {
		let phoneIcon;
		if (data.SecondaryPhone !== null) {
			phoneIcon = data.SecondaryPhoneType === "Work" ? faPhone : faMobileAlt;
		}
		return phoneIcon;
	};

	const IconCircle = () => (
		<span className="inline-flex items-center justify-center">
			<FontAwesomeIcon icon={faCircle} color="#92a2c1" size="sm" />
		</span>
	);

	const handleSearchInput = useCallback(async (searchValue: string) => {
		setSearchValue(searchValue);
		setCurrentPage(1);
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	const handleSortChange = (descriptor: any) => {
		setSortDescriptor(descriptor);
		fetchSortData(descriptor);
	};

	const fetchSortData = useCallback(async (sortDescriptor: any) => {
		const {
			column, direction 
		} = sortDescriptor;
		const sortBy = direction === "descending" ? "desc" : "asc";
		const filterByAgents = agentFilterRef.current;

		setCurrentPage(1);
		setIsLoading(true);

		getAgentsBySearch(1, column, sortBy, filterByAgents);

	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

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
			const filterByAgents = agentFilterRef.current;

			setIsLoading(true);
			getAgentsBySearch(from, column, sortBy, filterByAgents);
		}
	};

	const getAgentsBySearch = async (fromPage: number, column: any, sortBy: any, filterByAgents: any) => {
		const requestPayload = {
			IdWebsite: getIdWebsite,
			SearchTerm: "agentName",
			SearchValue: searchRef?.current || "",
			SortBy: column,
			SortOrder: sortBy,
			PageNumber: fromPage,
			PageSize: 10,
			ShowAll: agentFilterRef.current || filterByAgents || "All Agents"
		};

		try {
			setAgentsData([]);
			const response = await fetch(
				"/api/agentmanager/getAgentsBySearch",
				{
					method: "POST",
					headers: {
						"Content-Type": "application/json"
					},
					body: JSON.stringify(requestPayload)
				});

			if (response.ok) {
				const searchData = await response.json();

				if (searchData?.data?.totalCount > 0) {
					const agentsData = searchData?.data?.searchAgents as SearchAgent[];
					setAgentsData(agentsData);
					setAgentsCount(searchData?.data?.totalCount);
				}
				else {
					setAgentsData([]);
					setAgentsCount(0);	
				}
			}
			else {
				console.error("Failed to get Agents By Search");
			}
		}
		catch (error) {
			console.error("Error getting agents by search:", error);
		}
		finally {
			setIsLoading(false);
		}
	};

	const handleFilterByAgents = (e: ChangeEvent<HTMLSelectElement>) => {
		const filteredValue = e.target.value === "-1" ? "" : e.target.value;

		setAgentFilter(filteredValue);
		setCurrentPage(1);

		const {
			column, direction
		} = sortDescriptor;
		const sortBy = direction === "descending" ? "desc" : "asc";

		setIsLoading(true);
		getAgentsBySearch(1, column, sortBy, filteredValue);
	};

	const handleAgentStatus = async (data: any) => {
		setLoaderIcon(true);
		const requestPayload = {
			idWebsite: getIdWebsite,
			idAgent: data.IdAgent,
			dataToSend: {
				active: !data.Active,
				meta: lastUpdatedInfo
			}
		};

		try {
			const response = await fetch(
				"/api/agentmanager/updateAgentStatus",
				{
					method: "PUT",
					headers: {
						"Content-Type": "application/json"
					},
					body: JSON.stringify(requestPayload)
				});

			if (response.ok) {
				const responseBE = await response.json(),
					result =  responseBE.data;

				getRealTimeDataSyncStatus(result);
			}
			else {
				setLoaderIcon(false);
				console.error("Failed to update agent status");
			}
		}
		catch (error) {
			setLoaderIcon(false);
			console.error("Error updating agent status:", error);
		}
	};

	const getRealTimeDataSyncStatus = async function (result: any) {
		const realTimeSyncInterval = setInterval(async function () {
			const requestPayload = {
				idWebsite: result.IdWebsite,
				messageId: result.MessageId
			};

			try {
				const response = await fetch(
					"/api/helpers/getRealTimeDataSyncStatus",
					{
						method: "POST",
						headers: {
							"Content-Type": "application/json"
						},
						body: JSON.stringify(requestPayload)
					}
				);
	
				if (response.ok) {
					const responseBE = await response.json(),
						syncResult = responseBE.data;

					if (syncResult?.Status === "Completed") {
						const {
							column, direction 
						} = sortRef.current;
						const sortBy = direction === "descending" ? "desc" : "asc";
						const filterByAgents = agentFilterRef.current;

						clearInterval(realTimeSyncInterval);

						setLoaderIcon(false);

						getAgentsBySearch(pageRef.current, column, sortBy, filterByAgents);

						store.dispatch(pushNotification({
							title: "Success",
							message: "Agent Status Updated Successfully",
							type: "success"
						}));
					}
				}
				else {
					setLoaderIcon(false);
					clearInterval(realTimeSyncInterval);
					store.dispatch(pushNotification({
						title: "Error",
						message: "Please retry.",
						type: "danger"
					}));
				}
			}
			catch (error) {
				console.error("Error syncing realtime:", error);
			}
		}, 2000);
	};

	const reloadTable = () => {
		setCurrentPage(1);
		getAgentsBySearch(1, "AgentName", "asc", "All Agents");
	};

	const columns = [ {
		label: "Agent",
		key: "AgentName",
		name: "AgentName",
		orderable: true
	}, {
		label: "Address",
		key: "Address",
		name: "Address",
		orderable: true
	}, {
		label: "Primary Phone",
		key: "PrimaryPhone",
		name: "PrimaryPhone",
		orderable: false
	}, {
		label: "Secondary Phone",
		key: "SecondaryPhone",
		name: "SecondaryPhone",
		orderable: false
	}, {
		label: "Biography",
		key: "Biography",
		name: "Biography",
		orderable: true
	}, {
		label: "Social",
		key: "Social",
		name: "Social",
		orderable: true
	}, {
		label: "Testimonials",
		key: "Testimonials",
		name: "Testimonials",
		orderable: true
	}, {
		label: "Press",
		key: "Press",
		name: "Press",
		orderable: true
	}, {
		label: "Featured",
		key: "Featured",
		name: "Featured",
		orderable: true
	}, {
		label: "Website",
		key: "Website",
		name: "Website",
		orderable: false
	}, {
		label: "Status",
		key: "Active",
		name: "Active",
		orderable: true
	}, {
		label: "",
		key: "Actions",
		name: "Actions"
	}];
	
	const rows = agentsData?.map((data: any, index: number) => {
		return {
			"Key": index+1,
			"IdAgent": data.IdAgent,
			"AgentPhoto": data.AgentPhoto,
			"AgentName": data.AgentName,
			"AgentFirstName": data.AgentFirstName,
			"AgentLastName": data.AgentLastName,
			"AgentEmail": data.AgentEmail,
			"Address": data?.AgentAddress ?? "",
			"City": data?.AgentCity ?? "",
			"State": data?.AgentState ?? "",
			"Zip": data?.AgentZip ?? "",
			"PrimaryPhone": data.AgentPhonePrimary,
			"PrimaryPhoneType": data.AgentPhonePrimaryType,
			"SecondaryPhone": data.AgentPhoneSecondary,
			"SecondaryPhoneType": data.AgentPhoneSecondaryType,
			"Biography": data.ISBiography,
			"Social": data.ISSocial,
			"Testimonials": data.IsTestimonials,
			"Press": data.IsPress,
			"Featured": data.Featured,
			"hasAgentWebsite": data.ISWebsite,
			"Active": data.Active,
			"AgentWebsiteUrl": data.AgentWebsiteUrl,
			"PurchaserType": data.PurchaserType

		};
	});

	const handleCreateWebsiteModal = (_data: any) => {
		// TODO: After finalizing CRM Default Payload + Admin PAW Payload to create Agent Website, we will continue from here..
		reloadTable();
	};
	
	const renderCell = React.useCallback((data: any, columnKey: any) => {
		const cellValue = data[columnKey];

		const fullAddress = data.City + ", " + data.State + " " + data.Zip;

		const primaryPhoneIcon = getPrimaryPhoneIcon(data),
			secondaryPhoneIcon = getSecondaryPhoneIcon(data);

		const noAgentImage = "https://s3.amazonaws.com/gabriels-velocity.xcelerate-us/assets/templatestudio/user.png";

		let btnTitle = "",
			btnColor = "",
			defaultBtnStyle = "p-[5px] rounded-sm min-w-92 h-[25px] w-[25px]";

		switch (columnKey) {
			case "AgentName":
				return (
					<>
						<div className="flex text-left">
							<Image
								loader={imageProxyLoader}
								alt={data.AgentName}
								src={data.AgentPhoto ?? noAgentImage}
								height={32}
								width={32}
								className={"w-[32px] h-[32px] leading-8 rounded-none mr-[5px] flex-shrink-0"}
								unoptimized
							/>
							<div>
								<div
									className={data.Active ? "text-[#000c5b] font-bold cursor-pointer" : "text-[#58585a] font-normal cursor-default"}
									onClick={() => {
										if (data.Active) {
											addAgentRef.current?.open("profile", data.IdAgent);
										}
									}}
								>
									{data.AgentName}
								</div>
								<div className="text-[#58585a] font-normal">{data.AgentEmail}</div>
							</div>
						</div>
					</>					
				);            
			case "Address":
				return (
					<div className="text-left">
						<div className="">{data.Address}</div>
						<div className="">{fullAddress}</div>
					</div>
				);
			case "PrimaryPhone":
				return (
					<span className="inline-flex items-center justify-center">
						{primaryPhoneIcon && (
							<span>
								<FontAwesomeIcon icon={primaryPhoneIcon} color="#92a2c1" size="sm" className="mr-0.5" />
							</span>
						)}
						{data.PrimaryPhone !== null ? updatePhoneFormat(data.PrimaryPhone) : ""}
					</span>
				);
			case "SecondaryPhone":
				return (
					<span className="inline-flex items-center justify-center">
						{secondaryPhoneIcon && (
							<span>
								<FontAwesomeIcon icon={secondaryPhoneIcon} color="#92a2c1" size="sm" className="mr-0.5" />
							</span>
						)}
						{data.SecondaryPhone !== null ? updatePhoneFormat(data.SecondaryPhone) : ""}
					</span>
				);
			case "Biography":
				return (
					<div>
						{data.Biography && <IconCircle />}
					</div>
				);
			case "Social":
				return (
					<div>
						{data.Social && <IconCircle />}
					</div>
				);
			case "Testimonials":
				return (
					<div>
						{data.Testimonials && <IconCircle />}
					</div>
				);
			case "Press":
				return (
					<div>
						{data.Press && <IconCircle />}
					</div>
				);
			case "Featured":
				return (
					<div>
						{data.Featured && <IconCircle />}
					</div>
				);
			case "Website":
				return (
					<>
						{data.Active && !data.hasAgentWebsite ? (
							<>
								<Tooltip 
									content="Launch Website"
									showArrow={true}
									classNames={{
										base: ["before:bg-[#6e7073]"],
										content: ["rounded-sm bg-[#6e7073] text-[11px] text-[#eee] py-1"]
									}}
								>
									<FontAwesomeIcon icon={faRocket} fontSize={21} 
										className="-rotate-45 text-[#91a1c1] bold opacity-30 hover:opacity-disabled cursor-pointer" 
										onClick={() => {
											launchAgentWebsiteRef.current?.open(data);
										}}
									/>
								</Tooltip>
							</>
						) : 
							data.Active && data.PurchaserType === "Agent" ? (
								<>
									<Tooltip 
										content="View Agent Purchased Website"
										showArrow={true}
										classNames={{
											base: ["before:bg-[#6e7073]"],
											content: ["rounded-sm bg-[#6e7073] text-[11px] text-[#eee] py-1"]
										}}
									>
										<a href={data.AgentWebsiteUrl} target="_blank">
											<FontAwesomeIcon icon={faUser} fontSize={19} style={{
												color: "#fec90d", cursor: "pointer"
											}} />
										</a>
									</Tooltip>
								</>
							) :
								data.Active && data.hasAgentWebsite && data.PurchaserType === "Broker" ? (
									<>
										<WebsiteActionsPopover 
											data={data}
											onPageReload={reloadTable}
										/>
									</>
								) :
									<></>
						}
					</>
				);
			case "Active":
				return (
					<div>{data.Active ? "Active" : "Inactive" }</div>
				);
			case "Actions":
				if (data.Active) {
					btnTitle = "Deactivate";
					btnColor = "bg-[#92a2c1] " + defaultBtnStyle;
				}
				else {
					btnTitle = "Activate";
					btnColor = "bg-[#a2a2a2] hover:bg-[#000c57] " + defaultBtnStyle;
				}
				return (
					<>
						<div className="flex">
							<div className="mr-2 ml-2">
								<Button 
									radius="none"
									title={btnTitle}
									className={btnColor}
									onPress={() => handleAgentStatus(data)}
								>
									{ loaderIcon ? <Loader /> : <FontAwesomeIcon icon={faPowerOff} color="#fff" size="xs" /> }
								</Button>
							</div>
							<div className="mr-2">
								<Button radius="none" title="Edit Agent" className={"bg-[#a2a2a2] hover:bg-[#000c57] " + defaultBtnStyle}
									onPress={() => {
										addAgentRef.current?.open("profile", data.IdAgent);
									}}
								>
									{ loaderIcon ? <Loader /> : <FontAwesomeIcon icon={faEdit} color="#fff" size="xs" />}
								</Button>
							</div>
							<div>
								<DeleteAgentModal 
									idWebsite={getIdWebsite}
									idAgent={data.IdAgent}
									isDeleteAgentConfirmed={reloadTable}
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
	
	return (
		<section>
			<div className="flex justify-between items-center px-3 py-5">
				<div className="flex basis-1/3">
					<div>
						<Input
							placeholder="Agent Name"
							classNames={{
								base: "border-[#d7d7d7]",
								input: [
									"bg-[#fff]",
									"rounded-none",
									"text-[#666]",
									"group-data-[has-value=true]:text-[#666]",
									"font-normal",
									"text-[11px]",
									"placeholder:text-[#666]",
									"placeholder:font-normal",
									"placeholder:text-[11px]",
									"data-[focus=true]:bg-[#fff]"
								],
								innerWrapper: "bg-[#fff] rounded-none",
								inputWrapper: [
									"w-[214px]",
									"h-[28px]",
									"min-h-[28px]",
									"border-[#d7d7d7]",
									"bg-[#fff]",
									"hover:bg-[#fff]",
									"data-[focus=true]:bg-[#fff]",
									"group-data-[focus=true]:bg-[#fff]",
									"data-[hover=true]:bg-[#fff]",
									"rounded-none",
									"border border-solid",
									"px-2"
								]
							}}
							startContent={
								<span className="inline-flex items-center justify-center w-3 h-3">
									<FontAwesomeIcon icon={faSearch} style={{
										fontSize: "12px", color: "#b2b2b2", fontWeight: "400"
									}} />
								</span>
							}
							onValueChange={handleSearchInput}
							aria-label="Search"
						/>
					</div>
					<div className="mx-2">
						<div
							onClick={() => setShowFilters(!showFilters)}
							className="border border-solid border-[#d7d7d7] bg-[#fff] rounded px-1 h-[28px] cursor-pointer"
							style={{backgroundColor: showFilters ? "#92a1c1" : "#fff"}}
						>
							<FontAwesomeIcon icon={faFilter} style={{color: showFilters ? "#fff" : "#8d8d8d"}} />
						</div>
					</div>
					{showFilters && (
						<div className="">
							<Select
								variant="bordered"
								placeholder=" "
								radius="none"
								className="max-w-[170px]"
								selectorIcon={<FontAwesomeIcon icon={faCaretDown} style={{
									color: "#58585a", width: "11px", height: "11px", top: "6px", right: "4px"
								}} />}
								classNames={{
									base: "border-[#d7d7d7]",
									popoverContent: "rounded-none p-0 ",
									listbox: "p-0",
									listboxWrapper: "border border-solid border-black",
									trigger: [
										"w-[170px]",
										"h-[28px]",
										"min-h-[28px]",
										"px-0",
										"pl-[5px]",
										"pr-0",
										"bg-[#fff]",
										"border",
										"[&[data-hover=true]]:border-[#d7d7d7]",
										"border-[#d7d7d7]",
										"data-[focus=true]:border-[#d7d7d7]",
										"data-[open=true]:border-[#d7d7d7]",
										"shadow-none"
									],
									value: "text-xs text-[#666] group-data-[has-value=true]:text-[#666]"
								}}
								defaultSelectedKeys={[agentFilter]}
								onChange={handleFilterByAgents}
								aria-label="Filter By Agents"
							>
								{filterByAgents.map((data: any) => (
									<SelectItem 
										key={data.id}
										hideSelectedIcon={true}
										classNames={{
											base:"rounded-none pl-[6px] pr-0 gap-0 data-[hover=true]:bg-[#1b75d0] data-[selectable=true]:focus:bg-[#1b75d0] data-[hover=true]:text-[#fff] data-[selectable=true]:focus:text-[#fff]",
											title: "text-xs"
										}}
									>
										{data.label}
									</SelectItem>
								))}
							</Select>
						</div>
					)}
				</div>
				<div className="text-DarkNavyBlue font-bold basis-1/3 text-base text-center"> {agentsCount} Agents</div>
				<div className="basis-1/3 flex justify-end items-center gap-2">
					{ agentsData.length > 0 && (
						<Tooltip 
							content="Update Agent Website Default Settings"
							showArrow={true}
							classNames={{
								base: ["before:bg-[#6e7073]"],
								content: ["rounded-sm bg-[#6e7073] text-[11px] text-[#eee] py-1"]
							}}
						>
							<Button 
								onPress={() => defaultAgentWebsiteRef.current?.open()}
								className="flex items-center justify-between w-24 px-2 uppercase font-semibold text-white text-[10px] bg-[#92a1c1] rounded-sm h-7"
							>
								<span>Website</span>
								<FontAwesomeIcon icon={faGlobe} fontSize={11} />
							</Button>
						</Tooltip>
					)}
					<Button color="default" radius="sm" size="sm"
						onPress={() => {
							addAgentRef.current?.open("profile", 0);
						}}
						className="flex items-center justify-between w-24 px-2 uppercase font-semibold text-white text-[10px] bg-[#92a1c1] rounded-sm h-7"
					>
						<span>Add Agent</span>
						<span className="text-[16px] ">+</span>
					</Button>
				</div>
			</div>

			<Table
				isStriped
				removeWrapper
				aria-label="Agent Management"
				className={cn(isLoading && "bg-white/80 [&_tr]:bg-white/80 [&_td]:bg-white/80", "rounded-none border border-solid border-[#d7d7d7]")}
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
				sortDescriptor={sortDescriptor}
				onSortChange={handleSortChange}
				bottomContent={
					<>
						{(agentsCount > rowsPerPage) && (
							<div className={cn(isLoading && "opacity-20",
								"flex w-full justify-center items-center h-10 bg-[#d7d7d7]")}
							>
								<CustomPagination 
									pageLength={pageLength || 0}
									currentPage={currentPage}
									onChange={onPageChange}
									isTableLoading={isLoading}
								/>
							</div>
						)}
					</>
				}
			>
				<TableHeader columns={columns}>
					{column => <TableColumn
						key={column.name}
						align={column.name === "AgentName" || column.name === "Address" || column.name === "PrimaryPhone" || column.name === "SecondaryPhone" ? "start" : "center"}
						className={column.name === "AgentName" ? "pl-10" : ""}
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

			<AddAgentModal
				ref={addAgentRef}
				onAgentUpdate={reloadTable}
			/>

			<LaunchAgentWebsiteModal
				ref={launchAgentWebsiteRef}
				onCreateAgentWebsite={handleCreateWebsiteModal}
			/>

			<DefaultAgentWebsiteModal
				ref={defaultAgentWebsiteRef}
			/>
		</section>
	);
}
