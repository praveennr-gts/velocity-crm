"use client";

import React, {
	useEffect, useRef, useState, FormEvent, useImperativeHandle, forwardRef 
} from "react";
import {
	Input,
	Select,
	SelectItem
} from "@nextui-org/react";

import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { 
	faCaretDown, faComments
} from "@fortawesome/free-solid-svg-icons";
import {
	Modal, ModalContent, ModalHeader, ModalBody, ModalFooter, Button
} from "@nextui-org/react";
import {
	useAppSelector 
} from "@/store/hooks";
import { isUserAuthorized } from "@/misc/helpers/Helper.UserAccess";

import { Data as IContextData } from "@/interfaces/global/IUserContext";
import { Data as IUserData } from "@/interfaces/global/IUserDetail";
import {
	IMyTicketsData, TicketInfo 
} from "@/interfaces/components/SupportService/IGetTickets";
import { TicketConfiguration } from "@/interfaces/components/SupportService/IGetTicketsConfiguration";
import { ISupportMemberList } from "@/interfaces/components/SupportService/IGetSupportMembers";
import { ISSLStatusData } from "@/interfaces/components/SupportService/IGetSSLStatus";

import {
	baseInputClassNames, baseSelectClassNames
} from "@/components/primitives";

export type EditTicketModalRefHandle = {
	open: (_idTicket: number) => void;
	close: () => void;
};

type ModalProps = {
	isTicketUpdated: (_status: boolean) => void;
};

const inputClassNames = {
	...baseInputClassNames,
	label: "text-[#5f5f5f] group-data-[filled=true]:text-[#5f5f5f] text-[11px] font-normal",
	input: [
		"group-data-[has-value=true]:text-[#666]",
		...baseInputClassNames.input
	],
	inputWrapper: [
		"w-full",
		"h-9",
		"min-h-9",
		...baseInputClassNames.inputWrapper
	]
};

const selectClassNames = {
	...baseSelectClassNames,
	trigger: [
		"h-9",
		"min-h-9",
		...baseSelectClassNames.trigger
	]
};

