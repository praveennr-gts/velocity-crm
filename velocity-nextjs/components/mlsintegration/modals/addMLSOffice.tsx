"use client";

import React, {
	useEffect, useRef, useState, FormEvent, forwardRef, useImperativeHandle
} from "react";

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

import {
	ModalContent, ModalBody
} from "@nextui-org/react";

import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
	faArrowRight, faBuilding, faClose, faLink, faSearch, faSpinner, faWarning
} from "@fortawesome/free-solid-svg-icons";

import { useAppStore } from "@/store/hooks";
import { pushNotification } from "@/store/slices/NotificationsModule";

import {
	MlsOffice, Office
} from "@/interfaces/components/MlsIntegration/IGetOfficesByMlsAndWebsite";

import PromptModal, { PromptModalRefHandle } from "../modals/prompt";
import { getLastUpdatedInfo } from "@/src/utils/client-side";
import {
	AppModal, ModalHeaderBar, ModalSaveFooter
} from "@/components/ui/modal";

export type AddMlsOfficeModalRefHandle = {
	open: (_selectedMlsId: any ) => void;
	close: () => void;
};

type ModalProps = {
	idWebsite: any,
	isOfficeAdded: (_status: boolean) => void;
};

const AddMLSOfficeModal = forwardRef<AddMlsOfficeModalRefHandle, ModalProps>(({
	idWebsite, isOfficeAdded
}, ref) => {

	const store = useAppStore();
	const lastUpdatedInfo = getLastUpdatedInfo();

	const [isFindTableLoading, setIsFindTableLoading] = useState(false);
	const [isSelectTableLoading, setIsSelectTableLoading] = useState(true);
	const [isAddMlsOfficeModalOpen, setAddMlsOfficeModalOpen] = useState(false);
	const [getSelectedMlsId, setSelectedMlsId] = useState<any>(0);
	const [findOfficeData, setFindOfficeData] = useState<MlsOffice[]>([]);
	const [searchOfficeText, setSearchOfficeText] = useState<string>("");

	// Selected Office Ids
	const [selectedOfficesList, setSelectedOfficesList] = useState<Office|any>();
	const [initialOfficesCount, setInitialOfficesCount] = useState(0);
	const [selectedRow, setSelectedRow] = useState<Office|any>(null);

	const promptMessage = "The office you have chosen has already been selected. Please choose a different office.";
	const promptRef = useRef<PromptModalRefHandle>(null);

	// Delete Office Ids
	const [deleteRow, setDeleteRow] = useState(null);

	// Force Modal text
	const [forceMsg, setForceMsg] = useState(false);

	// Add Loader
	const [loaderIcon, setLoaderIcon] = useState(false);

	const officesList: { mlsOfficeId: any; officeId: any; }[] = [];
	const [paramsToAPI, setParamsToAPI] = useState<typeof officesList>([]);

	useImperativeHandle(ref, () => {
		return {
			open: (getSelectedMlsId: any ) => {
				setForceMsg(false);
				setFindOfficeData([]);
				setSelectedMlsId(getSelectedMlsId);
				getMlsByOfficeData(getSelectedMlsId, "OfficeName", searchOfficeText);
				getOfficesByMlsAndWebsite(getSelectedMlsId);
				setSearchOfficeText("");
			},
			close: () => {
				setSearchOfficeText("");
				setAddMlsOfficeModalOpen(false);
			}
		};
	});

	const getMlsByOfficeData = async (getSelectedMlsId: any, column: any, searchValue: any) => {
		if (getSelectedMlsId) {
			const requestPayload = {
				IdMls: parseInt(getSelectedMlsId),
				SearchTerm: column,
				SearchValue: searchValue
			};

			setIsFindTableLoading(true);

			const response = await fetch(
				"/api/mlsintegration/getOfficesByMLS",
				{
					method: "POST",
					headers: {
						"Content-Type": "application/json"
					},
					body: JSON.stringify(requestPayload)
				}
			);

			if (response.ok) {
				setIsFindTableLoading(false);

				const responseBE = await response.json(),
					getMlsOfficesData = responseBE?.data,
					findOfficesList = getMlsOfficesData?.mlsOffices || [];

				setFindOfficeData(findOfficesList);
			}
			else {
				setIsFindTableLoading(false);
				console.error("Failed to get offices by mls");
			}
		}
	};

	const getOfficesByMlsAndWebsite = async (getSelectedMlsId: any) => {
		const requestPayload = {
			idWebsite: parseInt(idWebsite),
			idMls: parseInt(getSelectedMlsId),
			sortBy: "officeId",
			sortOrder: "desc"
		};

		setIsSelectTableLoading(true);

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
			setIsSelectTableLoading(false);

			const responseBE = await response.json(),
				getMlsOfficesData = responseBE?.data,
				officesList = getMlsOfficesData?.mlsOffices || [],
				totalCount = getMlsOfficesData?.totalCount;

			const office = officesList.map((item: any) => item.office);

			setInitialOfficesCount(totalCount);
			setSelectedOfficesList(office);

			if (getMlsOfficesData?.totalCount > 0) {
				const selectedOffices = officesList.map((item: any) => {
					return {
						mlsOfficeId: item.office.mlsOfficeId,
						officeId: item.office.Id
					};
				});

				setParamsToAPI(selectedOffices);
			}

			setTimeout(() => {
				setAddMlsOfficeModalOpen(true);
			}, 500);
		}
		else {
			setIsSelectTableLoading(false);
			console.error("Failed to get officesbymlsandwebsite");
		}
	};

	useEffect(() => {
		toggleForceMsg();
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [findOfficeData, selectedOfficesList]);

	const toggleForceMsg = () => {
		if (findOfficeData?.length === 0 && selectedOfficesList?.length === 0 ) {
			setForceMsg(false);
		}
		else if (findOfficeData?.length > 0 && selectedOfficesList?.length === 0) {
			setForceMsg(true);
		}
		else {
			setForceMsg(false);
		}
	};

	const handleSearchOffice = (value: string) => {
		setSearchOfficeText(value);
	};

	useEffect(() => {
		const debounceTimer = setTimeout(() => {
			setFindOfficeData([]);
			getMlsByOfficeData(getSelectedMlsId, "OfficeName", searchOfficeText);
		}, 1000);

		return () => {
			clearTimeout(debounceTimer);
		};
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [searchOfficeText]);

	useEffect(() => {
		getSelectedOffices(selectedRow);
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [selectedRow]);

	useEffect(() => {
		getDeleteRow(deleteRow);
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [deleteRow]);

	const getSelectedOffices = (data: any) => {
		if (selectedRow) {
			// check choosen office already exists in the list
			const isSelectedOfficeExists = selectedOfficesList?.some((item: { Id: any; }) => item.Id === selectedRow.Id);

			if (isSelectedOfficeExists) {
				promptRef.current?.open();
			}
			else {
				const newTable1Data = findOfficeData.filter(row => row.office.Id !== selectedRow.Id);

				setFindOfficeData(newTable1Data);
				setSelectedOfficesList((prevRows: any) => [...prevRows, selectedRow]);
				setSelectedRow(null);

				const selectedOffice = {
					mlsOfficeId: data.mlsOfficeId,
					officeId: data.Id
				};

				paramsToAPI.push(selectedOffice);

				if (paramsToAPI.length === 0) {
					setForceMsg(true);
				}
				else {
					setForceMsg(false);
				}
			}
		}
	};

	const getDeleteRow = (data: any) => {
		paramsToAPI.filter((value, index, arr) => {
			if (value.mlsOfficeId === data.mlsOfficeId) {
				arr.splice(index, 1);
				return true;
			}
			return false;
		});

		const newTable1Data = selectedOfficesList?.filter((row: { Id: any; }) => row.Id !== data.Id);

		setSelectedOfficesList(newTable1Data);
		setParamsToAPI(paramsToAPI);

		if (paramsToAPI.length === 0) {
			setForceMsg(true);
		}
		else {
			setForceMsg(false);
		}
	};

	const columns = [{
		label: "Office ID",
		key: "OfficeId",
		name: "officeId",
		orderable: true
	}, {
		label: "Office Name",
		key: "OfficeName",
		name: "officeName",
		orderable: true
	}, {
		label: "Office Address",
		key: "OfficeAddress",
		name: "officeAddress",
		orderable: true
	}, {
		label: "",
		key: "ChooseOffice",
		name: "chooseOffice",
		orderable: false
	}];

	const rows = findOfficeData?.map((data: any, _index: any) => {
		return {
			"Id": data.office.Id,
			"mlsOfficeId": data.office?.mlsOfficeId,
			"rawOfficeId": data.office?.rawOfficeId,
			"name": data.office.name,
			"address": data.office?.address,
			"city": data.office?.city,
			"state": data.office?.state,
			"zip": data.office?.zip
		};
	});

	const selectedColumns = [{
		label: "Office ID",
		key: "OfficeId",
		name: "officeId",
		orderable: true
	}, {
		label: "Office Name",
		key: "OfficeName",
		name: "officeName",
		orderable: true
	}, {
		label: "Office Address",
		key: "OfficeAddress",
		name: "officeAddress",
		orderable: true
	}, {
		label: "",
		key: "DeleteOffice",
		name: "deleteOffice",
		orderable: false
	}];

	const selectedRows = selectedOfficesList && selectedOfficesList?.map((data: any, _index: any) => {
		return {
			"Id": data?.Id,
			"mlsOfficeId": data?.mlsOfficeId,
			"rawOfficeId": data?.rawOfficeId,
			"name": data?.name,
			"address": data?.address,
			"city": data?.city,
			"state": data?.state,
			"zip": data?.zip
		};
	});

	const renderCell = React.useCallback((data: any, columnKey: any) => {

		const cellValue = data[columnKey];

		const address = data.address ? data.address + ", " : "",
			city = data.city ? data.city : "",
			state = data.state ? ", " + data.state : "",
			fullAddress = address + city + state;

		switch (columnKey) {
			case "officeId":
				return (
					<div className="text-13 text-crm-sub pl-[10px]">{data.rawOfficeId}</div>
				);
			case "officeName":
				return (
					<div className="text-13 font-semibold text-crm-name px-5">{data.name}</div>
				);
			case "officeAddress":
				return (
					<div className="text-13 text-crm-text pr-2">{fullAddress}</div>
				);
			case "chooseOffice":
				return (
					<>
						<div className="flex">
							<div className="mr-2">
								<Button color="default" radius="none"
									onPress={() => {
										setSelectedRow(data);
									}}
									className="bg-transparent min-w-[10px] h-[10px] w-[10px]"
								>
									<FontAwesomeIcon icon={faArrowRight} color="#818cf8" size="sm" />
								</Button>
							</div>
						</div>
					</>
				);
			case "deleteOffice":
				return (
					<>
						<div className="flex">
							<div className="mr-2">
								<Button color="default" radius="none"
									onPress={() => {
										setDeleteRow(data);
									}}
									className="bg-crm-border p-[5px] rounded-sm min-w-92 h-[20px] w-[20px] hover:bg-crm-primary"
								>
									<FontAwesomeIcon icon={faClose} color="#fff" size="sm" />
								</Button>
							</div>
						</div>
					</>
				);
			default:
				return cellValue;
		}
	}, []);

	const confirmToSaveOffice = async (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault();

		if (selectedOfficesList?.length > 0) {
			setLoaderIcon(true);

			const mlsOfficeIds = selectedOfficesList?.map((item: any) => item.mlsOfficeId);
			const requestPayload = {
				idWebsite: parseInt(idWebsite),
				idMls: parseInt(getSelectedMlsId),
				dataToSend: {
					officeIds: mlsOfficeIds,
					meta: lastUpdatedInfo
				}
			};

			const paramsToDB = {
				IdMls: Number(getSelectedMlsId),
				IdMlsOffice: mlsOfficeIds
			};
		
			try {
				const response = await fetch(
					"/api/mlsintegration/linkOffices",
					{
						method: "POST",
						headers: {
							"Content-Type": "application/json"
						},
						body: JSON.stringify(requestPayload)
					});

				if (response.ok) {
					setTimeout(function () {
						setLoaderIcon(false);
						setAddMlsOfficeModalOpen(false);
						setParamsToAPI([]);
						setFindOfficeData([]);

						store.dispatch(pushNotification({
							title: "Success",
							message: "Link MLS & Office ID Successfully",
							type: "success"
						}));

						isOfficeAdded(true);
						addOfficeToDB(paramsToDB);
					}, 5000);
				}
				else {
					setLoaderIcon(false);
					setParamsToAPI([]);
					setFindOfficeData([]);
					setSelectedOfficesList([]);
					setAddMlsOfficeModalOpen(false);
					store.dispatch(pushNotification({
						title: "MLS Integration",
						message: "Failed to link offices. Please try again or contact support.",
						type: "danger"
					}));
				}
			}
			catch (error) {
				setLoaderIcon(false);
				setParamsToAPI([]);
				setFindOfficeData([]);
				setSelectedOfficesList([]);
				setAddMlsOfficeModalOpen(false);
				console.error("Error linking offices", error);
				store.dispatch(pushNotification({
					title: "MLS Integration",
					message: "Failed to link offices. Please try again.",
					type: "danger"
				}));
			}
		}
	};

	const addOfficeToDB = async function (result: any) {
		const idMls = result.IdMls || 0,
			idOffice = result.IdMlsOffice;

		const officeIds = idOffice.map((item: any) => {
			const officeValue = {
				Value: item
			};
			return officeValue;
		});

		const requestPayload = {
			action: "AddOffice",
			dataToSend: {
				IdMLS: idMls,
				IdOffices: JSON.stringify(officeIds)
			}
		};

		try {
			const response = await fetch(
				"/api/mlsintegration/saveOfficeToDB",
				{
					method: "POST",
					headers: {
						"Content-Type": "application/json"
					},
					body: JSON.stringify(requestPayload)
				}
			);

			if (!response.ok) {
				console.error("Failed adding office to DB");
			}
		}
		catch (error) {
			console.error("Error adding office to DB", error);
		}
	};

	const handleForceModalNotToClose = () => {
		if ((findOfficeData?.length === 0 && initialOfficesCount === 0) || 
			(findOfficeData?.length > 0 && initialOfficesCount > 0)) {
			setForceMsg(false);
			setParamsToAPI([]);
			setFindOfficeData([]);
			setSearchOfficeText("");
			setAddMlsOfficeModalOpen(false);
		}
		else if (findOfficeData?.length > 0 && initialOfficesCount === 0) {
			setAddMlsOfficeModalOpen(true);
		}
	};

	return (
		<>
			<AppModal
				isDismissable={false}
				isKeyboardDismissDisabled={true}
				isOpen={isAddMlsOfficeModalOpen}
				onOpenChange={setAddMlsOfficeModalOpen}
				baseClassName="w-[1200px] max-w-[1200px]"
			>
				<ModalContent>
					{() => (
						<>
							<form
								id="addMlsOfficeForm"
								onSubmit={confirmToSaveOffice}
								className="flex flex-col min-h-0 flex-1 overflow-hidden"
							>
								<ModalHeaderBar
									icon={<FontAwesomeIcon icon={faLink} />}
									title="Link MLS & Office ID"
									subtitle={forceMsg ? "Add Your Office(s) to Activate Your Exclusive Listings" : undefined}
									onClose={handleForceModalNotToClose}
								/>

								<ModalBody className="bg-[var(--modal-body)] px-[5px] py-[10px] min-h-0 flex-1 overflow-y-auto">
									<div className="flex space-x-0 px-[15px] pb-[20px]">
										<div className="w-1/2 pt-[10px] pr-[10px]">
											<div className="border border-[var(--border)] rounded-[var(--radius-card)] overflow-hidden">
												<div className="bg-[var(--modal-card-header)] p-[7px] h-[32px] border-b border-[var(--border)]">
													<div className="text-crm-sub text-11 font-semibold uppercase tracking-wider">
														<FontAwesomeIcon icon={faBuilding} style={{
															color: "#94a3b8", fontSize: "14px"
														}} /> Find your Offices
													</div>
												</div>
												<div className="relative p-[10px] border-b border-solid border-[var(--border)]">
													<Input
														placeholder="Enter Office Name or ID"
														classNames={{
															base: "border-crm-border",
															input: [
																"bg-white",
																"rounded-md",
																"text-crm-text",
																"group-data-[has-value=true]:text-crm-text",
																"font-normal",
																"text-13",
																"placeholder:text-crm-sub",
																"placeholder:font-normal",
																"placeholder:text-13",
																"data-[focus=true]:bg-white"
															],
															innerWrapper: "bg-white rounded-none",
															inputWrapper: [
																"h-[34px]",
																"min-h-[34px]",
																"border-crm-border",
																"bg-white",
																"hover:bg-white",
																"data-[focus=true]:bg-white",
																"group-data-[focus=true]:bg-white",
																"data-[hover=true]:bg-white",
																"rounded-md",
																"border border-solid",
																"px-2"
															]
														}}
														startContent={<FontAwesomeIcon icon={faSearch} style={{
															color: "#94a3b8", fontSize: "12px"
														}} />}
														onValueChange={handleSearchOffice}
														aria-label="Search"
													/>
												</div>

												<Table
													isStriped
													removeWrapper
													aria-label="MLS Office Table"
													shadow="none"
													radius={"none"}
													className="overflow-y-auto max-h-[350px]"
													classNames={{
														wrapper: "p-0",
														thead: "hidden",
														td: "text-13 py-2.5 align-top",
														tr:  `
													data-[first=true]:bg-crm-row
													data-[odd=true]:bg-white
													data-[middle=true]:bg-crm-row
													data-[last=true]:bg-crm-row
													h-[48px]
												`
													}}
												>
													<TableHeader columns={columns}>
														{column => <TableColumn
															key={column.name}
															align={column.name === "DataStatus" ? "center" : "start"} 
															className={column.name === "officeId" ? "p-3 w-[80px]" : column.name === "officeName" ? "w-[150px]" : (column.name === "chooseOffice" || column.name === "deleteOffice") ? "w-[44px]" : ""}
															allowsSorting={column.orderable}
														>
															{column.label}
														</TableColumn>}
													</TableHeader>
													<TableBody
														isLoading={isFindTableLoading}
														loadingContent={<>
															<FontAwesomeIcon icon={faSpinner} color="#94a3b8" className="animate-spin text-[25px] mr-[4px]" />
															<span className="text-12 text-crm-sub">Loading...</span>
														</>}
														items={rows}
														emptyContent={<div className="text-11 text-crm-sub">No matching records found</div>}
													>
														{item => (
															<TableRow key={item.Id}>
																{columnKey => (<TableCell>{renderCell(item, columnKey)}</TableCell>)}
															</TableRow>
														)}
													</TableBody>
												</Table>
											</div>
									
										</div>
										<div className="w-1/2 pt-[10px] pl-[10px]">
											<div className="border border-[var(--border)] rounded-[var(--radius-card)] overflow-hidden">
												<div className="bg-[var(--modal-card-header)] p-[7px] h-[32px] border-b border-[var(--border)]">
													<div className="text-crm-sub text-11 font-semibold uppercase tracking-wider">
														<FontAwesomeIcon icon={faBuilding} style={{
															color: "#94a3b8", fontSize: "14px"
														}} /> Selected Offices
													</div>
												</div>
												<div className="relative p-[10px] border-b border-solid border-[var(--border)]">
													<div className="text-crm-text text-11 h-[34px] flex items-center">
														Save to Add Your {selectedOfficesList?.length} Selected Offices 
													</div>
												</div>

												<Table
													isStriped
													removeWrapper
													aria-label="MLS Office Table"
													shadow="none"
													radius={"none"}
													className="overflow-y-auto max-h-[350px]"
													classNames={{
														wrapper: "p-0",
														thead: "hidden",
														td: "text-13 py-2.5 align-top",
														tr:  `
														data-[first=true]:bg-crm-row
														data-[odd=true]:bg-white
														data-[middle=true]:bg-crm-row
														data-[last=true]:bg-crm-row
														h-[48px]
													`
													}}
												>
													<TableHeader columns={selectedColumns}>
														{column => <TableColumn
															key={column.name}
															align={column.name === "DataStatus" ? "center" : "start"} 
															className={column.name === "officeId" ? "p-3 w-[80px]" : column.name === "officeName" ? "w-[150px]" : (column.name === "chooseOffice" || column.name === "deleteOffice") ? "w-[44px]" : ""}
															allowsSorting={column.orderable}
														>
															{column.label}
														</TableColumn>}
													</TableHeader>
													<TableBody
														isLoading={isSelectTableLoading}
														loadingContent={<>
															<FontAwesomeIcon icon={faSpinner} color="#94a3b8" className="animate-spin text-[25px] mr-[4px]" />
															<span className="text-12 text-crm-sub">Loading...</span>
														</>}
														items={selectedRows}
													>
														{(item: any) => (
															<TableRow key={item.Id}>
																{columnKey => (<TableCell>{renderCell(item, columnKey)}</TableCell>)}
															</TableRow>
														)}
													</TableBody>
												</Table>
											</div>
										</div>
									</div>
								</ModalBody>

								<ModalSaveFooter
									formId="addMlsOfficeForm"
									isDisabled={!selectedOfficesList?.length || loaderIcon} accent
									label="Save"
								/>
							</form>
						</>
					)}
				</ModalContent>
			</AppModal>

			<PromptModal
				ref={promptRef}
				promptIcon={faWarning}
				promptTitle="Warning"
				promptMessage={promptMessage}
			/>
		</>
	);
});

AddMLSOfficeModal.displayName = "AddMLSOfficeModal";

export default AddMLSOfficeModal;
