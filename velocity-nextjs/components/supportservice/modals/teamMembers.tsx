"use client";

import React, {
	useEffect, useRef, useState
} from "react";
import {
	Input, DatePicker
} from "@nextui-org/react";

import {
	Modal, ModalContent, ModalHeader, ModalBody, ModalFooter, Button
} from "@nextui-org/react";
import {
	parseDate, getLocalTimeZone, today
} from "@internationalized/date";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
	faCaretDown, faComments, faSearch, faTimes, faUserGroup
} from "@fortawesome/free-solid-svg-icons";

import {
	useAppSelector
} from "@/store/hooks";

import { RoundRobinUser } from "@/interfaces/components/SupportService/IGetRoundRobinUsers";
import { ISupportMemberList } from "@/interfaces/components/SupportService/IGetSupportMembers";

export default function TeamMembersModal({
	GetRoundRobinUsersData
}: {
	GetRoundRobinUsersData: RoundRobinUser
}) {

	const [isModalOpen, setIsModalOpen] = useState(false);
	const [isAvailableStatus, setAvailableStatus] = useState(false);
	const [memberId, setMemberId] = useState("");

	const [RoundRobinUsers, setRoundRobinUsers] = useState(GetRoundRobinUsersData);
	const [isSavedMembers, setIsSavedMembers] = useState(false);

	const getSupportMembersData = useAppSelector(state => state.getSupportMembersData) as ISupportMemberList;
	const SupportMembersList = getSupportMembersData?.Members;

	const [supportMembers, setSupportMembers] = useState(SupportMembersList);
	const [showSuggestions, setShowSuggestions] = useState(false);

	const [isDragging, setIsDragging] = useState(false);
	const draggedItemRef = useRef(null);
	const hoveredItemRef = useRef(null);

	let now = today(getLocalTimeZone());
	const dateFormatter = new Intl.DateTimeFormat("en-US", {
		month: "2-digit",
		day: "2-digit",
		year: "numeric"
	});

	interface IMemberData {
		IdAppUser: number,
		IsAvailable: boolean,
		AwayFrom: string | number,
		AwayFromFormatted: string,
		CalendarFrom: string,
		AwayTo: string | number,
		AwayToFormatted: string,
		CalendarTo: string,
		Status: string
	}

	const [allValues, setAllValues] = useState < IMemberData > ({
		IdAppUser: 0,
		IsAvailable: false,
		AwayFrom: "",
		AwayFromFormatted: "",
		CalendarFrom: "",
		AwayTo: "",
		AwayToFormatted: "",
		CalendarTo: "",
		Status: "Available"
	});

	const availableRef = useRef < HTMLInputElement > (null);
	const awayFromFormattedRef = useRef(null);
	const awayToFormattedRef = useRef(null);

	const handleTeamMember = async () => {
		setShowSuggestions(false);

		const response = await fetch(
			"/api/supportservices/getRoundRobinUsers",
			{
				method: "POST",
				body: JSON.stringify({})
			}
		);

		const data = await response.text();
		const parseData = JSON.parse(data);

		setRoundRobinUsers(parseData.RoundRobinUsers);
		setIsModalOpen(true);
	};

	const getCurrentAvailability = (member: any) => {
		let Status = "Available";

		if (!member.IsAvailable) {
			const microtimeFrom: number = new Date(member.AwayFromFormatted).getTime();
			const timeTo: Date = new Date(member.AwayToFormatted);
			const microtimeTo: number = timeTo.getTime();
			const microtimeNow: number = new Date().getTime();
			if (microtimeFrom < microtimeNow && microtimeNow < microtimeTo) {
				Status = timeTo.toLocaleDateString("en-US");
			}
		}

		return Status;
	};

	const toggleAvailability = (e: any) => {
		const memberId = e.currentTarget.dataset.id;

		let memberData: RoundRobinUser | undefined = RoundRobinUsers.find((member: { IdAppUser: number; }) => undefined !== member.IdAppUser && null !== member.IdAppUser && member.IdAppUser.toString() === memberId.toString());

		const idAppUser: number | undefined = memberData?.IdAppUser;
		const isAvailable: boolean | any = memberData?.IsAvailable;
		const awayFromFormatted: string | any = memberData?.AwayFromFormatted;
		const awayFrom: string | any = memberData?.AwayFrom;
		const awayToFormatted: string | any = memberData?.AwayToFormatted;
		const awayTo: string | any = memberData?.AwayTo;
		const calendarFrom: string | any = awayFromFormatted ? new Date(awayFromFormatted).toLocaleDateString("fr-CA") : "";
		const calendarTo: string | any = awayToFormatted ? new Date(awayToFormatted).toLocaleDateString("fr-CA") : "";

		setAllValues((prevValues) => {
			return {
				...prevValues,
				IdAppUser: idAppUser || 0,
				IsAvailable: isAvailable,
				AwayFromFormatted: awayFromFormatted,
				AwayFrom: awayFrom,
				CalendarFrom: calendarFrom,
				AwayToFormatted: awayToFormatted,
				AwayTo: awayTo,
				CalendarTo: calendarTo
			};
		});

		setMemberId(memberId);
		setAvailableStatus(!isAvailableStatus);
	};

	const inputsChangeHandler = (event: any) => {
		let {
			name, value
		} = event.target;
		if (event.target.name === "IsAvailable") {
			setAllValues((prevValues) => {
				return {
					...prevValues,
					IsAvailable: !allValues.IsAvailable,
					AwayFrom: "",
					AwayFromFormatted: "",
					AwayTo: "",
					AwayToFormatted: ""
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

	const startDateHandler = (value: any) => {
		const selectedStartDate = value.month + "/" + value.day + "/" + value.year;
		const awayFromFormatted = dateFormatter.format(new Date(selectedStartDate));
		const awayFrom: number = new Date(awayFromFormatted).getTime();
		const calendarFrom: string = new Date(awayFromFormatted).toLocaleDateString("fr-CA");

		setAllValues((prevValues) => {
			return {
				...prevValues,
				AwayFrom: awayFrom,
				AwayFromFormatted: awayFromFormatted,
				CalendarFrom: calendarFrom
			};
		});
	};

	const endDateHandler = (value: any) => {
		const selectedEndDate = value.month + "/" + value.day + "/" + value.year;
		const awayToFormatted = dateFormatter.format(new Date(selectedEndDate));
		const awayTo: number = new Date(awayToFormatted).getTime();
		const calendarTo: string = new Date(awayToFormatted).toLocaleDateString("fr-CA");

		setAllValues((prevValues) => {
			return {
				...prevValues,
				AwayTo: awayTo,
				AwayToFormatted: awayToFormatted,
				CalendarTo: calendarTo
			};
		});
	};

	const saveAvailabilityHandler = (e: any) => {
		const memberId: string = e.currentTarget.dataset.id;
		const status: boolean = allValues.IsAvailable;
		let tempAllValues: any;

		if (status) {
			tempAllValues = {
				IsAvailable: true,
				AwayFrom: "",
				AwayFromFormatted: "",
				AwayTo: "",
				AwayToFormatted: "",
				IdAppUser: memberId
			};
		}
		else {
			let d1: number = new Date(allValues.AwayFromFormatted).getTime();
			let d2: number = new Date(allValues.AwayToFormatted).getTime();

			tempAllValues = {
				IsAvailable: false,
				AwayFrom: d1,
				AwayFromFormatted: allValues.AwayFromFormatted,
				CalendarFrom: allValues.CalendarFrom,
				AwayTo: d2,
				AwayToFormatted: allValues.AwayToFormatted,
				CalendarTo: allValues.CalendarTo,
				IdAppUser: memberId
			};
		}

		setAvailableStatus(false);

		getCurrentAvailability(tempAllValues);

		setRoundRobinUsers(prevData =>
			prevData.map((item: any) =>
				item.IdAppUser.toString() === memberId
					? {
						...item,
						IsAvailable: tempAllValues.IsAvailable,
						AwayFrom: tempAllValues.AwayFrom,
						AwayFromFormatted: tempAllValues.AwayFromFormatted,
						AwayTo: tempAllValues.AwayTo,
						AwayToFormatted: tempAllValues.AwayToFormatted
					}
					: item
			)
		);
	};

	const submitRoundRobinUsers = async (e: any) => {
		e.preventDefault();

		setRoundRobinUsers(prevData =>
			prevData.map((item: any) => {
				if ((item.AwayFrom === undefined || item.AwayTo === undefined) && (Object.prototype.hasOwnProperty.call(item, "category"))) {
					return {
						...item,
						Status: getCurrentAvailability(item)
					};
				}
				else {
					return {
						...item,
						AwayFrom: item.AwayFromFormatted,
						AwayTo: item.AwayToFormatted,
						Status: getCurrentAvailability(item)
					};
				}
			}
			));

		setIsSavedMembers(true);

		setIsModalOpen(false);

	};

	const saveRoundRobinUsers = async () => {
		const stringifyData = { "RoundRobinUsers": JSON.stringify(RoundRobinUsers) };

		try {
			const response = await fetch(
				"/api/supportservices/saveRoundRobinUsers",
				{
					method: "POST",
					headers: {
						"Content-Type": "application/json"
					},
					body: JSON.stringify(stringifyData)
				});

			if (response.ok) {
				setIsModalOpen(false);
			}
			else {
				console.error("Failed to save round robin users");
			}
		}
		catch (error) {
			console.error("Error saving round robin users:", error);
		}

	};

	const suggestMembers = (event: any) => {
		const { value } = event.target;
		let tempMembers = SupportMembersList;

		setAvailableStatus(false);
		setShowSuggestions(true);

		if (value === "") {
			setShowSuggestions(false);
		}

		if (RoundRobinUsers.length > 0) {
			RoundRobinUsers.forEach((obj: any) => {
				tempMembers = tempMembers.filter((item: { IdAppUser: number; }) => item.IdAppUser.toString() !== obj.IdAppUser.toString());
			});
		}

		tempMembers = tempMembers.filter((item: { Username: string; }) => item.Username.toLowerCase().indexOf(value.toLowerCase()) !== -1);

		setSupportMembers(tempMembers);
	};

	const addSupportMember = (e: any) => {
		const memberId = e.currentTarget.dataset.id;
		const username = e.currentTarget.dataset.name;

		const memberData = {
			category: "Support Members",
			label: username,
			value: parseInt(memberId),
			id: parseInt(memberId),
			alwaysvisible: true,
			IdAppUser: parseInt(memberId),
			Username: username,
			Status: "Available",
			IsAvailable: true
		};

		RoundRobinUsers.push(memberData);

		setRoundRobinUsers(RoundRobinUsers);

		setShowSuggestions(false);
	};

	const handleInputBlur = () => {
		setTimeout(() => {
			setShowSuggestions(false);
		}, 100);
	};

	const deleteSupportMember = (e: any) => {
		const IdAppUser = e.currentTarget.dataset.id;
		const tempMembers = RoundRobinUsers.filter((item: { IdAppUser: any; }) => item.IdAppUser.toString() !== IdAppUser);
		setRoundRobinUsers(tempMembers);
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

	const handleDrop = () => {
		const newItems = RoundRobinUsers;
		const draggedIndex = draggedItemRef.current;
		const hoveredIndex = hoveredItemRef.current;

		// Remove the dragged item from its original position
		const [draggedItem] = newItems.splice(draggedIndex, 1);
		// Insert the dragged item at the new position
		newItems.splice(hoveredIndex, 0, draggedItem);

		setRoundRobinUsers(newItems);

		setIsDragging(false);

		// Reset refs
		draggedItemRef.current = null;
		hoveredItemRef.current = null;
	};

	const handleCloseModal = () => {
		setRoundRobinUsers(RoundRobinUsers);
		setAvailableStatus(false);
	};

	useEffect(() => {
		if (isSavedMembers) {
			saveRoundRobinUsers();
			setIsSavedMembers(false);
		}
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [isSavedMembers]);

	return (
		<>
			<Button color="default" radius="none"
				onPress={handleTeamMember}
				className="bg-[#92a2c1] p-[15px] min-w-92 h-[25px] w-[25px] rounded hover:bg-[#000528] data-[hover=true]:bg-[#000528] data-[hover=true]:opacity-100"
			>
				<FontAwesomeIcon icon={faUserGroup} color="#fff" style={{ fontSize: "14px" }} />
			</Button>

			<Modal
				isDismissable={false}
				isKeyboardDismissDisabled={true}
				isOpen={isModalOpen}
				onOpenChange={setIsModalOpen}
				onClose={handleCloseModal}
				className="absolute top-0 rounded w-[325px] overflow-y-visible"
				classNames={{
					closeButton: "text-[#000000] font-bold text-[20px] opacity-30 hover:bg-transparent hover:text-[#000000] hover:opacity-75"
				}}
			>
				<ModalContent>
					{() => (
						<>
							<form
								onSubmit={submitRoundRobinUsers}
							>
								<ModalHeader className="flex flex-col justify-center gap-1 bg-[#e7e7e8] text-sm font-bold h-[45px] text-[#5f5f5f]  px-[10px] py-[13px]">
									<>
										<span className=""><FontAwesomeIcon icon={faComments} className="mr-[5px]" /> TEAM MEMBERS</span>
									</>
								</ModalHeader>

								<ModalBody className="bg-[#f9f9f9] p-5">
									<div className="w-full mb-[15px]">
										<ul className="border border-solid border-[#e8e8e8] bg-[#f9f9f9] mb-[10px]">
											<li className="p-[10px] h-[55px]">
												<div className="relative ">
													<Input
														placeholder="Add Member"
														classNames={{
															label: "text-black/50 dark:text-white/90",
															input: [
																"bg-[#fff]",
																"rounded-none",
																"text-[#666666]",
																"placeholder:text-[#666666]",
																"placeholder:text-[12px]",
																"data-[focus=true]:bg-[#fff]"
															],
															innerWrapper: "bg-[#fff] rounded-none",
															inputWrapper: [
																"border-[#d7d7d7]",
																"text-[#666666]",
																"bg-[#fff]",
																"hover:bg-[#fff]",
																"data-[focus=true]:bg-[#fff]",
																"group-data-[focus=true]:bg-[#fff]",
																"data-[hover=true]:bg-[#fff]",
																"rounded-none",
																"border border-solid",
																"px-2",
																"w-full",
																"h-[35px]",
																"min-h-[35px]"
															]
														}}
														startContent={<FontAwesomeIcon icon={faSearch} color="#707070" size="xs" />}
														onChange={suggestMembers}
														onBlur={handleInputBlur}
													/>
												</div>
												<div className="relative z-10 block" >
													<ul
														style={{ display: showSuggestions ? "block" : "none" }}
														className="w-full absolute border border-solid border-[#e8e8e8] bg-[#ffffff] max-h-[350px] overflow-y-auto">
														<li className="bg-[#e8e8e8] text-[#54565a] text-[11px] font-semibold uppercase px-3 leading-9">{supportMembers.length > 0 ? "Support Members" : "Nothing Found"}</li>
														{supportMembers.map((member: { IdAppUser: number, Username: string; }) => (
															<li key={member.IdAppUser}
																className="text-[#6e7073] text-xs leading-8 min-h-[32px] px-[10px] border-b border-[e8e8e8] cursor-pointer hover:bg-[#eef2f8]">
																<span onClick={addSupportMember} data-id={member.IdAppUser} data-name={member.Username}>
																	{member.Username}
																</span>
															</li>
														))}
													</ul>
												</div>
											</li>
											{RoundRobinUsers && RoundRobinUsers.length > 0 ?
												<>
													{RoundRobinUsers.map((member: { IdAppUser: number, Username: string, IsAvailable: boolean; }, index: any) => (
														<li key={member.IdAppUser}
															className="text-[#58585a] border-t border-solid border-[#e8e8e8] p-[10px] relative"
															draggable="true"
															onDragStart={e => handleDragStart(e, index)}
															onDragEnter={e => handleDragEnter(e, index)}
															onDragOver={handleDragOver}
															onDrop={handleDrop}
															style={{
																boxShadow: draggedItemRef.current === index && isDragging ? "0px 3px 10px rgba(119, 119, 119)" : ""
															}}
														>
															<div className="flex text-xs">
																<span className="flex-grow mr-[10px] cursor-move">{member.Username}</span>
																<span className="cursor-pointer" data-id={member.IdAppUser}
																	onClick={toggleAvailability}
																>
																	<span className="pr-[5px]">{getCurrentAvailability(member)} </span>
																	<FontAwesomeIcon icon={faCaretDown} color="#58585a" size="sm" />
																</span>
																<span className="ml-[10px] w-[15px] h-[15px] text-center bg-[#cccccc] cursor-pointer rounded-sm" data-id={member.IdAppUser} onClick={deleteSupportMember}>
																	<FontAwesomeIcon icon={faTimes} color="#ffffff" size="sm" />
																</span>
															</div>
															{memberId === member.IdAppUser.toString() &&
																isAvailableStatus && (
																<div
																	// style={{display: memberId === member.IdAppUser.toString() ? "block" : "none"}}
																	data-id={member.IdAppUser}
																	className="absolute top-[30px] left-[5px] bg-[#fff] p-[10px] rounded-sm z-20 w-full shadow-[2px_2px_5px_rgba(153,153,153,1)]"
																>
																	<label className="text-[#5f5f5f] text-[11px] mb-[10px]">
																		<input
																			ref={availableRef}
																			type="checkbox"
																			name="IsAvailable"
																			checked={allValues.IsAvailable}
																			onChange={inputsChangeHandler}
																			className="mr-[5px] align-middle inline-block"
																		/>
																		<span data-id={member.IdAppUser}>Available</span>
																	</label>
																	{!allValues.IsAvailable && (
																		<div
																			className="flex justify-between mb-[10px] gap-2">
																			<DatePicker
																				ref={awayFromFormattedRef}
																				name="awayFromFormatted"
																				size="sm"
																				radius="none"
																				aria-label="Start Date"
																				value={allValues.CalendarFrom ? parseDate(allValues.CalendarFrom) as any : null}
																				onChange={startDateHandler}
																				dateInputClassNames={{
																					base: "bg-[#ffffff] border border-solid border-[#d7d7d7] rounded-sm h-[35px] p-0", // w-[100px]",
																					inputWrapper: [
																						// "p-0",
																						// "bg-[#ffffff]",
																						// "w-[105px]",
																						// "ml-[6px]"
																						"hover:bg-[#ffffff]"
																					],
																					innerWrapper: "text-[10px] text-[#666] gap-x-0"
																				}}
																				className="max-w-[130px]"
																				calendarProps={{
																					nextButtonProps: {
																						variant: "bordered"
																					},
																					prevButtonProps: {
																						variant: "bordered"
																					}
																				}}
																				CalendarBottomContent={
																					<div
																						className="font-semibold text-[#5f5f5f] text-center h-[28px] cursor-pointer mb-[5px]"
																						onClick={() => startDateHandler(now)}>Today
																					</div>
																				}
																			/>
																			<DatePicker
																				ref={awayToFormattedRef}
																				name="awayToFormatted"
																				value={allValues.CalendarTo ? parseDate(allValues.CalendarTo) as any : null}
																				onChange={endDateHandler}
																				className="max-w-[130px]"
																				aria-label="End Date"
																				dateInputClassNames={{
																					base: "bg-[#ffffff] border border-solid border-[#d7d7d7] rounded-sm h-[35px] p-0", // w-[90px]",
																					inputWrapper: [
																						"px-1.5",
																						"pr-2",
																						"hover:bg-[#ffffff]",
																						"ml-0",
																						"min-h-8"
																					],
																					innerWrapper: "text-[10px] text-[#666] gap-x-0"
																				}}
																				calendarProps={{
																					nextButtonProps: {
																						variant: "bordered"
																					},
																					prevButtonProps: {
																						variant: "bordered"
																					}
																				}}
																				CalendarBottomContent={
																					<div
																						className="font-semibold text-[#5f5f5f] text-center h-[28px] cursor-pointer mb-[5px]"
																						onClick={() => endDateHandler(now)}>Today
																					</div>
																				}
																			/>

																		</div>
																	)}
																	<div className="text-center">
																		<Button
																			data-id={member.IdAppUser}
																			onClick={saveAvailabilityHandler}
																			className="rounded bg-[#000c5b] text-[#ffffff] text-center min-w-[42px] h-[24px] text-[10px] data-[hover=true]:bg-[#000528]"
																		>
																				Save
																		</Button>
																	</div>
																</div>
															)}

														</li>
													))}
												</>
												:
												<>
													<li className="text-xs text-[#58585a] border-t border-solid border-[#e8e8e8] p-[10px] relative">
														No records found.
													</li>
												</>
											}
										</ul>
									</div>
								</ModalBody>

								<ModalFooter className="bg-[#ccc] h-11 justify-center py-2.5">
									<Button color="primary"
										type="submit"
										className="min-w-92 h-6 text-xs rounded-sm bg-[#000c5b]">
										Save
									</Button>
								</ModalFooter>
							</form>
						</>
					)}
				</ModalContent>
			</Modal>
		</>
	);
}