const EditTicketModal = forwardRef<EditTicketModalRefHandle, ModalProps>(({ isTicketUpdated }, ref) => {

	const userContextState = useAppSelector(state => state.userContext) as IContextData;
	const userDetail = useAppSelector(state => state.userDetail) as IUserData;
	const idAppUser = userDetail?.user?.IdAppUser;

	const [isEditTicketModal, setIsEditTicketModal ] = useState(false);
	const [editTicketId, setEditTicketId] = useState(0);

	useImperativeHandle(ref, () => {
		return {
			open: (idTicket: number) => {
				setIsEditTicketModal(true);
				handleEditTicket(idTicket);
				setEditTicketId(idTicket);
			},
			close: () => setIsEditTicketModal(false)
		};
	});

	const myTicketsList = useAppSelector(state => state.getTickets) as IMyTicketsData;
	const ticketConfiguration = useAppSelector(state => state.ticketConfiguration) as TicketConfiguration;

	const getSupportMembersData = useAppSelector(state => state.getSupportMembersData) as ISupportMemberList;
	const SupportMembersList = getSupportMembersData?.Members;

	const getSSLStatusData = useAppSelector(state => state.getSSLStatusData) as ISSLStatusData;
	const SSLStatusList = getSSLStatusData?.sslTicketStatusTypes;

	const [allValues, setAllValues] = useState({
		productType: "",
		requestTitle: "",
		ticketType: "",
		cost: "",
		costType: "",
		sslTicketStatusTypes: "",
		gtsAssignee: "",
		isCompleted: false
	});

	const productTypeRef = useRef<HTMLSelectElement>(null);
	const requestTitleRef = useRef<HTMLInputElement>(null);
	const ticketTypeRef = useRef<HTMLSelectElement>(null);
	const sslTicketStatusRef = useRef<HTMLSelectElement>(null);
	const costRef = useRef<HTMLInputElement>(null);
	const costTypeRef = useRef<HTMLSelectElement>(null);
	const gtsAssigneeRef = useRef<HTMLSelectElement>(null);
	const completedRef = useRef<HTMLInputElement>(null);
	const editTicketFormRef = useRef<HTMLFormElement>(null);

	const canReassignTicket = ((permissionKey: string): boolean => permissionKey === "" ? true : isUserAuthorized(userContextState, permissionKey));
    
	const handleEditTicket = async (idTicket: number) => {
		let myTicket: TicketInfo | undefined = myTicketsList.Tickets.find((item: {IdTicket: number;}) => undefined !== item.IdTicket && null !== item.IdTicket && item.IdTicket.toString() === idTicket.toString());
		let completed = false;

		const productType: any = myTicket?.IdProductType.toString();
		const requestTitle: any = myTicket?.Title;
		const ticketType: any = myTicket?.IdType.toString();
		const cost: any = myTicket?.Amount.toString(); // "0";
		const costType: any = myTicket?.IdCostType.toString();
		const sslTicketStatusTypes: any = myTicket?.IdSSLTicketStatus.toString();
		const sslType = sslTicketStatusTypes === "0" ? "1" : sslTicketStatusTypes;
        
		const Assignee = SupportMembersList.filter((members: { IdAppUser: number; }) => myTicket?.GTSAssignee === members.IdAppUser)[0];
		const currentAssignee = Assignee ? Assignee.IdAppUser.toString() : "";

		const dateCompleted: any = myTicket?.DateCompleted;        
		if (typeof dateCompleted === "string" && dateCompleted !== null && dateCompleted.indexOf("Date") !== -1) {
			completed = dateCompleted.indexOf("Date") !== -1;
		}

		setAllValues((prevValues)  => {
			return {
				...prevValues,
				productType: productType,
				requestTitle: requestTitle,
				ticketType: ticketType,
				cost: cost,
				costType: costType,
				sslTicketStatusTypes: sslType,
				gtsAssignee: currentAssignee,
				isCompleted: completed
			};
		});

		setIsEditTicketModal(true);
	};

	const inputsChangeHandler = (event: any) => {
		let {
			name, value 
		} = event.target;
		if (event.target.name === "isCompleted") {
			setAllValues((prevValues) => {
				return {
					...prevValues, [name]: !allValues.isCompleted 
				};
			});
		}
		else {
			setAllValues((prevValues) => {
				return {
					...prevValues, [name]: value 
				};
			});
		}
	};

	const updateTicketHandler = async function (e: FormEvent<HTMLFormElement>) {
		e.preventDefault();

		const IdProduct = productTypeRef.current?.value.toString();
		const Title = requestTitleRef.current?.value;
		const IdType = ticketTypeRef.current?.value.toString();
		const Amount = costRef.current?.value.toString();
		const IdCostType = costTypeRef.current?.value.toString();
		const GTSAssignee = gtsAssigneeRef.current?.value.toString() || allValues.gtsAssignee;
		const IdSSLTicketStatusType = sslTicketStatusRef.current?.value.toString() || "1";
		const Completed = completedRef.current?.checked;
		const IdTicket = editTicketId?.toString();
		const IdAppUser = idAppUser;

		try {
			const response = await fetch(
				"/api/supportservices/updateTicket",
				{
					method: "POST",
					headers: {
						"Content-Type": "application/json"
					},
					body: JSON.stringify({
						IdProduct,
						Title,
						IdType,                        
						IdCostType,
						Amount,
						IdTicket,
						GTSAssignee,
						IdSSLTicketStatusType,
						Completed,
						IdAppUser
					})
				});

			if (response.ok) {
				isTicketUpdated(true);
				setIsEditTicketModal(false);
			}
			else {
				console.error("Failed to update ticket");
			}
		}
		catch (error) {
			console.error("Error updating ticket:", error);
		}
	};

	useEffect(() => {
		// console.log("ALL VALUES = ", allValues);
	}, [allValues]);

	return (
		<>
			<Modal
				isDismissable={false}
				isKeyboardDismissDisabled={true}
				isOpen={isEditTicketModal}
				onOpenChange={setIsEditTicketModal}
				className="absolute top-[30px] rounded w-[600px] max-w-[600px] my-0 sm:my-0"
				classNames={{
					closeButton:"text-[#000000] font-bold text-[20px] opacity-30 hover:bg-transparent hover:text-[#000000] hover:opacity-75"
				}}
			>
				<ModalContent>
					{() => (
						<>
							<form 
								onSubmit={updateTicketHandler}
								ref={editTicketFormRef}
							>
								<ModalHeader className="flex flex-col justify-center gap-1 bg-[#e7e7e8] text-sm font-bold h-[45px] text-[#5f5f5f]  px-[10px] py-[13px]">
									<>
										<span className=""><FontAwesomeIcon icon={faComments} className="mr-[5px]" />EDIT REQUEST #{editTicketId}</span>
									</>
								</ModalHeader>
                        
								<ModalBody className="bg-[#f9f9f9] p-5">

									<div className="w-full mb-2">
										<Select
											isRequired												
											ref={productTypeRef}
											variant="bordered"
											label="Product"
											labelPlacement="outside"
											placeholder=" "
											radius="none"
											name="productType"
											selectorIcon={<FontAwesomeIcon icon={faCaretDown} style={{
												width: "11px", height: "11px", top: "10px", right: "6px"
											}}/>}
											classNames={selectClassNames}
											defaultSelectedKeys={[allValues.productType]}
											onChange={inputsChangeHandler}
										>
											{ticketConfiguration?.ProductTypes.map((productType: any) => (
												<SelectItem 
													key={productType.Key}
													hideSelectedIcon={true}
													classNames={{
														base:"rounded-none pl-[6px] pr-0 gap-0 data-[hover=true]:bg-[#1b75d0] data-[selectable=true]:focus:bg-[#1b75d0] data-[hover=true]:text-[#fff] data-[selectable=true]:focus:text-[#fff]",
														title: "text-xs"
													}}
												>
													{productType.Value}
												</SelectItem>
											))}
										</Select>
									</div>

									<div className="w-full mb-2">
										<Input
											isRequired
											ref={requestTitleRef}
											key="title"
											label="Request Title"                                    
											type="text"
											placeholder="Brief Summary"
											name="requestTitle"
											value={allValues.requestTitle}
											labelPlacement="outside"
											classNames={{
												...inputClassNames,
												label: `${inputClassNames.label} before:content-['*'] before:text-[#666] after:content-['']`
											}}
											onChange={inputsChangeHandler}
										/>
									</div>
                            
									<div className="w-full mb-2">
										<Select
											isRequired												
											ref={ticketTypeRef}
											variant="bordered"
											label="Request Type"
											labelPlacement="outside"
											placeholder=" "
											radius="none"
											name="ticketType"
											selectorIcon={<FontAwesomeIcon icon={faCaretDown} style={{
												width: "11px", height: "11px", top: "10px", right: "6px"
											}}/>}
											classNames={selectClassNames}
											defaultSelectedKeys={[allValues.ticketType]}
											onChange={inputsChangeHandler}
										>
											{ticketConfiguration?.TicketTypes.map((ticketType: any) => (
												<SelectItem
													key={ticketType.Key}
													hideSelectedIcon={true}
													classNames={{
														base:"rounded-none pl-[6px] pr-0 gap-0 data-[hover=true]:bg-[#1b75d0] data-[selectable=true]:focus:bg-[#1b75d0] data-[hover=true]:text-[#fff] data-[selectable=true]:focus:text-[#fff]",
														title: "text-xs"
													}}
												>
													{ticketType.Value}
												</SelectItem>
											))}
										</Select>
									</div>

									{ allValues.ticketType === "6" && (
										<div>
											<Select
												ref={sslTicketStatusRef}
												variant="bordered"
												label="SSL Status"
												labelPlacement="outside"
												placeholder=" "
												radius="none"
												name="sslTicketStatusTypes"
												selectorIcon={<FontAwesomeIcon icon={faCaretDown} style={{
													width: "11px", height: "11px", top: "10px", right: "6px"
												}}/>}
												classNames={selectClassNames}
												defaultSelectedKeys={[allValues.sslTicketStatusTypes]}
												onChange={inputsChangeHandler}
											>
												{SSLStatusList.map((data: { IdSSLTicketStatusType: number, Name: string; }) => (
													<SelectItem 
														key={data.IdSSLTicketStatusType}
														hideSelectedIcon={true}
														classNames={{
															base:"rounded-none pl-[6px] pr-0 gap-0 data-[hover=true]:bg-[#1b75d0] data-[selectable=true]:focus:bg-[#1b75d0] data-[hover=true]:text-[#fff] data-[selectable=true]:focus:text-[#fff]",
															title: "text-xs"
														}}
													>
														{data.Name}
													</SelectItem>
												))} 
											</Select>
										</div>
									)}
                            
									<div className="w-full mb-2">
										<Input
											ref={costRef}
											key="cost"
											label="Cost"                                    
											type="text"
											name="cost"
											value={allValues.cost}
											labelPlacement="outside"
											classNames={inputClassNames}
											onChange={inputsChangeHandler}
										/>
									</div>

									<div className="w-full mb-2">
										<Select
											ref={costTypeRef}
											variant="bordered"
											label="Cost Type"
											labelPlacement="outside"
											placeholder=" "
											name="costType"
											radius="none"
											selectorIcon={<FontAwesomeIcon icon={faCaretDown} style={{
												width: "11px", height: "11px", top: "10px", right: "6px"
											}}/>}
											classNames={selectClassNames}
											defaultSelectedKeys={[allValues.costType]}
											onChange={inputsChangeHandler}
										>
											{ticketConfiguration?.CostTypes.map((costType: any) => (
												<SelectItem
													key={costType.Key}
													hideSelectedIcon={true}
													classNames={{
														base:"rounded-none pl-[6px] pr-0 gap-0 data-[hover=true]:bg-[#1b75d0] data-[selectable=true]:focus:bg-[#1b75d0] data-[hover=true]:text-[#fff] data-[selectable=true]:focus:text-[#fff]",
														title: "text-xs"
													}}
												>
													{costType.Value}
												</SelectItem>
											))}
										</Select>
									</div>
									{ canReassignTicket("support-service-reassign-request") && (
										<div className="w-full">
											{ SupportMembersList ?
												<Select
													isRequired
													ref={gtsAssigneeRef}
													variant="bordered"
													placeholder=" "
													radius="none"
													name="gtsAssignee"
													label="GTS Assignee"
													labelPlacement="outside"
													selectorIcon={<FontAwesomeIcon icon={faCaretDown} style={{
														width: "11px", height: "11px", top: "10px", right: "6px"
													}}/>}
													classNames={selectClassNames}
													defaultSelectedKeys={[allValues.gtsAssignee]}
													onChange={inputsChangeHandler}
												>
													{SupportMembersList.map((member: { IdAppUser: number, Username: string; }) => (
														<SelectItem
															key={member.IdAppUser}
															hideSelectedIcon={true}
															classNames={{
																base:"rounded-none pl-[6px] pr-0 gap-0 data-[hover=true]:bg-[#1b75d0] data-[selectable=true]:focus:bg-[#1b75d0] data-[hover=true]:text-[#fff] data-[selectable=true]:focus:text-[#fff]",
																title: "text-xs"
															}}
														>
															{member.Username}
														</SelectItem>
													))}
												</Select>
												: "" 
											}
										</div> 
									)}

									<div>
										<label className="text-[#5f5f5f] text-xs">
											<input
												ref={completedRef}
												type="checkbox"
												name="isCompleted"
												checked={allValues.isCompleted}
												onChange={inputsChangeHandler}
												className="mr-[5px] align-middle inline-block"
											/>
                                    Completed
										</label>
									</div>

								</ModalBody>

								<ModalFooter className="bg-[#ccc] h-11 justify-center py-2.5">
									<Button color="primary" 
										type="submit"
										className="rounded-sm bg-[#000c5b] hover:bg-[#000c5b] data-[hover=true]:bg-[#000c5b] data-[hover=true]:opacity-100 text-[#ffffff] text-center min-w-[92px] h-[24px] text-[10px] font-semibold uppercase tracking-widest"
									>
                                Submit
									</Button>
								</ModalFooter>
							</form>
						</>
					)}
				</ModalContent>
			</Modal>
		</>
	);
});

EditTicketModal.displayName = "EditTicketModal";

export default EditTicketModal;
