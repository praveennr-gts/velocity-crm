"use client";

import React, { 
	useState, FormEvent
} from "react";
import { useAppStore } from "@/store/hooks";
import {
	Modal, ModalContent, ModalHeader, ModalBody, ModalFooter, Button
} from "@nextui-org/react";

import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
	faTrash, faUser
} from "@fortawesome/free-solid-svg-icons";

import { pushNotification } from "@/store/slices/NotificationsModule";
import Loader from "@/components/custom/loader/render";
import { getLastUpdatedInfo } from "@/src/utils/client-side";

export default function DeleteAgentModal ({
	idWebsite,
	idAgent,
	isDeleteAgentConfirmed
}: {
	idWebsite: number,
	idAgent: number
	isDeleteAgentConfirmed: any
}) {

	const store = useAppStore();
	const lastUpdatedInfo = getLastUpdatedInfo();

	const [isDeleteAgentModalOpen, setDeleteAgentModalOpen] = useState(false);
	const [loaderIcon, setLoaderIcon] = useState(false);

	const handleDelete = async () => {
		setDeleteAgentModalOpen(true);
	};

	const confirmToDeleteAgent = async (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault();

		setLoaderIcon(true);

		const requestPayload = {
			idWebsite: idWebsite,
			idAgent: idAgent,
			dataToSend: {
				meta: lastUpdatedInfo
			}
		};

		try {
			const response = await fetch(
				"/api/agentmanager/deleteAgent",
				{
					method: "DELETE",
					headers: {
						"Content-Type": "application/json"
					},
					body: JSON.stringify(requestPayload)
				});

			if (response.ok) {
				const responseBE = await response.json(),
					result = responseBE.data;

				getRealTimeDataSyncStatus(result);
			}
			else {
				setLoaderIcon(false);
				console.error("Failed to delete Agent");
			}
		}
		catch (error) {
			setLoaderIcon(false);
			console.error("Error deleting Agent:", error);
		}
	};

	const getRealTimeDataSyncStatus = async function (result: any) {
		const realTimeSyncInterval = setInterval(async function () {
			const requestPayload = {
				idWebsite: result.IdWebsite,
				messageId: result.MessageId
			};

			try {
				const response = await fetch(
					"/api/helpers/getRealTimeDataSyncStatus",
					{
						method: "POST",
						headers: {
							"Content-Type": "application/json"
						},
						body: JSON.stringify(requestPayload)
					}
				);
	
				if (response.ok) {
					const responseBE = await response.json(),
						syncResult = responseBE.data;

					if (syncResult?.Status === "Completed") {
						clearInterval(realTimeSyncInterval);
						setLoaderIcon(false);

						isDeleteAgentConfirmed();

						store.dispatch(pushNotification({
							title: "Success",
							message: "Agent Deleted Successfully",
							type: "success"
						}));
					}
				}
				else {
					setLoaderIcon(false);
					clearInterval(realTimeSyncInterval);
					store.dispatch(pushNotification({
						title: "Error",
						message: "Please retry.",
						type: "danger"
					}));
				}
			}
			catch (error) {
				console.error("Error syncing realtime:", error);
			}
		}, 2000);
	};

	return (
		<>
			<Button
				radius="none"
				title="Delete Agent"
				aria-label="Delete Agent"
				className={"bg-[#a2a2a2] hover:bg-[#000c57] p-[5px] rounded-sm min-w-92 h-[25px] w-[25px]"}
				onPress={handleDelete}
			>
				<FontAwesomeIcon icon={faTrash} color="#fff" size="xs" />
			</Button>

			<Modal
				isDismissable={false}
				isKeyboardDismissDisabled={true}
				isOpen={isDeleteAgentModalOpen}
				onOpenChange={setDeleteAgentModalOpen}
				className="absolute top-0 rounded w-[340px] max-w-[340px]"
				classNames={{
					closeButton:"text-[#000000] font-bold text-[20px] opacity-30 hover:bg-transparent hover:text-[#000000] hover:opacity-75"
				}}
			>
				<ModalContent>
					{() => (
						<>
							<form
								onSubmit={confirmToDeleteAgent}
							>
								<ModalHeader className="flex flex-col justify-center gap-1 bg-[#e7e7e8] text-sm font-bold h-[45px] px-[10px] py-[13px]">
									<>
										<div className="text-[#5f5f5f] uppercase">
											<FontAwesomeIcon icon={faUser} /> Delete Agent
										</div>
									</>
								</ModalHeader>
						
								<ModalBody className="bg-[#f9f9f9] p-0">
									<div className="flex min-h-[119px] content-center justify-center flex-wrap text-center text-xs text-[#707070]">
										Are you sure want to delete Agent?
									</div>                            
								</ModalBody>

								<ModalFooter className="flex justify-center bg-[#ccc] h-[44px] py-2.5">
									<Button 
										type="submit"
										disabled={loaderIcon}
										className="rounded-sm bg-[#000c5b] hover:bg-[#000c5b] data-[hover=true]:bg-[#000c5b] data-[hover=true]:opacity-100 text-[#ffffff] text-center min-w-[92px] h-[24px] text-[10px] font-semibold uppercase tracking-widest"
									>
										{ loaderIcon ? <Loader /> : "" } Delete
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
