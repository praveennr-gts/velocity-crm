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
	Modal, ModalContent, ModalHeader, ModalBody, ModalFooter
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
import Loader from "@/components/custom/loader/render";
import { getLastUpdatedInfo } from "@/src/utils/client-side";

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
			"city": data.office?.address,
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
			"city": data?.address,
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
					<div className="text-[#707070] pl-[10px]">{data.rawOfficeId}</div>
				);
			case "officeName":
				return (
					<div className="text-[#707070] px-5">{data.name}</div>
				);
			case "officeAddress":
				return (
					<div className="text-[#707070] pr-2">{fullAddress}</div>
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
									<FontAwesomeIcon icon={faArrowRight} color="#91a1c1" size="sm" />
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
									className="bg-[#ccc] p-[5px] rounded-sm min-w-92 h-[20px] w-[20px] hover:bg-[#000c57]"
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
			<Modal
				isDismissable={false}
				isKeyboardDismissDisabled={true}
				isOpen={isAddMlsOfficeModalOpen}
				onOpenChange={setAddMlsOfficeModalOpen}
				className="rounded w-[1200px] max-w-[1200px]"
				classNames={{
					closeButton: "hidden"
				}}
			>
				<ModalContent>
					{() => (
						<>
							<form 
								onSubmit={confirmToSaveOffice}
							>
								<ModalHeader className="flex justify-between gap-1 bg-[#e7e7e8] text-sm font-bold h-[45px] px-[10px] py-[13px]">
									<>
										<div className="text-[#5f5f5f] uppercase">
											<FontAwesomeIcon icon={faLink} /> Link MLS & Office ID
										</div>
										{forceMsg && (
											<div className="absolute top-[12px] right-[35px] text-[11px] text-[#707070]">
												<span>Add Your Office(s) to Activate Your Exclusive Listings</span>
											</div>
										)}

										<div className="">
											<FontAwesomeIcon 
												icon={faClose}
												className="text-[#000000] text-[20px] opacity-30 hover:bg-transparent hover:text-[#000000] hover:opacity-75 cursor-pointer"
												onClick={handleForceModalNotToClose}
											/>
										</div>
									</>
								</ModalHeader>
						
								<ModalBody className="bg-[#f9f9f9] px-[5px] py-[10px]">
									<div className="flex space-x-0 px-[15px] pb-[20px]">
										<div className="w-1/2 pt-[10px] pr-[10px]">
											<div className="border border-[#e8e8e8]">
												<div className="bg-[#e8e8e8] p-[7px] h-[32px]">
													<div className="text-[#58585a] text-[11px] font-bold uppercase">
														<FontAwesomeIcon icon={faBuilding} style={{
															color: "#b2b2b2", fontSize: "14px"
														}} /> Find your Offices
													</div>
												</div>
												<div className="relative p-[10px] border-b border-solid border-[#e8e8e8]">
													<Input
														placeholder="Enter Office Name or ID"
														classNames={{
															base: "border-[#d7d7d7]",
															input: [
																"bg-[#fff]",
																"rounded-none",
																"text-[#b2b2b2]",
																"group-data-[has-value=true]:text-[#b2b2b2]",
																"font-normal",
																"text-[11px]",
																"placeholder:text-[#b2b2b2]",
																"placeholder:font-normal",
																"placeholder:text-xs",
																"data-[focus=true]:bg-[#fff]"
															],
															innerWrapper: "bg-[#fff] rounded-none",
															inputWrapper: [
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
														startContent={<FontAwesomeIcon icon={faSearch} style={{
															color: "#b2b2b2", fontSize: "12px"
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
														td: "text-[11px] p-0",
														tr:  `
													data-[first=true]:bg-[#f6f8fb]
													data-[odd=true]:bg-[#ffffff]
													data-[middle=true]:bg-[#f6f8fb]
													data-[last=true]:bg-[#f6f8fb]
													h-[40px]
												`
													}}
												>
													<TableHeader columns={columns}>
														{column => <TableColumn
															key={column.name}
															align={column.name === "DataStatus" ? "center" : "start"} 
															className={column.name === "officeId" ? "p-3 w-[200px] " : ""}
															allowsSorting={column.orderable}
														>
															{column.label}
														</TableColumn>}
													</TableHeader>
													<TableBody
														isLoading={isFindTableLoading}
														loadingContent={<>
															<FontAwesomeIcon icon={faSpinner} color="#707070" className="animate-spin text-[25px] mr-[4px]" />
															<span className="text-xs text-[#707070]">Loading...</span>
														</>}					
														items={rows}
														emptyContent={<div className="text-[11px] text-[#707070]">No matching records found</div>}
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
											<div className="border border-[#e8e8e8]">
												<div className="bg-[#e8e8e8] p-[7px] h-[32px]">
													<div className="text-[#58585a] text-[11px] font-bold uppercase">
														<FontAwesomeIcon icon={faBuilding} style={{
															color: "#b2b2b2", fontSize: "14px"
														}} /> Selected Offices
													</div>
												</div>
												<div className="relative p-[10px] border-b border-solid border-[#e8e8e8]">
													<div className="text-[#58585a] text-[11px] py-[6px]">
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
														td: "text-[11px] p-0",
														tr:  `
														data-[first=true]:bg-[#f6f8fb]
														data-[odd=true]:bg-[#ffffff]
														data-[middle=true]:bg-[#f6f8fb]
														data-[last=true]:bg-[#f6f8fb]
														h-[40px]
													`
													}}
												>
													<TableHeader columns={selectedColumns}>
														{column => <TableColumn
															key={column.name}
															align={column.name === "DataStatus" ? "center" : "start"} 
															className={column.name === "officeId" ? "p-3 w-[200px] " : ""}
															allowsSorting={column.orderable}
														>
															{column.label}
														</TableColumn>}
													</TableHeader>
													<TableBody
														isLoading={isSelectTableLoading}
														loadingContent={<>
															<FontAwesomeIcon icon={faSpinner} color="#707070" className="animate-spin text-[25px] mr-[4px]" />
															<span className="text-xs text-[#707070]">Loading...</span>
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

								<ModalFooter className="flex justify-center bg-[#ccc] h-[44px] py-2.5">
									<Button
										type="submit"
										disabled={selectedOfficesList?.length === 0 || loaderIcon}
										className="rounded-sm bg-[#000c5b] hover:bg-[#000c5b] data-[hover=true]:bg-[#000c5b] data-[hover=true]:opacity-100 text-[#ffffff] text-center min-w-[92px] h-[24px] text-[10px] font-semibold uppercase tracking-widest"
									>
										{ loaderIcon ? <Loader /> : "" } Save 
									</Button>
								</ModalFooter>
							</form>
						</>
					)}
				</ModalContent>
			</Modal>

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
