"use client";

import React, {
	useCallback, useEffect, useRef, useState
} from "react";
import {
	useAppSelector, useAppStore
} from "@/store/hooks";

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
	cn
} from "@nextui-org/react";

import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
	faCaretDown, faComment, faSearch, faSpinner, faEdit
} from "@fortawesome/free-solid-svg-icons";

import { IUser } from "@/interfaces/global/IUser";
import { Data as IUserData } from "@/interfaces/global/IUserDetail";
import { IMyTicketsData } from "@/interfaces/components/SupportService/IGetTickets";
import { TicketConfiguration } from "@/interfaces/components/SupportService/IGetTicketsConfiguration";
import { ISupportMemberList } from "@/interfaces/components/SupportService/IGetSupportMembers";
import { RoundRobinUser } from "@/interfaces/components/SupportService/IGetRoundRobinUsers";

import {
	setTickets, clearTickets
} from "@/store/slices/SupportService/GetTicketsState";

import { useStateGlobal } from "@/misc/hooks/useStateGlobal";
import CreateTicketModal, { CreateTicketModalRefHandle } from "../modals/createTicket";
import OpenTicketModal, { OpenCommentsChatModalRefHandle } from "../modals/openTicket";
import EditTicketModal, { EditTicketModalRefHandle } from "../modals/editTicket";
import TeamMembersModal from "../modals/teamMembers";
import ApproveCostModal from "../modals/approveCost";
import CustomPagination from "@/components/custom/pagination/render";
import {
	baseInputClassNames, baseSelectClassNames
} from "@/components/primitives";

import Image from "next/image";
import imageProxyLoader from "@/src/utils/imageLoader";

