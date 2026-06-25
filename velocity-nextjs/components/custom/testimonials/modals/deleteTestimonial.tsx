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

export default function deleteTestimonialModal ({
	testimonialId,
	isDeleteTestimonialConfirmed
}: {
    testimonialId: any,
	isDeleteTestimonialConfirmed: any
}) {

	const [isDeleteTestimonialModalOpen, setDeleteTestimonialModalOpen] = useState(false);

	const handleDelete = () => {
		setDeleteTestimonialModalOpen(true);
	};

	const confirmToDeleteTestimonial = () => {
		isDeleteTestimonialConfirmed(testimonialId);
		setDeleteTestimonialModalOpen(false);
	};


	return (
		<>
			<Button
				radius="none"
				title="Delete Testimonial"
				aria-label="Delete Testimonial"
				className={"bg-[#a2a2a2] hover:bg-[#000c57] p-[5px] rounded-sm min-w-92 h-[25px] w-[25px]"}
				onPress={handleDelete}
			>
				<FontAwesomeIcon icon={faTrash} color="#fff" size="xs" />
			</Button>

			<AppModal
				isDismissable={false}
				isKeyboardDismissDisabled={true}
				isOpen={isDeleteTestimonialModalOpen}
				onOpenChange={setDeleteTestimonialModalOpen}
				baseClassName="w-[340px] max-w-[340px]"
			>
				<ModalContent>
					{onClose => (
						<>
							<ModalHeaderBar
								tone="destructive"
								icon={<FontAwesomeIcon icon={faUser} />}
								title="Delete Testimonial"
								onClose={onClose}
							/>
							<ConfirmBody message="Are you sure you want to delete this testimonial?" />
							<ConfirmFooter
								onNo={onClose}
								onYes={confirmToDeleteTestimonial}
							/>
						</>
					)}
				</ModalContent>
			</AppModal>
		</>
	);
}
