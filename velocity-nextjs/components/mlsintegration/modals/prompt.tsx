
"use client";

import React, {
	forwardRef, useImperativeHandle, useState
} from "react";
import { ModalContent } from "@nextui-org/react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
	AppModal, ModalHeaderBar, ConfirmBody, ModalSaveFooter
} from "@/components/ui/modal";

export type PromptModalRefHandle = {
    open: () => void;
    close: () => void;
};

type ModalProps = {
    promptIcon: any,
    promptTitle: string,
    promptMessage: string
};

const PromptModal = forwardRef<PromptModalRefHandle, ModalProps>(( {
	promptIcon, promptTitle, promptMessage
}, ref) => {

	const [promptModalOpen, setPromptModalOpen] = useState(false);

	useImperativeHandle(ref, () => {
		return {
			open: () => setPromptModalOpen(true),
			close: () => setPromptModalOpen(false)
		};
	});

	return (
		<>
			<AppModal
				isDismissable={false}
				isKeyboardDismissDisabled={true}
				isOpen={promptModalOpen}
				onOpenChange={setPromptModalOpen}
				baseClassName="w-[340px] max-w-[340px]"
			>
				<ModalContent>
					{onClose => (
						<>
							<ModalHeaderBar
								icon={<FontAwesomeIcon icon={promptIcon} />}
								title={promptTitle}
								onClose={onClose}
							/>
							<ConfirmBody tone="default" message={promptMessage} />
							<ModalSaveFooter onSave={onClose} label="Ok" />
						</>
					)}
				</ModalContent>
			</AppModal>
		</>
	);
});

PromptModal.displayName = "PromptModal";

export default PromptModal;
