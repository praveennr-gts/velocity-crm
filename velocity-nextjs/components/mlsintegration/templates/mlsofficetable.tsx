"use client";

import React, {
	useEffect, useRef, useState
} from "react";

import {
	LastUpdatedInfo, MlsOffice
} from "@/interfaces/components/MlsIntegration/IGetOfficesByMlsAndWebsite";

import { formatDateTime } from "@/src/utils/client-side";

import { TXT, TXTSUB, TXTNAME, COL_PAD } from "@/lib/crm/constants";
import { Ic } from "@/components/crm/Ic";

import AddMlsOfficeModal, { AddMlsOfficeModalRefHandle } from "../modals/addMLSOffice";
import DeleteOfficeModal, { DeleteOfficeModalRefHandle } from "../modals/deleteOffice";

const BC = "#d5d9e2";
const TH: React.CSSProperties = {
	textAlign: "left", padding: `12px ${COL_PAD}px`,
	fontSize: 11, fontWeight: 600, color: TXTSUB,
	textTransform: "uppercase", letterSpacing: .5,
	background: "#eef1f6", position: "sticky", top: 0, zIndex: 10,
	boxShadow: `inset 0 -1px 0 ${BC}`
};
const TD: React.CSSProperties = {
	padding: `12.5px ${COL_PAD}px`,
	fontSize: 13, color: TXT,
	boxShadow: "inset 0 -1px 0 #e5e7eb"
};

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
					<span style={{ color: TXTNAME, fontWeight: 600 }}>{data.officeId}</span>
				);
			case "officeName":
				return (
					<span style={{ color: TXT }}>{data.officeName}</span>
				);
			case "officeAddress":
				return (
					<span style={{ color: TXT }}>{fullAddress}</span>
				);
			case "Actions":
				return (
					<>
						{ !isMlsCoOrdinator && (
							<div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
								<button
									className="aicon aicon-danger"
									title="Delete"
									onClick={() => {
										deleteOfficeRef.current?.open(data);
									}}
								>
									<Ic name="Trash" size={14} />
								</button>
							</div>
						)}
					</>
				);
			default:
				return cellValue;
		}
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	// Sort caret in the header — active column gets the primary tint and flips
	// orientation for asc/desc. Clicking a sortable header toggles direction
	// and re-fetches via handleSortChange (same descriptor shape as before).
	const renderSortCaret = (col: any) => {
		if (!col.orderable) {
			return null;
		}
		const active = sortDescriptor.column === col.name;
		const asc = active && sortDescriptor.direction === "ascending";
		return (
			<Ic
				name="ChevronDown"
				size={12}
				style={{
					marginLeft: 4,
					color: active ? "#5a52e0" : TXTSUB,
					opacity: active ? 1 : .45,
					transform: asc ? "rotate(180deg)" : "none",
					transition: "transform .15s"
				}}
			/>
		);
	};

	const onHeaderSort = (col: any) => {
		if (!col.orderable) {
			return;
		}
		const direction = sortDescriptor.column === col.name
			? (sortDescriptor.direction === "ascending" ? "descending" : "ascending")
			: "ascending";
		handleSortChange({
			column: col.name,
			direction
		});
	};

	return (
		<section style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0 }}>
			<div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", padding: "14px 16px", borderBottom: `1px solid ${BC}`, flexShrink: 0 }}>
				<div>
					<div style={{ fontSize: 11, fontWeight: 600, color: TXTSUB, textTransform: "uppercase", letterSpacing: .5 }}>{selectedMlsName || "Offices"}{mlsOfficeData.length > 0 && (<span style={{ fontSize: 10, fontWeight: 600, color: TXTSUB, background: "#eef1f6", borderRadius: 10, padding: "1px 7px", marginLeft: 8, textTransform: "none", letterSpacing: 0, display: "inline-block", verticalAlign: "middle" }}>{mlsOfficeData.length}</span>)}</div>
					{lastUpdatedBy !== null && (
						<div style={{ fontSize: 11, color: TXTSUB, textTransform: "capitalize", marginTop: 3 }}>Last Updated: {lastUpdatedBy?.name}
							{lastUpdatedBy?.date ? formatDateTime(lastUpdatedBy?.date) : ""}
						</div>
					)}
				</div>
				{ !isMlsCoOrdinator && (
					<button
						className="vbtn on vbtn-add"
						title="Add Office"
						onClick={() => {
							addMlsOfficeRef.current?.open(selectedMlsId);
						}}
					>
						<Ic name="Plus" size={15} />
					</button>
				)}
			</div>

			<div className="tbl-scroll" style={{ flex: 1, minHeight: 0 }}>
				<table style={{ width: "100%", borderCollapse: "separate", borderSpacing: 0, tableLayout: "fixed" }}>
					<colgroup>
						<col style={{ width: "20%" }} />
						<col style={{ width: "30%" }} />
						<col style={{ width: "38%" }} />
						<col style={{ width: "12%" }} />
					</colgroup>
					<thead><tr>
						{columns.map((col, ci) => {
							const first = ci === 0;
							const last = ci === columns.length - 1;
							return (
								<th
									key={col.name}
									style={{
										...TH,
										textAlign: last ? "right" : "left",
										cursor: col.orderable ? "pointer" : "default",
										...(first ? {} : {}),
										...(last ? {} : {})
									}}
									onClick={() => onHeaderSort(col)}
								>
									<span style={{ display: "inline-flex", alignItems: "center" }}>
										{col.label}
										{renderSortCaret(col)}
									</span>
								</th>
							);
						})}
					</tr></thead>
					<tbody>
						{isLoading ? (
							<tr className="trow">
								<td colSpan={columns.length} style={{ padding: 40, textAlign: "center", color: TXTSUB }}>
									<span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13 }}>
										<Ic name="Sync" size={18} className="v-spin" style={{ color: TXTSUB }} />
										Loading...
									</span>
								</td>
							</tr>
						) : (rows && rows.length > 0) ? (
							rows.map((item: any, i: number) => {
								const isLast = i === rows.length - 1;
								const tdFirstL = { boxShadow: "none" };
								const tdLastL = { boxShadow: "none" };
								const tdMidL = { boxShadow: "none" };
								return (
									<tr key={item.key} className={"trow" + (i % 2 ? " trow-even" : "")}>
										<td style={{ ...TD, ...(isLast ? tdFirstL : {}) }}>{renderCell(item, "officeId")}</td>
										<td style={{ ...TD, ...(isLast ? tdMidL : {}) }}>{renderCell(item, "officeName")}</td>
										<td style={{ ...TD, ...(isLast ? tdMidL : {}) }}>{renderCell(item, "officeAddress")}</td>
										<td style={{ ...TD, textAlign: "right", ...(isLast ? tdLastL : {}) }}>{renderCell(item, "Actions")}</td>
									</tr>
								);
							})
						) : (
							<tr className="trow">
								<td colSpan={columns.length} style={{ padding: 40, textAlign: "center", color: TXTSUB, fontSize: 13 }}>
									{selectedMlsId ? "No records found." : "Select an MLS to view its offices."}
								</td>
							</tr>
						)}
					</tbody>
				</table>
			</div>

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
