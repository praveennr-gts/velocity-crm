"use Client";

import React, { useState } from "react";

import {
	Modal, ModalContent, ModalHeader, ModalBody, ModalFooter, Button
} from "@nextui-org/react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCheckCircle } from "@fortawesome/free-solid-svg-icons";
import { useAppSelector } from "@/store/hooks";
import {
	IMyTicketsData, TicketInfo 
} from "@/interfaces/components/SupportService/IGetTickets";

export default function ServiceChargeModal (
	{
		idTicket,
		isServiceChargeConfirmed
	}: {
        idTicket: number,
        isServiceChargeConfirmed: any
    },
) {

	const myTicketsList = useAppSelector(state => state.getTickets) as IMyTicketsData;
	const [isServiceChargeModalOpen, setServiceChargeModalOpen] = useState(false);

	const [modalInfo, setModalInfo] = useState({
		modalTitle: "",
		isCustomService: false
	});

	const handleApproval = async () => {
		const myTicket: TicketInfo | undefined = myTicketsList.Tickets.find((item: {IdTicket: number;}) => undefined !== item.IdTicket && null !== item.IdTicket && item.IdTicket.toString() === idTicket.toString());

		const title = myTicket?.IdType.toString() === "1" ? "Custom Production Confirmation" : "Service Request Confirmation";
		const isCustomProdService = myTicket?.IdType.toString() === "1";
				
		setModalInfo((prevValues)  => {
			return {
				...prevValues,
				modalTitle: title,
				isCustomService: isCustomProdService
			};
		});

		setServiceChargeModalOpen(true);
	};

	const submitCostConfirmation = async function (e: any) {
		e.preventDefault();

		const IdTicket = idTicket;
		const IsConfirmed = e.currentTarget.dataset.type === "approve";

		try {
			const response = await fetch(
				"/api/supportservices/confirmServiceCost",
				{
					method: "POST",
					headers: {
						"Content-Type": "application/json"
					},
					body: JSON.stringify({
						IsConfirmed,
						IdTicket
					})
				});

			if (response.ok) {
				isServiceChargeConfirmed();
				setServiceChargeModalOpen(false);
			}
			else {
				console.error("Failed to approve cost");
			}
		}
		catch (error) {
			console.error("Error approving cost:", error);
		}
	};

	return (
		<>
			<div 
				className="text-[#92a2c1] font-bold cursor-pointer hover:text-[#5a6573]"
				onClick={handleApproval}
			>
				<FontAwesomeIcon icon={faCheckCircle} className="text-base" /> APPROVE
			</div>

			<Modal
				isDismissable={false}
				isKeyboardDismissDisabled={true}
				isOpen={isServiceChargeModalOpen}
				onOpenChange={setServiceChargeModalOpen}
				className="absolute top-0 rounded w-[580px] max-w-[580px]"
				classNames={{
					closeButton:"text-[#000000] font-bold text-[20px] opacity-30 hover:bg-transparent hover:text-[#000000] hover:opacity-75"
				}}
			>
				<ModalContent>
					{() => (
						<>
							<form>
								<ModalHeader className="flex flex-col justify-center gap-1 bg-[#e7e7e8] text-sm font-bold h-[45px] px-[10px] py-[13px]">
									<>
										<div className="text-[#5f5f5f] uppercase">
											<FontAwesomeIcon icon={faCheckCircle} /> {modalInfo.modalTitle}
										</div>
									</>
								</ModalHeader>
                        
								<ModalBody className="bg-[#f9f9f9] p-5 ">
									<div className="flex min-h-[150px] content-center justify-center flex-wrap text-center text-xs text-[#707070]">
										{ modalInfo.isCustomService ? 
											<div>
                                        Custom Production Services are billed at $100 per hour. Based on the scope of your request you will be informed as to the total cost of the project and upon acceptance billed for the service. Please Accept these terms and our Production Team will review your request, communicate any questions, then begin estimating the project.
											</div>
											:
											<div>
                                        Please Accept that you will be charged $50 for this Service Request. <br />If your request is not possible there is no charge.
											</div>
										}
									</div>                            
								</ModalBody>

								<ModalFooter className="flex bg-[#ccc] h-[44px] justify-center py-2.5">
									<Button 
										onClick={submitCostConfirmation}
										className="rounded-sm bg-[#5b5b5b] hover:bg-[#5b5b5b] data-[hover=true]:bg-[#5b5b5b] data-[hover=true]:opacity-100 text-[#ffffff] text-center min-w-[92px] h-[24px] text-[10px] font-semibold uppercase tracking-widest"
										data-type="decline"
									>
                                Decline
									</Button>
									<Button 
										onClick={submitCostConfirmation}
										className="rounded-sm bg-[#000c5b] hover:bg-[#000c5b] data-[hover=true]:bg-[#000c5b] data-[hover=true]:opacity-100 text-[#ffffff] text-center min-w-[92px] h-[24px] text-[10px] font-semibold uppercase tracking-widest"
										data-type="approve"
									>
                                Accept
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