export default function TableView({
	GetRoundRobinUsersData
}: {
	GetRoundRobinUsersData: RoundRobinUser
}) {

	const store = useAppStore();

	const user = useAppSelector(state => state.user) as IUser,
		userAuth = (user as any)?.FedAuth;

	const userDetail = useAppSelector(state => state.userDetail) as IUserData,
		idAppUser = userDetail?.user?.IdAppUser,
		idWebsite = userDetail?.user?.IdWebsite,
		recordType = userDetail?.user?.RecordType;

	const isAdminLevel = idWebsite === 493 && recordType === "Broker";

	const [isLoading, setIsLoading] = useState(false);
	const [isSupportMember, setSupportMember] = useState(false);

	const [currentPage, setCurrentPage, _prevPageRef, prevPage] = useStateGlobal(1);

	const [searchValue, setSearchValue, searchRef, _prevSearchRef] = useStateGlobal < string > ("");

	interface SortDescriptor {
		column: string;
		direction: "ascending" | "descending";
	}

	const [sortDescriptor, setSortDescriptor] = useState < SortDescriptor > ({
		column: "DateCreated",
		direction: "descending"
	});

	const sortRef = useRef(sortDescriptor);

	const [ticketFilter, setTicketFilter] = useStateGlobal < string > ("open");
	const filterRef = useRef(ticketFilter);

	const [_gtsAssignee, setGTSAssignee, gtsAssigneeRef, _prevGtsAssigneeRef] = useStateGlobal < string > ("");

	const [editRequestSubmitted, setEditRequestSubmitted] = useState(false);
	const [opacityTable, setOpactityTable] = useState(true);

	const [selectedTicketId, setSelectedTicketId] = useState < any | null > (null);

	const createTicketRef = useRef < CreateTicketModalRefHandle > (null);
	const editTicketRef = useRef < EditTicketModalRefHandle > (null);
	const openCommentsChatRef = useRef < OpenCommentsChatModalRefHandle > (null);

	const ticketConfiguration = useAppSelector(state => state.ticketConfiguration) as TicketConfiguration;
	const getSupportMembersData = useAppSelector(state => state.getSupportMembersData) as ISupportMemberList;
	const SupportMembersList = getSupportMembersData?.Members;

	let gtslabel = {
		IdAppUser: -1,
		Username: "GTS Assignee"
	};

	let GTSMembersWithLabel = SupportMembersList?.length > 0 ? [gtslabel, ...SupportMembersList] : [];

	const reloadTickets = ((status: boolean) => {
		setEditRequestSubmitted(status);
	});

	const applyOpacityTableHandler = ((status: boolean) => {
		setOpactityTable(!status);
	});

	const inputClassNames = {
		...baseInputClassNames,
		inputWrapper: [
			"w-48",
			"h-8",
			"min-h-8",
			...baseInputClassNames.inputWrapper
		]
	};

	const selectClassNames = {
		...baseSelectClassNames,
		trigger: [
			"w-40",
			"h-8",
			"min-h-8",
			...baseSelectClassNames.trigger
		]
	};

	useEffect(() => {
		if (editRequestSubmitted) {
			const {
				column, direction
			} = sortRef.current;
			const sortBy = direction === "descending" ? "desc" : "asc";
			const ticketFilter = filterRef.current;

			if (opacityTable) {
				setIsLoading(true);
				store.dispatch(clearTickets());
			}

			setCurrentPage(1);
			getTicketsAPI(0, column, sortBy, ticketFilter);
			setEditRequestSubmitted(false);
		}

	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [editRequestSubmitted]);

	useEffect(() => {
		if (SupportMembersList && SupportMembersList.length > 0) {
			for (let i = 0; i < SupportMembersList.length; i++) {
				if (SupportMembersList.some((obj: { IdAppUser: any; }) => obj.IdAppUser === idAppUser)) { // 10554 or 10574 or idAppUser
					setSupportMember(true);
				}
			}
		}

	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ SupportMembersList ]);

	useEffect(() => {
		const debounceTimer = setTimeout(() => {
			const {
				column, direction
			} = sortRef.current;
			const sortBy = direction === "descending" ? "desc" : "asc";
			const ticketFilter = filterRef.current;

			setIsLoading(true);
			store.dispatch(clearTickets());

			getTicketsAPI(0, column, sortBy, ticketFilter);

		}, 1000);

		return () => {
			clearTimeout(debounceTimer);
		};

	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [searchValue]);

	const ticketsData = useAppSelector(state => state.getTickets) as IMyTicketsData;

	const rowsPerPage = 25;
	const maxRecords = 500;
	const ticketRecords = ticketsData?.TotalTicketsFiltered > maxRecords
		? maxRecords
		: ticketsData?.TotalTicketsFiltered;
	const pageLength = Math.ceil(ticketRecords / rowsPerPage);

	const totalTicketsFiltered = ticketsData?.TotalTicketsFiltered ? ticketsData?.TotalTicketsFiltered : 0;
	const [filteredTickets, setFilteredTickets] = useStateGlobal(totalTicketsFiltered);

	const [pageTitleText, setPageTitleText] = useStateGlobal(totalTicketsFiltered + " Open Requests");

	const ticketReqsType = [
		{
			key: "all", label: "All Requests"
		},
		{
			key: "open", label: "Open Requests"
		},
		{
			key: "completed", label: "Completed Requests"
		}
	];

	let intervalReloadTickets = 300000;
	useEffect(() => {
		const ticketsInterval = setInterval(() => {
			const {
				column, direction
			} = sortRef.current;
			const sortBy = direction === "descending" ? "desc" : "asc";
			const ticketFilter = filterRef.current;

			setCurrentPage(1);

			if (opacityTable) {
				setIsLoading(true);
				store.dispatch(clearTickets());
			}

			getTicketsAPI(0, column, sortBy, ticketFilter);

		}, intervalReloadTickets);

		return () => clearInterval(ticketsInterval);

	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [filteredTickets, opacityTable]);

	useEffect(() => {
		const locationHash = window.location.hash;
		if (locationHash.indexOf("#ticket") !== -1) {
			const idTicket = parseInt(locationHash.replace("#ticket", ""));

			if (idTicket > 0) {
				setSelectedTicketId(idTicket);
			}
		}
	}, []);

	const getInitials = (name: any | null | undefined): string => {
		if (typeof name === "undefined" || name === null) {
			return "?";
		}
		if (name.length < 3) {
			return name;
		}

		name = name.toUpperCase().split(" ");
		let str = "";
		const limit = name.length > 2 ? 2 : name.length;
		for (let i = 0; i < limit; i++) {
			str += name[i].substr(0, 1);
		}
		return str;
	};

	const getTicketsAPI = async (from: number, column: any, sortBy: any, ticketFilter: any) => {
		const response = await fetch(
			"/api/supportservices/getTickets",
			{
				method: "POST",
				body: JSON.stringify({
					token: userAuth,
					Start: from,
					Count: rowsPerPage,
					SortColumn: column,
					SortMode: sortBy,
					SearchKey: searchRef?.current || "",
					GTSAssignee: gtsAssigneeRef?.current || "",
					TicketStatus: ticketFilter !== "" ? ticketFilter : ""
				})
			}
		);

		const data = await response.json();
		const MyTickets = data?.Data?.Data; // ?.Tickets;
		setFilteredTickets(MyTickets.TotalTicketsFiltered);

		const ticketCount = MyTickets.TotalTicketsFiltered ? MyTickets.TotalTicketsFiltered : 0;
		let titleText = parseInt(ticketCount) > 0 ? ticketCount : "No";
		switch (ticketFilter) {
			case "completed":
				titleText += " Completed Requests";
				break;
			case "open":
				titleText += " Open Requests";
				break;
			default:
				titleText += " Requests";
				break;
		}

		setPageTitleText(titleText);
		store.dispatch(setTickets(MyTickets));

		setIsLoading(false);
	};

	const onPageChange = async (newPage: any) => {
		setCurrentPage(newPage, async (newPage) => {
			await newPageTickets(newPage);
		});
	};

	const newPageTickets = async (newPage: number) => {
		if (newPage !== prevPage?.current) {
			setIsLoading(true);
			store.dispatch(clearTickets());

			const from = (newPage - 1) * rowsPerPage;
			const {
				column, direction
			} = sortDescriptor;
			const sortBy = direction === "descending" ? "desc" : "asc";
			const ticketFilter = filterRef.current;

			getTicketsAPI(from, column, sortBy, ticketFilter);
		}
	};

	const fetchSortData = useCallback(async (sortDescriptor: any) => {
		const {
			column, direction
		} = sortDescriptor;
		const sortBy = direction === "descending" ? "desc" : "asc";
		const ticketFilter = filterRef.current;

		setCurrentPage(1);
		setIsLoading(true);

		store.dispatch(clearTickets());

		getTicketsAPI(0, column, sortBy, ticketFilter);

	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	const handleSortChange = (descriptor: any) => {
		setSortDescriptor(descriptor);
		fetchSortData(descriptor);
	};

	const handleTicketRequestsChange = (e: any) => {
		const filterValue = e.target.value === "all" ? "" : e.target.value;
		setTicketFilter(filterValue);
		setCurrentPage(1);

		const {
			column, direction
		} = sortDescriptor;
		const sortBy = direction === "descending" ? "desc" : "asc";

		setIsLoading(true);
		store.dispatch(clearTickets());

		getTicketsAPI(0, column, sortBy, filterValue);
	};

	const handleGTSAssigneeChange = (e: any) => {
		const assignee = e.target.value === "-1" ? "" : e.target.value;
		setGTSAssignee(assignee);
		setCurrentPage(1);

		const {
			column, direction
		} = sortDescriptor;
		const sortBy = direction === "descending" ? "desc" : "asc";
		const ticketFilter = filterRef.current;

		setIsLoading(true);
		store.dispatch(clearTickets());

		getTicketsAPI(0, column, sortBy, ticketFilter);
	};

	const handleSearchInput = useCallback(async (searchValue: any) => {
		setSearchValue(searchValue);
		setCurrentPage(1);
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	const rows = ticketsData?.Tickets?.map((ticket, index) => {

		let TicketIdName: any;
		if (isSupportMember || isAdminLevel) {
			TicketIdName = ticket.UserName;
		}
		else {
			TicketIdName = ticket.IdTicket;
		}

		const IdProductType = ticketConfiguration?.ProductTypes?.find((item: any) => item.Key.toString() === ticket.IdProductType.toString());
		const ProductName = IdProductType !== undefined ? IdProductType.Value : "Other";

		const Assignee = SupportMembersList && SupportMembersList.length > 0 ? SupportMembersList.filter((members: { IdAppUser: number; }) => ticket.GTSAssignee === members.IdAppUser)[0] : "";
		const GTSAssignee = Assignee ? Assignee.Username : "";

		const IdTicketType = ticketConfiguration?.TicketTypes?.find((item: any) => item.Key.toString() === ticket.IdType.toString());
		const TicketType = IdTicketType !== undefined ? IdTicketType.Value : "Other";

		let Cost;
		if ((ticket.DateApprovedFormatted.toString() === "" || ticket.DateApprovedFormatted.toString() === "0") && ticket.Amount === 0 && ticket.IdCostType.toString() === "1") {
			Cost = "Estimating";
		}
		else if (ticket.Amount === 0) {
			Cost = "Free Of Charge";
		}
		else {
			Cost = ticket.Amount;
		}

		let TicketStatus = "";
		const StatusType = ticketConfiguration?.StatusTypes?.find((item: any) => item.Key.toString() === ticket.IdStatus.toString());
		if (ticket.DateCompleted === null || ticket.DateCompleted === "") {
			TicketStatus = StatusType !== undefined ? StatusType.Value : "n/a ";

			if ((ticket.DateApprovedFormatted === "" || ticket.DateApprovedFormatted.toString() === "0") && ticket.IdCostType.toString() === "2" && ticket.Amount !== 0) {
				TicketStatus = "";
			}
		}
		else {
			const event: Date = new Date(parseInt(ticket.DateCompleted.replace(/\D/g, "")));
			const options: Intl.DateTimeFormatOptions = {
				year: "numeric",
				month: "numeric",
				day: "numeric"
			};

			TicketStatus = event.toLocaleDateString("en-EN", options);
		}

		let Approved = "";
		if (ticket.DateApproved === null || ticket.DateApproved === "") {
			if ((ticket.DateApprovedFormatted.toString() === "" || ticket.DateApprovedFormatted.toString() === "0") && ticket.Amount !== 0 && ticket.IdCostType.toString() === "2") {
				Approved = "Approve";
			}
			else if (ticket.IdCostType.toString() === "4") {
				Approved = "Declined";
			}
			else {
				Approved = "";
			}
		}
		else {
			const event: Date = new Date(parseInt(ticket.DateApproved.replace(/\D/g, "")));
			const options: Intl.DateTimeFormatOptions = {
				year: "numeric",
				month: "numeric",
				day: "numeric"
			};

			Approved = event.toLocaleDateString("en-EN", options);
		}

		let LastCommentDate = "";
		if (ticket.LastCommentDate) {

			const event: Date = new Date(parseInt(ticket.LastCommentDate.replace(/\D/g, "")));
			const options: Intl.DateTimeFormatOptions = {
				year: "numeric",
				month: "numeric",
				day: "numeric",
				hour: "numeric",
				minute: "numeric"
			};

			LastCommentDate = event.toLocaleDateString("en-EN", options);
		}

		let CommenterName = getInitials(ticket.LastCommentAuthor);
		// TicketComment += "<div><div>" + LastCommentDate + "</div><div class=\"comment-summary\">" + ticket.LastComment + "</div></div>";

		const ProfileImage = ticket.LastCommentAuthorLogo;

		const isTicketCompleted = ticket.DateCompletedFormatted !== "" && ticket.DateCompletedFormatted !== "0" && ticket.DateCompletedFormatted !== "01/01/0001";

		return {
			"Key": index,
			"Created": ticket.DateCreatedFormatted,
			"IdTicket": ticket.IdTicket,
			"TicketIdName": TicketIdName, // ticket.IdTicket,
			"ProductName": ProductName, // ticket.IdProductType,
			"Title": ticket.Title,
			"Assignee": GTSAssignee,
			"TicketType": TicketType,
			"Cost": Cost,
			"Approved": Approved,
			"TicketStatus": TicketStatus,
			"ProfileImage": ProfileImage,
			"CommenterName": CommenterName,
			"LastCommentDate": LastCommentDate,
			"Comment": ticket.LastComment,
			"isTicketCompleted": isTicketCompleted
		};
	});

	const columns = [{
		label: "Created",
		key: "Created",
		name: "DateCreated",
		width: "160px",
		orderable: true
	}, {
		label: isSupportMember || isAdminLevel ? "Client" : "Request ID",
		key: "RequestId",
		name: "requestid",
		width: "160px",
		orderable: false
	}, {
		label: "Product",
		key: "Product",
		name: "IdProductType",
		width: "100px",
		orderable: true
	}, {
		label: "Request Title",
		key: "RequestTitle",
		name: "requesttitle",
		width: "160px",
		orderable: false
	}, {
		label: "Assignee",
		key: "Assignee",
		name: "assignee",
		width: "160px",
		orderable: false
	}, {
		label: "Type",
		key: "Type",
		name: "IdType",
		width: "160px",
		orderable: true
	}, {
		label: "Cost",
		key: "Cost",
		name: "cost",
		width: "160px",
		orderable: false
	}, {
		label: "Approved",
		key: "Approved",
		name: "DateApproved",
		width: "160px",
		orderable: true
	}, {
		label: "Completed",
		key: "Completed",
		name: "DateCompleted",
		width: "160px",
		orderable: true
	}, {
		label: "Last Comment",
		key: "Last Comment",
		name: "LastCommentDate",
		width: "160px",
		orderable: true
	}, {
		label: "",
		key: "Actions",
		name: "Actions",
		width: "160px",
		orderable: true
	}];

	const renderCell = React.useCallback((ticket: any, columnKey: any) => {

		const cellValue = ticket[columnKey];
		let ticketTitle: any = "";

		switch (columnKey) {
			case "DateCreated":
				return (
					<>
						<div className={ticket.isTicketCompleted ? "text-[#ccc]" : ""}>{ticket.Created}</div>
					</>
				);
			case "requestid":
				return (
					<>
						<div className={ticket.isTicketCompleted ? "text-[#ccc]" : ""}>{ticket.TicketIdName}</div>
					</>
				);
			case "IdProductType":
				return (
					<>
						<div className={ticket.isTicketCompleted ? "text-[#ccc] text-center" : "text-center"}>{ticket.ProductName}</div>
					</>
				);
			case "requesttitle":
				if (isSupportMember || isAdminLevel) {
					ticketTitle = ticket.Title;
					ticketTitle += "<div class=\"js-ticket-id\"  data-ticket-id=\"" + ticket.IdTicket + "\">" + ticket.IdTicket + "</div>";
				}
				else {
					ticketTitle = ticket.Title;
				}
				return (
					<>
						<div className={ticket.isTicketCompleted ? "text-[#ccc]" : ""} dangerouslySetInnerHTML={{ __html: ticketTitle }} />
						{ /* {titleTitle} */}
					</>
				);
			case "assignee":
				return (
					<>
						<div className={ticket.isTicketCompleted ? "text-[#ccc] text-center" : "text-center"}>{ticket.Assignee}</div>
					</>
				);
			case "IdType":
				return (
					<>
						<div className="text-center">{ticket.TicketType}</div>
					</>
				);
			case "cost":
				return (
					<>
						<div className={ticket.isTicketCompleted ? "text-[#ccc] text-center" : "text-center"}>{ticket.Cost}</div>
					</>
				);
			case "DateApproved":
				return (
					<>
						<div className={ticket.isTicketCompleted ? "text-[#ccc] text-center" : "text-center"}>
							{ticket.Approved === "Approve" ?
								<ApproveCostModal
									idTicket={ticket.IdTicket}
									isServiceChargeConfirmed={() => reloadTickets(true)}
								/>
								: ticket.Approved}
						</div>
					</>
				);
			case "DateCompleted":
				return (
					<>
						<div className={ticket.isTicketCompleted ? "text-[#ccc] text-center" : "text-center"}>{ticket.TicketStatus}</div>
					</>
				);
			case "LastCommentDate":
				return (
					<>
						<div className="flex items-center">
							{ticket.ProfileImage ?
								<Image
									loader={imageProxyLoader}
									alt={ticket.TicketType}
									src={ticket.ProfileImage}
									height={32}
									width={32}
									className={"w-[32px] h-[32px] leading-8 rounded-full mr-[5px] flex-shrink-0"}
								/>
								:
								<span className="w-[32px] h-[32px] leading-8 text-center text-[#d7d7d7] bg-[#999999] font-bold text-sm rounded-full mr-[5px] flex-shrink-0">{ticket.CommenterName}</span>
							}
							<div className="leading-7">
								<div className={ticket.isTicketCompleted ? "text-[#ccc]" : "text-[#707070]"}>{ticket.LastCommentDate}</div>
								<div className={ticket.isTicketCompleted ? "text-[#ccc]" : "text-[#707070] whitespace-nowrap overflow-ellipsis overflow-hidden max-w-[212px]"}>{ticket.Comment}</div>
							</div>
						</div>
					</>
				);
			case "Actions":
				return (
					<>
						<div className="flex">
							<div className="mr-2" data-id={ticket.IdTicket}>
								<Button color="default" radius="none"
									onPress={() => {
										setSelectedTicketId(ticket.IdTicket);
										openCommentsChatRef.current?.open(ticket.IdTicket);
									}}
									className="bg-[#999999] p-[9px] rounded-sm min-w-92 h-[25px] w-[25px]"
								>
									<FontAwesomeIcon icon={faComment} color="#d7d7d7" size="sm" />
								</Button>

							</div>
							{(isSupportMember || isAdminLevel) && (
								<div>
									<Button color="default" radius="none"
										onPress={() => {
											editTicketRef.current?.open(ticket.IdTicket);
										}}
										className="bg-[#999999] p-[9px] rounded-sm min-w-92 h-[25px] w-[25px]"
									>
										<FontAwesomeIcon icon={faEdit} color="#d7d7d7" size="sm" />
									</Button>

								</div>
							)}
						</div>
					</>
				);
			default:
				return cellValue;
		}
	}, [isSupportMember, isAdminLevel]);

	return (
		<section>
			<div className="flex justify-between items-center p-5">
				<div className="flex basis-1/3">
					<div>
						<Input
							placeholder={isSupportMember || isAdminLevel ? "Client Name, Request Title or ID" : "Request Title or ID"}
							classNames={inputClassNames}
							startContent={
								<span className="inline-flex items-center justify-center w-3 h-3">
									<FontAwesomeIcon icon={faSearch} style={{
										fontSize: "12px", color: "#666666", fontWeight: "400"
									}} />
								</span>}
							onValueChange={handleSearchInput}
							aria-label="Search"
						/>
					</div>
					<div>
						<div className="mx-2">
							{isAdminLevel && SupportMembersList && (
								<Select
									variant="bordered"
									placeholder=" "
									radius="none"
									selectorIcon={<FontAwesomeIcon icon={faCaretDown} style={{
										width: "11px", height: "11px", top: "8px", right: "4px"
									}} />}
									classNames={selectClassNames}
									defaultSelectedKeys={["-1"]}
									onChange={handleGTSAssigneeChange}
									aria-label="Tickets Filter By Members"
								>
									{GTSMembersWithLabel.map(member => (
										<SelectItem
											key={member.IdAppUser}
											hideSelectedIcon={true}
											classNames={{
												base: "rounded-none pl-[6px] pr-0 gap-0 text-[#666] data-[hover=true]:bg-[#1b75d0] data-[selectable=true]:focus:bg-[#1b75d0] data-[hover=true]:text-[#fff] data-[selectable=true]:focus:text-[#fff]",
												title: "text-xs"
											}}
										>
											{member.Username}
										</SelectItem>
									))}

								</Select>
							)}
						</div>
					</div>
					<div>
						{isAdminLevel && (
							<TeamMembersModal
								GetRoundRobinUsersData={GetRoundRobinUsersData}
							/>
						)}
					</div>
				</div>
				<div className="text-DarkNavyBlue font-bold basis-1/3 text-center"> {pageTitleText} </div>
				<div className="basis-1/3 text-right">
					{isSupportMember || isAdminLevel ?
						<Select
							variant="bordered"
							placeholder=" "
							radius="none"
							selectorIcon={<FontAwesomeIcon icon={faCaretDown} style={{
								width: "11px", height: "11px", top: "8px", right: "4px"
							}} />}
							className="w-[150px] float-right"
							classNames={selectClassNames}
							defaultSelectedKeys={["open"]}
							onChange={handleTicketRequestsChange}
							aria-label="Filter Requests"
						>
							{ticketReqsType.map(reqType => (
								<SelectItem
									key={reqType.key}
									hideSelectedIcon={true}
									classNames={{
										base: "rounded-none pl-[6px] pr-0 gap-0 text-[#666] data-[hover=true]:bg-[#1b75d0] data-[selectable=true]:focus:bg-[#1b75d0] data-[hover=true]:text-[#fff] data-[selectable=true]:focus:text-[#fff]",
										title: "text-xs"
									}}
								>
									{reqType.label}
								</SelectItem>
							))}
						</Select>
						:
						<>
							<Button color="default" radius="sm" size="sm"
								onPress={() => {
									createTicketRef.current?.open();
								}}
								className="uppercase font-semibold text-white text-[10px] bg-[#92a1c1] py-[5px] px-[10px] rounded-sm min-w-92 h-[26px]">
								New Request <span className="text-[16px] ">+</span>
							</Button>
						</>
					}
				</div>
			</div>

			<Table
				isStriped
				removeWrapper
				aria-label="Support Service Manager"
				className={cn(isLoading && "bg-white/80 [&_tr]:bg-white/80 [&_td]:bg-white/80", "rounded-none border border-solid border-[#d7d7d7]")}
				classNames={{
					wrapper: "p-0",
					table: !opacityTable ? "opacity-50 select-none" : "",
					th: "bg-[#d7d7d7] text-[#8d8d8d] text-[11px] font-bold data-[hover=true]:text-[#8d8d8d] first:rounded-none last:rounded-none",
					thead: "rounded-none",
					td: "text-[11px]",
					tr: `
						data-[first=true]:bg-[#f6f8fb]
						data-[odd=true]:bg-[#ffffff]
						data-[middle=true]:bg-[#f6f8fb]
						data-[last=true]:bg-[#f6f8fb]
					`,
					sortIcon: "opacity-100"
				}}
				sortDescriptor={sortDescriptor}
				onSortChange={handleSortChange}
				bottomContent={
					<>
						{(filteredTickets > rowsPerPage) && (
							<div className="flex w-full justify-center items-center mb-8 h-10 bg-[#d7d7d7]">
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
						align={column.name === "IdProductType" || column.name === "assignee" || column.name === "IdType" || column.name === "cost" ||
							column.name === "DateApproved" || column.name === "DateCompleted" || ((!isAdminLevel && !isSupportMember) && column.name === "requestid") ? "center"
							: "start"}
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
					emptyContent={"No data available in table"}
				>
					{item => (
						<TableRow key={item.Key}>
							{columnKey => (<TableCell>{renderCell(item, columnKey)}</TableCell>)}
						</TableRow>
					)}
				</TableBody>
			</Table>

			<OpenTicketModal
				ref={openCommentsChatRef}
				idTicket={selectedTicketId}
				isCommentModalOpened={status => applyOpacityTableHandler(status)}
				isCommentSubmitted={status => reloadTickets(status)}
			/>

			<CreateTicketModal
				ref={createTicketRef}
				isTicketCreated={status => reloadTickets(status)}
			/>

			<EditTicketModal
				ref={editTicketRef}
				isTicketUpdated={status => reloadTickets(status)}
			/>
		</section>
	);
}
