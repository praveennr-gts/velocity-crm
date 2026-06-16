"use client";

import React, {
	useEffect, useRef, useState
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
	Input
} from "@nextui-org/react";

import { Link } from "@nextui-org/link";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
	faSearch, faSpinner, faEdit, faCircle, faRemove, faBars
} from "@fortawesome/free-solid-svg-icons";

import { IGetMlsStatusList } from "@/interfaces/components/MlsIntegration/IGetMlsStatusList";
import { MlsResult } from "@/interfaces/components/MlsIntegration/IGetWebsiteAssociations";
import { pushNotification } from "@/store/slices/NotificationsModule";

import AddMLSModal, { AddMlsModalRefHandle } from "../modals/addMLS";
import DeleteMLSModal from "../modals/deleteMLS";
import MlsApprovalModal, { MlsApprovalModalRefHandle } from "../modals/mlsApproval";

import {
	getLastUpdatedInfo
} from "@/src/utils/client-side";

import Image from "next/image";
import imageProxyLoader from "@/src/utils/imageLoader";

export default function TableView ({
	getIdWebsite,
	getMlsStatusList,
	isMlsCoOrdinator,
	getSelectedMls
} : {
	getIdWebsite: number,
	getMlsStatusList: IGetMlsStatusList,
	isMlsCoOrdinator: boolean,
	getSelectedMls: any
}) {

	const store = useAppStore();

	const [isLoading, setIsLoading] = useState(true);
	const [mlsData, setMlsData] = useState<MlsResult[]>([]);
	const [getMlsRecord, setMlsRecord] = useState(0);
	const [searchIdWebsite, setSearchIdWebsite] = useState<any>("");
	const [getWebsitesList, setWebsitesList] = useState([]);
	const [clientName, setClientName] = useState<any>("");
	const [hasSearchData, setNoSearchData] = useState(false);
	const [idWebsite, setIdWebsite] = useState(getIdWebsite);

	const addMlsModalRef = useRef<AddMlsModalRefHandle>(null);
	const mlsApprovalModalRef = useRef<MlsApprovalModalRefHandle>(null);
	const lastUpdatedInfo = getLastUpdatedInfo();

	const [isDragging, setIsDragging] = useState(false);
	const draggedItemRef = useRef(null);
	const hoveredItemRef = useRef(null);
	
	useEffect(() => {
		if (sessionStorage.getItem("idWebsite") !== null) {
			const idWebsite = sessionStorage.getItem("idWebsite") || getIdWebsite;
			setClientName(idWebsite);
			fetchData(idWebsite, "mlsstaff");
		}
		else if (isMlsCoOrdinator) {
			if (idWebsite) fetchData(idWebsite, "mlsstaff");
			else setIsLoading(false);
		}
		else {
			fetchData(idWebsite);
		}
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	useEffect(() => {
		const debounceTimer = setTimeout(() => {
			getBrokerWebsites(searchIdWebsite);
		}, 1000);

		return () => {
			clearTimeout(debounceTimer);
		};
	}, [searchIdWebsite]);

	const fetchData = async (idWebsite: any, level?: any, action?: any) => {
		setIsLoading(true);
		setMlsData([]);

		const response = await fetch(
			"/api/mlsintegration/getMlsByWebsiteId",
			{
				method: "POST",
				headers: {
					"Content-Type": "application/json"
				},
				body: JSON.stringify({
					idWebsite: parseInt(idWebsite)
				})
			}
		);

		if (response.ok) {
			setIsLoading(false);
			setIdWebsite(idWebsite);

			const responseBE = await response.json();
			const getMlsData = responseBE?.data;

			if (getMlsData.length > 0) {

				if (level === "mlsstaff" || action === "DeleteMLS") {
					getSelectedMls(idWebsite, getMlsData[0].IdMls, getMlsData[0].Name);
				}

				const mlsDataWithColorCodes= [];

				for (let i = 0; i < getMlsData.length; i++) {
					mlsDataWithColorCodes.push({
						...getMlsData[i],
						...statusColorList.find(data => data.IdStatus === getMlsData[i].IdStatus)
					});
				}

				setMlsData(mlsDataWithColorCodes);
			}
			else {
				setMlsData([]);
				getSelectedMls(idWebsite, -1, "");
			}
		}
		else {
			setMlsData([]);
			getSelectedMls(idWebsite, -1, "");
		}

		setIsLoading(false);
		sessionStorage.removeItem("idWebsite");
	};

	const handleRefreshMlsTableData = (idWebsite: any, idMls?:any, mlsName?: any, action?: any, level?: any) => {
		fetchData(idWebsite, level, action);

		if (level !== "mlsstaff" && action !== "DeleteMLS") {
			getSelectedMls(idWebsite, idMls, mlsName);
		}
	};

	const handleSearchIdWebsite = (keyword: any) => {
		setSearchIdWebsite(keyword);
	};

	const statusColorList = [
		{
			IdStatus: 1,
			StatusColorCode: "#91a1c1"
		},
		{
			IdStatus: 2,
			StatusColorCode: "#91a1c1"
		},
		{
			IdStatus: 3,
			StatusColorCode: "#ffc90d"
		},
		{
			IdStatus: 4,
			StatusColorCode: "#6ab785"
		},
		{
			IdStatus: 5,
			StatusColorCode: "#d87271"
		},
		{
			IdStatus: 6,
			StatusColorCode: "#d67449"
		},
		{
			IdStatus: 7,
			StatusColorCode: "#d87271"
		}
	];

	const activateMLS = async (data: any) => {
		const updatedStatus = !(data.DataStatus === "Active"),
			promptText = updatedStatus ? "Activated" : "Deactivated";

		const requestPayload = {
			idWebsite: data.IdWebsite,
			idMLS: data.IdMls,
			dataToSend: {
				active: updatedStatus,
				meta: lastUpdatedInfo
			}
		};

		try {
			const response = await fetch(
				"/api/mlsintegration/activateMLS",
				{
					method: "PUT",
					headers: {
						"Content-Type": "application/json"
					},
					body: JSON.stringify(requestPayload)
				});

			const params = {
				IdMLS: data.IdMls,
				IsActive: updatedStatus
			};

			if (response.ok) {
				fetchData(data.IdWebsite);
				setMLSActiveStatus(params, promptText);
			}
			else {
				console.error("Failed to activate/de-activate mls");
			}
		}
		catch (error) {
			console.error("Error activating/deactivating mls:", error);
		}

	};

	const setMLSActiveStatus = async(requestPayload: any, promptText: string) => {
		try {
			const response = await fetch(
				"/api/mlsintegration/setMlsStatusInDB",
				{
					method: "POST",
					headers: {
						"Content-Type": "application/json"
					},
					body: JSON.stringify(
						requestPayload
					)
				});

			if (response.ok) {
				store.dispatch(pushNotification({
					title: "MLS Integration",
					message: "MLS " + promptText + " Successfully",
					type: "success"
				}));
			}
			else {
				store.dispatch(pushNotification({
					title: "MLS Integration",
					message: "Please retry",
					type: "danger"
				}));
			}
		}
		catch (error) {
			console.error("Error deleting MLS from DB:", error);
		}
	};

	const getBrokerWebsites = async(searchIdWebsite: any) => {
		if (searchIdWebsite) {
			const requestPayload = {
				keyword: searchIdWebsite
			};

			const response = await fetch(
				"/api/mlsintegration/getBrokerWebsites",
				{
					method: "POST",
					headers: {
						"Content-Type": "application/json"
					},
					body: JSON.stringify(
						requestPayload
					)
				}
			);

			if (response.ok) {
				setIsLoading(false);
				const data = await response.json(),
					websitesList = data.data?.Data?.Websites;

				setNoSearchData(false);
				setWebsitesList(websitesList);

				if (websitesList.length === 0) {
					setNoSearchData(true);
				}
			}
		}
		else {
			setNoSearchData(false);
			setWebsitesList([]);
		}
	};

	const handleClientName = (option: any) => {
		setIdWebsite(option.IdWebsite);
		fetchData(option.IdWebsite, "mlsstaff", null);
		setSearchIdWebsite("");
		setClientName(option.ClientName);
		setWebsitesList([]);
	};

	const handleClearData = () => {
		setClientName("");
		setMlsData([]);
		setIdWebsite(0);
		getSelectedMls(0, -1, "");
	};

	const handleSelectedMls = (idWebsite: any, selectedMlsId: any, selectedMlsName: any) => {
		getSelectedMls(idWebsite, selectedMlsId, selectedMlsName);
	};

	const handleDragStart = (e: any, index: any) => {
		draggedItemRef.current = index;
		setIsDragging(true);
	};

	const handleDragEnter = (e: any, index: any) => {
		hoveredItemRef.current = index;
	};

	const handleDragOver = (e: any) => {
		e.preventDefault();
	};

	const handleDrop = async () => {
		const newItems = mlsData;
		const draggedIndex: any = draggedItemRef.current;
		const hoveredIndex: any = hoveredItemRef.current;
  
		// Remove the dragged item from its original position
		const [draggedItem] = newItems.splice(draggedIndex, 1);
		// Insert the dragged item at the new position
		newItems.splice(hoveredIndex, 0, draggedItem);

		const mlsIdList = newItems.map(data => data.IdMls);

		const requestPayload = {
			idWebsite: idWebsite,
			dataToSend: {
				mlsIds: mlsIdList,
				meta: lastUpdatedInfo
			}
		};
  
		try {
			const response = await fetch(
				"/api/mlsintegration/updatePriorityOrder",
				{
					method: "PUT",
					headers: {
						"Content-Type": "application/json"
					},
					body: JSON.stringify(requestPayload)
				});

			if (response.ok) {
				fetchData(idWebsite);

				store.dispatch(pushNotification({
					title: "Success",
					message: "Priority Order Updated Successfully",
					type: "success"
				}));
			}
			else {
				console.error("Failed to update priority order");
			}
		}
		catch (error) {
			console.error("Error updating priority order:", error);
		}

		setIsDragging(false);
  
		// Reset refs
		draggedItemRef.current = null;
		hoveredItemRef.current = null;
	};

	const columns = [{
		label: "",
		key: "Index",
		name: "RowIndex",
		width: "30px",
		orderable: false
	}, {
		label: "MLS Name",
		key: "MlsName",
		name: "MlsName",
		width: "150px",
		orderable: false
	}, {
		label: "MLS Approval",
		key: "MlsApproval",
		name: "MlsApproval",
		width: "100px",
		orderable: false
	}, {
		label: "Data Status",
		key: "DataStatus",
		name: "DataStatus",
		width: "160px",
		orderable: false
	}, {
		label: "",
		key: "Actions",
		name: "Actions",
		width: "40px",
		orderable: false
	}];

	const rows = mlsData?.map((data: any, index: any) => {
		return {
			"Key": index,
			"IdWebsite": idWebsite,
			"IdMls": data.IdMls,
			"MlsName": data.Name,
			"MlsApproval": data.MLSApproval,
			"IdStatus": data.IdStatus,
			"DataStatus": data.DataStatus,
			"StatusColorCode": data.StatusColorCode,
			"AggrementDocumentUrl": data.AggrementDocumentUrl            
		};
	});

	const renderCell = React.useCallback((data: any, columnKey: any) => {

		const cellValue = data[columnKey];
		const rowKey: any = data.Key + 1;

		let btnTitle = "",
			btnColor = "",
			defaultBtnStyle = " p-[5px] rounded-sm min-w-92 h-[20px] w-[20px] hover:bg-[#000c57]";

		switch (columnKey) {
			case "RowIndex":
				return (
					<>
						<div key={data.IdMls}
							data-id={data.IdMls}
							className="group relative flex items-center justify-center overflow-hidden bg-[#91a1c1] w-[20px] h-[20px] rounded-sm text-[#fff] text-center pt-[3px] ml-[5px] cursor-pointer"
						> 
							<span className="absolute transition-opacity duration-100 group-hover:opacity-0">{rowKey}</span>
							<FontAwesomeIcon icon={faBars} className="absolute top-[4px] opacity-0 transition-all duration-100 group-hover:opacity-100 group-hover:scale-90 text-xs" />
						</div>                           
					</>
				);            
			case "MlsName":
				return (
					<div className="text-[#000c5b] text-[11px] cursor-pointer pl-0 w-[210px]"
						data-id={data.IdMls}
						data-name={data.MlsName}
						onClick={() => handleSelectedMls(data.IdWebsite, data.IdMls, data.MlsName)}
					>{data.MlsName}</div>
				);
			case "MlsApproval":
				return (
					<>
						<div className="flex items-center">
							<FontAwesomeIcon icon={faCircle} style={{
								fontSize: "10px", color: `${data.StatusColorCode}`, fontWeight: "400", marginRight: "6px"
							}} />

							{data?.AggrementDocumentUrl && data.AggrementDocumentUrl !== "undefined" ? 
								<Link
									isExternal
									className="text-[#000c5b] text-[11px] inline-block"
									href={data.AggrementDocumentUrl}
								><span>{data.MlsApproval}</span></Link>
								: 
								<span className="text-[#58585a] text-[11px]">{data.MlsApproval}</span>
							}
						</div>
					</>
				);
			case "DataStatus":
				return (
					<div className="text-center text-[#707070]">{data.DataStatus}</div>
				);
			case "Actions":
				if (data.MlsApproval === "Approved" && data.DataStatus === "Inactive") {
					btnTitle = "Activate";
					btnColor = "bg-[#ccc]" + defaultBtnStyle;
				}
				else if (data.MlsApproval === "Denied" && data.DataStatus === "Inactive") {
					btnTitle = "";
					btnColor = "";
				}
				else if (data.DataStatus === "Test Data" || data.DataStatus === "Inactive") {
					btnTitle = "Delete";
					btnColor = "bg-[#ccc]" + defaultBtnStyle;
				}
				else {
					btnTitle = "Deactivate";
					btnColor = "bg-[#91a1c1]" + defaultBtnStyle;
				}

				return (
					<>
						<div className="flex">
							{ isMlsCoOrdinator && (
								<div className="mr-2">
									<Button color="default" radius="none"
										onPress={() => {
											setMlsRecord(data);
											mlsApprovalModalRef.current?.open();
										}}
										className="bg-[#ccc] p-[5px] rounded-sm min-w-92 h-[20px] w-[20px] hover:bg-[#000c57]"
									>
										<FontAwesomeIcon icon={faEdit} color="#fff" size="sm"  />
									</Button>
								</div>
							)}
							{ !isMlsCoOrdinator && (
								<div>
									{ data.MlsApproval === "Approved" && data.DataStatus === "Inactive" ? (
										<>
											<Button color="default" radius="none" title={btnTitle}
												onPress={() => {
													activateMLS(data);
												}}
												className={btnColor}
											>
												<Image
													loader={imageProxyLoader}
													alt="Icon Dot"
													src={"https://s3.amazonaws.com/gabriels-velocity.xcelerate-us/assets/Velocity/svg/icon-circle-dot-regular.svg"}
													height={16}
													width={18}
													className={"w-auto h-auto bg-no-repeat bg-cover inline-block"}
												/>
											</Button>
										</>
									) :
										data.MlsApproval === "Denied" && data.DataStatus === "Inactive" ? (
											<></>
										) :
											data.DataStatus === "Test Data" || data.DataStatus === "Inactive" ? (
												<>
													<Button color="default" radius="none"
														title={btnTitle}
														className={btnColor}
													>
														<DeleteMLSModal 
															idWebsite={data.IdWebsite}
															idMls={data.IdMls}
															isDeleteMLSConfirmed={(id: any, action: any) => handleRefreshMlsTableData(id, data.IdMls, data.MlsName, action, null)}
														/>
													</Button>
												</>                                        
											) :
												<>
													<Button color="default" radius="none"
														title={btnTitle}
														onPress={() => {
															activateMLS(data);
														}}
														className={btnColor}
													>
														<Image
															loader={imageProxyLoader}
															alt="Icon Dot"
															src={"https://s3.amazonaws.com/gabriels-velocity.xcelerate-us/assets/Velocity/svg/icon-circle-dot-regular.svg"}
															height={16}
															width={18}
															className={"w-auto h-auto bg-no-repeat bg-cover inline-block"}
														/>
													</Button>
												</>
									}
								</div>
							)}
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
			<div className="flex justify-between items-center uppercase mt-[22px] pb-[19px]">
				<div className="text-[#000c5b] text-[13px] font-bold">Multiple Listing Service</div>
				<div className="flex items-end">
					{ !isMlsCoOrdinator && (
						<Button color="default" radius="sm"
							onPress={() => {
								addMlsModalRef.current?.open();
							}}
							className="flex justify-around content-around uppercase font-bold text-white text-[10px] bg-[#91a1c1] pt-[7px] pr-0 pb-[8px] pl-0 rounded-sm min-w-[100px] h-[30px] cursor-pointer"
						>
							Add MLS <span className="text-[16px] ">+</span>
						</Button>
					)}
					{ isMlsCoOrdinator && (
						<div>
							<Input
								placeholder="Enter ID or Name"
								classNames={{
									base: "border-[#d7d7d7] mr-[12px]",
									input: [
										"bg-[#fff]",
										"rounded-none",
										"text-[#666]",
										"group-data-[has-value=true]:text-[#666]",
										"font-normal",
										"text-xs",
										"placeholder:text-[#666]",
										"placeholder:font-normal",
										"placeholder:text-xs",
										"data-[focus=true]:bg-[#fff]"
									],
									innerWrapper: "bg-[#fff] rounded-none",
									inputWrapper: [
										"w-[184px]",
										"h-[37px]",
										"min-h-[30px]",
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
								startContent={<FontAwesomeIcon icon={faSearch} style={{
									fontSize: "12px", color: "#666666", fontWeight: "400"
								}}/>}
								endContent={clientName ? <FontAwesomeIcon onClick={() => handleClearData() } icon={faRemove} style={{
									fontSize: "12px", color: "#000", fontWeight: "600", cursor: "pointer"
								}}/> : ""}
								value={searchIdWebsite || clientName}
								onValueChange={handleSearchIdWebsite}
								aria-label="Search"
							/>
							{getWebsitesList.length > 0 &&  
								<>
									<div className="relative z-10">
										<ul
											className="absolute border border-solid border-[#68a6ce] bg-[#fff] w-[184px] max-h-[215px] overflow-y-auto"
										>
											{getWebsitesList.map((option: any) => (
												<li
													key={option.IdWebsite}
													className="border border-solid border-[#d9d9d9] cursor-pointer py-0 px-[10px] text-xs leading-7"
													onClick={() => handleClientName(option)}
												>
													{option.ClientName}
												</li>
											))} 
										</ul>
									</div>
								</>
							}
							{ hasSearchData && (
								<>
									<div className="relative z-10">
										<ul className="absolute border border-solid border-[#68a6ce] bg-[#fff] w-[184px] max-h-[215px] overflow-y-auto">
											<li
												key="No Records"
												className="border border-solid border-[#d9d9d9] cursor-pointer py-0 px-[10px] text-xs leading-7"
												onClick={ () => setNoSearchData(false) }
											>Nothing found</li>
										</ul>
									</div>
								</>
							)}
						</div>
					)}
				</div>
			</div>

			<Table
				isStriped
				removeWrapper
				aria-label="MLS Manager"
				shadow="none"
				radius={"none"}
				classNames={{
					wrapper: "p-0",
					th: "bg-[#e8e8e8] text-[#58585a] text-[11px] uppercase font-bold rounded-none data-[hover=true]:text-[#8d8d8d] p-0 first:rounded-none last:rounded-none",
					thead: "rounded-none h-[40px]",
					td: "text-[11px] p-0",
					tr:  `
						data-[first=true]:bg-[#f6f8fb]
						data-[odd=true]:bg-[#ffffff]
						data-[middle=true]:bg-[#f6f8fb]
						data-[last=true]:bg-[#f6f8fb]
						h-[40px]
					`,
					sortIcon: "opacity-100"
				}}
			>
				<TableHeader columns={columns}>
					{column => <TableColumn
						key={column.name}
						align={column.name === "DataStatus" ? "center" : "start"} 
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
					emptyContent={<div className="text-[11px] text-[#58585a]">{isMlsCoOrdinator && !idWebsite ? "Search for a client above to load MLS records." : "No records found."}</div>}
				>
					{item => (
						<TableRow key={item.Key}
							draggable={ isMlsCoOrdinator ? "false" : "true" }
							onDragStart={(e: any) => handleDragStart(e, item.Key)}
							onDragEnter={(e: any) => handleDragEnter(e, item.Key)}
							onDragOver={handleDragOver}
							onDrop={handleDrop}
							style={{
								boxShadow: draggedItemRef.current === item.Key && isDragging ? "0px 3px 10px rgba(119, 119, 119)" : ""
							}}
						>
							{columnKey => (<TableCell>{renderCell(item, columnKey)}</TableCell>)}
						</TableRow>
					)}
				</TableBody>
			</Table>

			<AddMLSModal
				ref={addMlsModalRef}
				idWebsite={idWebsite}
				reloadMLSData={(idWebsite: any, idMls: any, mlsName: any, action: any) => handleRefreshMlsTableData(idWebsite, idMls, mlsName, action, null)} // pass 2 parameters - idwebsite, idmls. and pass idmls to parent to hit child mlsoffice component
			/>

			<MlsApprovalModal
				ref={mlsApprovalModalRef}
				idWebsite={idWebsite}
				getMlsRecord={getMlsRecord}
				getMlsStatusList={getMlsStatusList}
				reloadMLSData={(idWebsite: any, idMls: any, mlsName: any) => handleRefreshMlsTableData(idWebsite, idMls, mlsName, null, null)}
			/>
		</section>
	);
}
