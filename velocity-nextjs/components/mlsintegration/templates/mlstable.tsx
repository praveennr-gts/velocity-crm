"use client";

import React, {
	useEffect, useRef, useState
} from "react";

import { useAppStore } from "@/store/hooks";

import { IGetMlsStatusList } from "@/interfaces/components/MlsIntegration/IGetMlsStatusList";
import { MlsResult } from "@/interfaces/components/MlsIntegration/IGetWebsiteAssociations";
import { pushNotification } from "@/store/slices/NotificationsModule";

import AddMLSModal, { AddMlsModalRefHandle } from "../modals/addMLS";
import DeleteMLSModal from "../modals/deleteMLS";
import MlsApprovalModal, { MlsApprovalModalRefHandle } from "../modals/mlsApproval";

import {
	getLastUpdatedInfo
} from "@/src/utils/client-side";

import {
	TXT, TXTSUB, TXTNAME, COL_PAD 
} from "@/lib/crm/constants";
import { Ic } from "@/components/crm/Ic";

const BC = "#d5d9e2";
const TH: React.CSSProperties = {
	textAlign: "left",
	padding: `12px ${COL_PAD}px`,
	fontSize: 11,
	fontWeight: 600,
	color: TXTSUB,
	textTransform: "uppercase",
	letterSpacing: .5,
	background: "#eef1f6",
	position: "sticky",
	top: 0,
	zIndex: 10,
	boxShadow: `inset 0 1px 0 ${BC}, inset 0 -1px 0 ${BC}`
};
const TD: React.CSSProperties = {
	padding: `12.5px ${COL_PAD}px`,
	fontSize: 13,
	color: TXT,
	boxShadow: "inset 0 -1px 0 #e5e7eb"
};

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
	const [dragOverKey, setDragOverKey] = useState<any>(null);
	const [isSavingOrder, setIsSavingOrder] = useState(false);
	const draggedItemRef = useRef(null);
	const hoveredItemRef = useRef(null);

	useEffect(() => {
		if (sessionStorage.getItem("idWebsite") !== null) {
			const idWebsite = sessionStorage.getItem("idWebsite") || getIdWebsite;
			setClientName(idWebsite);
			fetchData(idWebsite, "mlsstaff");
		}
		else if (isMlsCoOrdinator) {
			if (idWebsite) {
				fetchData(idWebsite, "mlsstaff");
			}
			else {
				setIsLoading(false);
			}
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

	const fetchData = async (idWebsite: any, level?: any, action?: any, silent?: boolean) => {
		// silent = reconcile in the background (e.g. after a drag-reorder save) without
		// flashing the loading state or wiping the current rows on a transient failure.
		if (!silent) {
			setIsLoading(true);
			setMlsData([]);
		}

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
			else if (!silent) {
				setMlsData([]);
				getSelectedMls(idWebsite, -1, "");
			}
		}
		else if (!silent) {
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
			StatusColorCode: "#818cf8"
		},
		{
			IdStatus: 2,
			StatusColorCode: "#818cf8"
		},
		{
			IdStatus: 3,
			StatusColorCode: "#f59e0b"
		},
		{
			IdStatus: 4,
			StatusColorCode: "#22c55e"
		},
		{
			IdStatus: 5,
			StatusColorCode: "#ef4444"
		},
		{
			IdStatus: 6,
			StatusColorCode: "#f59e0b"
		},
		{
			IdStatus: 7,
			StatusColorCode: "#ef4444"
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
		setDragOverKey(index);
	};

	const handleDragOver = (e: any) => {
		e.preventDefault();
	};

	const handleDrop = async () => {
		const draggedIndex: any = draggedItemRef.current;
		const hoveredIndex: any = hoveredItemRef.current;

		if (draggedIndex === null || hoveredIndex === null || draggedIndex === hoveredIndex) {
			return;
		}

		// Work on a copy so React re-renders, then update the UI optimistically.
		const newItems = [...mlsData];
		const [draggedItem] = newItems.splice(draggedIndex, 1);
		newItems.splice(hoveredIndex, 0, draggedItem);
		setMlsData(newItems);
		// Block a second drag from starting mid-save — a late failure of an
		// earlier save must not roll back a later already-persisted reorder.
		setIsSavingOrder(true);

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
				store.dispatch(pushNotification({
					title: "Success",
					message: "Priority Order Updated Successfully",
					type: "success"
				}));
				// No dedicated ordering column exists server-side (confirmed with Jeya),
				// so reconcile the optimistic order with the authoritative server order.
				try {
					await fetchData(idWebsite, undefined, undefined, true);
				}
				catch { /* reconcile is best-effort; keep the optimistic order on failure */ }
			}
			else {
				// Save failed — roll the UI back to the pre-drag order.
				setMlsData(mlsData);
				store.dispatch(pushNotification({
					title: "Error",
					message: "Failed to update priority order. Please try again.",
					type: "danger"
				}));
			}
		}
		catch (error) {
			setMlsData(mlsData);
			console.error("Error updating priority order:", error);
		}

		setIsDragging(false);

		// Reset refs
		draggedItemRef.current = null;
		hoveredItemRef.current = null;
		setDragOverKey(null);
		setIsSavingOrder(false);
	};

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

	const emptyText = isMlsCoOrdinator && !idWebsite ? "Search for a client above to load MLS records." : "No records found.";
	const colCount = 5;

	return (
		<section style={{
			display: "flex", flexDirection: "column", height: "100%", minHeight: 0 
		}}>
			<div style={{
				display: "flex",
				justifyContent: "space-between",
				alignItems: "center",
				padding: "14px 16px",
				borderBottom: `1px solid ${BC}`,
				flexShrink: 0
			}}>
				<div style={{
					fontSize: 11,
					fontWeight: 600,
					color: TXTSUB,
					textTransform: "uppercase",
					letterSpacing: .5
				}}>Multiple Listing Service{mlsData.length > 0 && (<span style={{ fontSize: 10, fontWeight: 600, color: TXTSUB, background: "#eef1f6", borderRadius: 10, padding: "1px 7px", marginLeft: 8, textTransform: "none", letterSpacing: 0, display: "inline-block", verticalAlign: "middle" }}>{mlsData.length}</span>)}</div>
				<div style={{
					display: "flex", alignItems: "center" 
				}}>
					{ !isMlsCoOrdinator && (
						<button
							className="vbtn on vbtn-add"
							title="Add MLS"
							onClick={() => {
								addMlsModalRef.current?.open();
							}}
						>
							<Ic name="Plus" size={15} />
						</button>
					)}
					{ isMlsCoOrdinator && (
						<div style={{
							position: "relative", width: 200 
						}}>
							<div style={{
								display: "flex",
								alignItems: "center",
								gap: 8,
								height: 30,
								padding: "0 10px",
								border: `1px solid ${BC}`,
								borderRadius: 6,
								background: "#fff"
							}}>
								<Ic name="Search" size={13} style={{ color: TXTNAME }} />
								<input
									placeholder="Enter ID or Name"
									value={searchIdWebsite || clientName}
									onChange={e => handleSearchIdWebsite(e.target.value)}
									aria-label="Search"
									style={{
										flex: 1,
										minWidth: 0,
										border: "none",
										outline: "none",
										background: "transparent",
										fontSize: 12,
										color: TXT
									}}
								/>
								{clientName ? (
									<span
										onClick={() => handleClearData()}
										style={{
											display: "inline-flex", cursor: "pointer", color: "#1e293b" 
										}}
										title="Clear"
									>
										<Ic name="X" size={13} />
									</span>
								) : null}
							</div>
							{getWebsitesList.length > 0 &&
								<div style={{
									position: "relative", zIndex: 10 
								}}>
									<ul style={{
										position: "absolute",
										top: 2,
										left: 0,
										width: "100%",
										maxHeight: 215,
										overflowY: "auto",
										border: "1px solid #5a52e0",
										borderRadius: 6,
										background: "#fff",
										boxShadow: "0 6px 14px rgba(0,0,0,.12)"
									}}>
										{getWebsitesList.map((option: any) => (
											<li
												key={option.IdWebsite}
												onClick={() => handleClientName(option)}
												style={{
													padding: "6px 10px",
													fontSize: 12,
													color: TXT,
													cursor: "pointer",
													borderBottom: "1px solid #e5e7eb"
												}}
											>
												{option.ClientName}
											</li>
										))}
									</ul>
								</div>
							}
							{ hasSearchData && (
								<div style={{
									position: "relative", zIndex: 10 
								}}>
									<ul style={{
										position: "absolute",
										top: 2,
										left: 0,
										width: "100%",
										maxHeight: 215,
										overflowY: "auto",
										border: "1px solid #5a52e0",
										borderRadius: 6,
										background: "#fff",
										boxShadow: "0 6px 14px rgba(0,0,0,.12)"
									}}>
										<li
											key="No Records"
											onClick={ () => setNoSearchData(false) }
											style={{
												padding: "6px 10px",
												fontSize: 12,
												color: TXTSUB,
												cursor: "pointer"
											}}
										>Nothing found</li>
									</ul>
								</div>
							)}
						</div>
					)}
				</div>
			</div>

			<div className="tbl-scroll" style={{
				flex: 1, minHeight: 0 
			}}>
				<div style={{ padding: "16px 16px 0" }}>
					<table style={{
						width: "100%", borderCollapse: "separate", borderSpacing: 0, tableLayout: "fixed" 
					}}>
						<colgroup>
							<col style={{ width: 56 }} />
							<col style={{ width: "auto" }} />
							<col style={{ width: 150 }} />
							<col style={{ width: 120 }} />
							<col style={{ width: 96 }} />
						</colgroup>
						<thead><tr>
							<th style={{
								...TH,
								borderRadius: "8px 0 0 0",
								boxShadow: `inset 0 1px 0 ${BC}, inset 0 -1px 0 ${BC}, inset 1px 0 0 ${BC}`
							}} />
							<th style={TH}>MLS Name</th>
							<th style={TH}>MLS Approval</th>
							<th style={TH}>Data Status</th>
							<th style={{
								...TH,
								borderRadius: "0 8px 0 0",
								boxShadow: `inset 0 1px 0 ${BC}, inset 0 -1px 0 ${BC}, inset -1px 0 0 ${BC}`
							}} />
						</tr></thead>
						<tbody>
							{isLoading ? (
								<tr><td colSpan={colCount} style={{
									...TD,
									padding: 40,
									textAlign: "center",
									color: TXTSUB,
									boxShadow: `inset 1px 0 0 ${BC}, inset -1px 0 0 ${BC}, inset 0 -1px 0 ${BC}`,
									borderRadius: "0 0 8px 8px"
								}}>
									<span style={{
										display: "inline-flex", alignItems: "center", gap: 8 
									}}>
										<Ic name="Sync" size={18} className="v-spin" style={{ color: TXTSUB }} />
										<span style={{ fontSize: 13 }}>Loading...</span>
									</span>
								</td></tr>
							) : !rows || rows.length === 0 ? (
								<tr><td colSpan={colCount} style={{
									...TD,
									padding: 40,
									textAlign: "center",
									color: TXTSUB,
									fontSize: 13,
									boxShadow: `inset 1px 0 0 ${BC}, inset -1px 0 0 ${BC}, inset 0 -1px 0 ${BC}`,
									borderRadius: "0 0 8px 8px"
								}}>{emptyText}</td></tr>
							) : (
								rows.map((data: any, i: number) => {
									const isLast = i === rows.length - 1;
									const rowKey = data.Key + 1;

									const tdFirst  = { boxShadow: `inset 1px 0 0 ${BC}, inset 0 -1px 0 #e5e7eb` };
									const tdLast   = { boxShadow: `inset -1px 0 0 ${BC}, inset 0 -1px 0 #e5e7eb` };
									const tdFirstL = {
										boxShadow: `inset 1px 0 0 ${BC}, inset 0 -1px 0 ${BC}`,  borderRadius: "0 0 0 8px" 
									};
									const tdLastL  = {
										boxShadow: `inset -1px 0 0 ${BC}, inset 0 -1px 0 ${BC}`, borderRadius: "0 0 8px 0" 
									};

									// Actions column conditions — preserved verbatim from the
									// original switch so handlers/branches stay identical.
									const showActivate = data.MlsApproval === "Approved" && data.DataStatus === "Inactive";
									const showDenied = data.MlsApproval === "Denied" && data.DataStatus === "Inactive";
									const showDelete = data.DataStatus === "Test Data" || data.DataStatus === "Inactive";

									return (
										<tr
											key={data.Key}
											className={"trow" + (i % 2 ? " trow-even" : "")}
											draggable={ (isMlsCoOrdinator || isSavingOrder) ? "false" : "true" }
											onDragStart={(e: any) => handleDragStart(e, data.Key)}
											onDragEnter={(e: any) => handleDragEnter(e, data.Key)}
											onDragOver={handleDragOver}
											onDrop={handleDrop}
											onDragEnd={() => { setIsDragging(false); setDragOverKey(null); draggedItemRef.current = null; hoveredItemRef.current = null; }}
											style={{
												boxShadow: isDragging && draggedItemRef.current === data.Key ? "0px 3px 10px rgba(119, 119, 119)" : isDragging && dragOverKey === data.Key && draggedItemRef.current !== data.Key ? "inset 0 2px 0 #5a52e0" : ""
											}}
										>
											<td style={{
												...TD, textAlign: "center", ...(isLast ? tdFirstL : tdFirst) 
											}}>
												<div
													key={data.IdMls}
													data-id={data.IdMls}
													title="Drag to reorder" className="group"
													style={{
														display: "inline-flex",
														alignItems: "center",
														justifyContent: "center",
														width: 22,
														height: 22,
														borderRadius: 5,
														background: "#818cf8",
														color: "#fff",
														fontSize: 11,
														fontWeight: 600,
														cursor: isMlsCoOrdinator ? "default" : "grab"
													}}
												>
													{ isMlsCoOrdinator ? rowKey : (<><span className="group-hover:hidden">{rowKey}</span><svg className="hidden group-hover:block" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="5" y1="8" x2="19" y2="8" /><line x1="5" y1="12" x2="19" y2="12" /><line x1="5" y1="16" x2="19" y2="16" /></svg></>) }
												</div>
											</td>
											<td style={{
												...TD, ...(isLast ? { boxShadow: `inset 0 -1px 0 ${BC}` } : {}) 
											}}>
												<span
													data-id={data.IdMls}
													data-name={data.MlsName}
													onClick={data.DataStatus === "Active" ? () => handleSelectedMls(data.IdWebsite, data.IdMls, data.MlsName) : undefined}
													style={{
														fontSize: 13,
														fontWeight: 600,
														color: data.DataStatus === "Active" ? TXTNAME : TXTSUB,
														cursor: data.DataStatus === "Active" ? "pointer" : "default"
													}}
												>{data.MlsName}</span>
											</td>
											<td style={{
												...TD, ...(isLast ? { boxShadow: `inset 0 -1px 0 ${BC}` } : {}) 
											}}>
												<div style={{
													display: "flex", alignItems: "center", gap: 8 
												}}>
													<span style={{
														width: 9,
														height: 9,
														borderRadius: "50%",
														background: data.StatusColorCode,
														flexShrink: 0
													}} />
													{data?.AggrementDocumentUrl && data.AggrementDocumentUrl !== "undefined" ?
														<a
															href={data.AggrementDocumentUrl}
															target="_blank"
															rel="noreferrer"
															style={{
																display: "inline-flex", alignItems: "center", gap: 4, fontSize: 12, color: "#5a52e0" 
															}}
														>
															<span>{data.MlsApproval}</span>
															<Ic name="ExternalLink" size={11} />
														</a>
														:
														<span style={{
															fontSize: 12, color: TXT 
														}}>{data.MlsApproval}</span>
													}
												</div>
											</td>
											<td style={{
												...TD, ...(isLast ? { boxShadow: `inset 0 -1px 0 ${BC}` } : {}) 
											}}>
												<span style={{
													fontSize: 12, color: TXTSUB 
												}}>{data.DataStatus}</span>
											</td>
											<td style={{
												...TD, ...(isLast ? tdLastL : tdLast) 
											}}>
												<div style={{
													display: "flex", gap: 6, justifyContent: "flex-end" 
												}}>
													{ isMlsCoOrdinator && (
														<button
															className="aicon"
															title="Edit Approval"
															onClick={() => {
																setMlsRecord(data);
																mlsApprovalModalRef.current?.open();
															}}
														>
															<Ic name="Edit" size={14} />
														</button>
													)}
													{ !isMlsCoOrdinator && (
														<>
															{ showActivate ? (
																<button
																	className="aicon"
																	title="Activate"
																	onClick={() => {
																		activateMLS(data);
																	}}
																>
																	<Ic name="CheckCircle" size={14} />
																</button>
															) :
																showDenied ? null :
																	showDelete ? (
																		<span className="aicon aicon-danger" title="Delete" style={{ color: "#a0a8b8" }}>
																			<DeleteMLSModal
																				idWebsite={data.IdWebsite}
																				idMls={data.IdMls}
																				isDeleteMLSConfirmed={(id: any, action: any) => handleRefreshMlsTableData(id, data.IdMls, data.MlsName, action, null)}
																			/>
																		</span>
																	) : (
																		<button
																			className="aicon"
																			title="Inactivate"
																			onClick={() => {
																				activateMLS(data);
																			}}
																		>
																			<Ic name="X" size={14} />
																		</button>
																	)
															}
														</>
													)}
												</div>
											</td>
										</tr>
									);
								})
							)}
						</tbody>
					</table>
				</div>
			</div>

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
