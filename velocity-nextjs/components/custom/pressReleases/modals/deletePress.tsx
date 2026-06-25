"use client";

import React, { useState } from "react";
import {
	ModalContent, Button
} from "@nextui-org/react";

import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
	faTrash, faUser
} from "@fortawesome/free-solid-svg-icons";

import {
	AppModal, ModalHeaderBar, ConfirmBody, ConfirmFooter
} from "@/components/ui/modal";

export default function deletePressModal ({
	pressId,
	isDeletePressConfirmed
}: {
    pressId: any,
	isDeletePressConfirmed: any
}) {

	const [isDeletePressModalOpen, setDeletePressModalOpen] = useState(false);

	const handleDelete = () => {
		setDeletePressModalOpen(true);
	};

	const confirmToDeletePress = () => {
		isDeletePressConfirmed(pressId);
		setDeletePressModalOpen(false);
	};


	return (
		<>
			<Button
				radius="none"
				title="Delete Press"
				aria-label="Delete Press"
				className={"bg-[#a2a2a2] hover:bg-[#000c57] p-[5px] rounded-sm min-w-92 h-[25px] w-[25px]"}
				onPress={handleDelete}
			>
				<FontAwesomeIcon icon={faTrash} color="#fff" size="xs" />
			</Button>

			<AppModal
				isDismissable={false}
				isKeyboardDismissDisabled={true}
				isOpen={isDeletePressModalOpen}
				onOpenChange={setDeletePressModalOpen}
				baseClassName="w-[340px] max-w-[340px]"
			>
				<ModalContent>
					{onClose => (
						<>
							<ModalHeaderBar
								tone="destructive"
								icon={<FontAwesomeIcon icon={faUser} />}
								title="Delete Press"
								onClose={onClose}
							/>
							<ConfirmBody message="Are you sure you want to delete Press?" />
							<ConfirmFooter
								onNo={onClose}
								onYes={confirmToDeletePress}
							/>
						</>
					)}
				</ModalContent>
			</AppModal>
		</>
	);
}
