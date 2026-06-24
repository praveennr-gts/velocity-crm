"use client";

import React, {
	useState
} from "react";
import { useAppStore } from "@/store/hooks";
import {
	ModalContent, Button
} from "@nextui-org/react";

import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faTrash } from "@fortawesome/free-solid-svg-icons";

import { pushNotification } from "@/store/slices/NotificationsModule";
import { getLastUpdatedInfo } from "@/src/utils/client-side";
import {
	AppModal, ModalHeaderBar, ConfirmBody, ConfirmFooter
} from "@/components/ui/modal";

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

	const confirmToDeleteAgent = async () => {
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

			<AppModal
				isDismissable={false}
				isKeyboardDismissDisabled={true}
				isOpen={isDeleteAgentModalOpen}
				onOpenChange={setDeleteAgentModalOpen}
				baseClassName="w-[340px] max-w-[340px]"
			>
				<ModalContent>
					{onClose => (
						<>
							<ModalHeaderBar
								tone="destructive"
								icon={<FontAwesomeIcon icon={faTrash} />}
								title="Delete Agent"
								onClose={onClose}
							/>
							<ConfirmBody message="Are you sure you want to delete this agent?" />
							<ConfirmFooter
								onNo={onClose}
								onYes={confirmToDeleteAgent}
								yesDisabled={loaderIcon}
							/>
						</>
					)}
				</ModalContent>
			</AppModal>
		</>
	);
}
