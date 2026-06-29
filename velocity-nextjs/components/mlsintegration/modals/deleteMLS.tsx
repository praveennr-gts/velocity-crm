"use client";

import React, {
	useState
} from "react";
import { useAppStore } from "@/store/hooks";
import { ModalContent } from "@nextui-org/react";

import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
	faClose, faUser
} from "@fortawesome/free-solid-svg-icons";

import { pushNotification } from "@/store/slices/NotificationsModule";
import { getLastUpdatedInfo } from "@/src/utils/client-side";
import {
	AppModal, ModalHeaderBar, ConfirmBody, ConfirmFooter
} from "@/components/ui/modal";

export default function DeleteMLSModal ({
	idWebsite,
	idMls,
	isDeleteMLSConfirmed
}: {
	idWebsite: number,
	idMls: number
	isDeleteMLSConfirmed: any
}) {

	const store = useAppStore();
	const lastUpdatedInfo = getLastUpdatedInfo();

	const [isDeleteMLSModalOpen, setDeleteMLSModalOpen] = useState(false);
	const [loaderIcon, setLoaderIcon] = useState(false);

	const handleDelete = async () => {
		setDeleteMLSModalOpen(true);
	};

	const confirmToDeleteMLS = async () => {
		setLoaderIcon(true);

		const requestPayload = {
			idWebsite: idWebsite,
			idMLS: idMls,
			dataToSend: {
				meta: lastUpdatedInfo
			}
		};

		try {
			const response = await fetch(
				"/api/mlsintegration/deleteMLS",
				{
					method: "DELETE",
					headers: {
						"Content-Type": "application/json"
					},
					body: JSON.stringify(requestPayload)
				});

			if (response.ok) {
				const paramsToDB = {
					IdMLS: idMls
				};

				isDeleteMLSConfirmed(idWebsite, "DeleteMLS");
				setLoaderIcon(false);
				setDeleteMLSModalOpen(false);
				deleteMLSInDB(paramsToDB);
			}
			else {
				setLoaderIcon(false);
				console.error("Failed to delete MLS");
			}
		}
		catch (error) {
			setLoaderIcon(false);
			console.error("Error deleting MLS:", error);
		}
	};

	const deleteMLSInDB = async(requestPayload: any) => {
		try {
			const response = await fetch(
				"/api/mlsintegration/deleteMLSFromDB",
				{
					method: "POST",
					headers: {
						"Content-Type": "application/json"
					},
					body: JSON.stringify(requestPayload)
				});

			if (response.ok) {
				store.dispatch(pushNotification({
					title: "MLS Integration",
					message: "MLS Deleted Successfully",
					type: "success"
				}));
			}
			else {
				store.dispatch(pushNotification({
					title: "MLS Integration",
					message: "MLS Not Deleted Successfully",
					type: "danger"
				}));
			}
		}
		catch (error) {
			console.error("Error deleting MLS from DB:", error);
		}
	};

	return (
		<>
			<div 
				className="text-crm-indigo font-bold cursor-pointer hover:text-crm-text"
				onClick={handleDelete}
			>
				<FontAwesomeIcon icon={faClose} color="#fff" size="sm" style={{
					fontSize: "12px", fontWeight: "bolder"
				}} />
			</div>

			<AppModal
				isDismissable={false}
				isKeyboardDismissDisabled={true}
				isOpen={isDeleteMLSModalOpen}
				onOpenChange={setDeleteMLSModalOpen}
				baseClassName="w-[340px] max-w-[340px]"
			>
				<ModalContent>
					{onClose => (
						<>
							<ModalHeaderBar
								tone="destructive"
								icon={<FontAwesomeIcon icon={faUser} />}
								title="Delete MLS"
								onClose={onClose}
							/>
							<ConfirmBody message="Are you sure you want to delete this MLS?" />
							<ConfirmFooter
								onNo={onClose}
								onYes={confirmToDeleteMLS}
								yesDisabled={loaderIcon}
							/>
						</>
					)}
				</ModalContent>
			</AppModal>
		</>
	);
}
