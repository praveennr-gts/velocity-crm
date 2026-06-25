"use Client";

import React, { useState } from "react";

import { ModalContent } from "@nextui-org/react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCheckCircle } from "@fortawesome/free-solid-svg-icons";
import { useAppSelector } from "@/store/hooks";
import {
	AppModal, ModalHeaderBar, ConfirmBody, ConfirmFooter
} from "@/components/ui/modal";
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

	const submitCostConfirmation = async function (IsConfirmed: boolean) {
		const IdTicket = idTicket;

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

			<AppModal
				isDismissable={false}
				isKeyboardDismissDisabled={true}
				isOpen={isServiceChargeModalOpen}
				onOpenChange={setServiceChargeModalOpen}
				baseClassName="w-[580px] max-w-[580px]"
			>
				<ModalContent>
					{onClose => (
						<>
							<ModalHeaderBar
								icon={<FontAwesomeIcon icon={faCheckCircle} />}
								title={modalInfo.modalTitle}
								onClose={onClose}
							/>

							<ConfirmBody tone="default">
								<div className="text-[12px] font-normal leading-relaxed text-[var(--text-message)]">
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
							</ConfirmBody>

							<ConfirmFooter
								noLabel="Decline"
								yesLabel="Accept"
								onNo={() => submitCostConfirmation(false)}
								onYes={() => submitCostConfirmation(true)}
							/>
						</>
					)}
				</ModalContent>
			</AppModal>
		</>
	);
}
