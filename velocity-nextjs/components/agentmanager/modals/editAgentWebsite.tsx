"use client";

import React, {
	useState, useRef, useEffect, useImperativeHandle, forwardRef
} from "react";
import {
	Modal, ModalContent, ModalHeader, ModalBody
} from "@nextui-org/react";
import { SearchAgent } from "@/interfaces/components/AgentManager/IAgentManager";
import { modalFixClassNames } from "@/lib/ui/modalLayout";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faRocket } from "@fortawesome/free-solid-svg-icons";

export type EditAgentWebsiteModalRefHandle = {
	open: (_data: any) => void;
	close: () => void;
};

type ModalProps =
	| {
		type: "editandpurchase";
		onPurchase: () => void;
	}
	| {
		type: "onlyedit";
	};

const EditAgentWebsiteModal = forwardRef<EditAgentWebsiteModalRefHandle, ModalProps>((props, ref) => {

	const [loaderIcon, setLoaderIcon] = useState(false);
	const [agentName, setAgentName] = useState("");
	const [isIframeOpen, setIframeOpen] = useState(false);
	const [iframeUrl, setIframeUrl] = useState<any>(null);
	const iframeRef = useRef<any>(null);
	const currentEnv = process.env.NEXT_PUBLIC_ENV;

	useImperativeHandle(ref, () => {
		return {
			open: (data) => {
				handleLoginAsAgent(data);
			},
			close: () => setIframeOpen(false)
		};
	});

	useEffect(() => {
		function handlePostMessage(event: { data: { action: string; source: string; }; }) {
			if (event.data?.action === "OPEN_PURCHASE_MODAL" && event.data?.source === "iframe") {
				setIframeOpen(false);

				if (props.type === "editandpurchase") {
					props.onPurchase();
				}
			}
		}

		window.addEventListener("message", handlePostMessage);

		return () => {
			window.removeEventListener("message", handlePostMessage);
		};
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	const handleLoginAsAgent = async (data: SearchAgent) => {
		setLoaderIcon(true);

		const requestPayload = {
			IdAgent: data.IdAgent,
			FirstName: data.AgentFirstName,
			LastName: data.AgentLastName,
			Email: data.AgentEmail
		};

		try {
			const response = await fetch(
				"/api/agentmanager/loginAsAgent",
				{
					method: "POST",
					headers: {
						"Content-Type": "application/json"
					},
					body: JSON.stringify(requestPayload)
				});

			if (response.ok) {
				const responseBE = await response.json(),
					result =  responseBE.data;

				let websiteUrl;

				// Hint: Based on your local instance setup, please change the local URL.
				if (currentEnv === "local") {
					websiteUrl = "https://local.velocity.gabriels.net/impersonate/" + result.Data.token + "/AdvancedAgentWebsite#homepage-hide-header";
				}
				else if (currentEnv === "staging") {
					websiteUrl = "https://crm-dev.gabriels.net/impersonate/" + result.Data.token + "/AdvancedAgentWebsite#homepage-hide-header";
				}
				// TODO: We may need to revisit for the *.velocite.site after Launch Agent Website completion.
				else if (currentEnv === "production") {
					websiteUrl = "https://" + data.AgentFirstName + data.AgentLastName + ".velocity.site/impersonate/" + result.Data.token + "/AdvancedAgentWebsite#homepage-hide-header";
				}

				setAgentName(data.AgentName);
				setIframeUrl(websiteUrl);
				setIframeOpen(true);
			}
			else {
				setLoaderIcon(false);
				console.error("Failed to Login as Agent");
			}
		}
		catch (error) {
			setLoaderIcon(false);
			console.error("Error logging as Agent:", error);
		}
	};

	const PreviewLoader = () => (
		<div className="flex items-center justify-center h-full bg-[#6e7073] text-white text-center font-sans w-full">											
			<div className="flex flex-col items-center">
				<p className="mb-2 text-[11px]">Loading Experience, Please Wait</p>
				<div className="flex space-x-1">
					<span className="w-2.5 h-2.5 bg-white rounded-full animate-pulse [animation-delay:0s]"></span>
					<span className="w-2.5 h-2.5 bg-white rounded-full animate-pulse [animation-delay:0.2s]"></span>
					<span className="w-2.5 h-2.5 bg-white rounded-full animate-pulse [animation-delay:0.4s]"></span>
				</div>
			</div>
		</div>
	);

	return (
		<>
			<Modal
				isDismissable={false}
				isKeyboardDismissDisabled={true}
				isOpen={isIframeOpen}
				onOpenChange={setIframeOpen}
				size="full"
				classNames={{
					...modalFixClassNames,
					closeButton:"text-white font-bold text-[20px] hover:bg-transparent hover:text-white"
				}}
			>
				<ModalContent>
					{() => (
						<>
							<form className="flex flex-col h-full">
								<ModalHeader className="grid grid-cols-3 items-center bg-black text-sm font-bold h-[45px] px-[10px] py-[13px]">
									<div className="text-white uppercase flex items-center gap-2">
										<FontAwesomeIcon icon={faRocket} fontSize={18} style={{
											transform: "rotate(-45deg)", color: "#92a1c1"
										}} /> Agent Website
									</div>

									<div className="text-white uppercase text-center">
										{agentName}
									</div>
								</ModalHeader>

								<ModalBody className="bg-[#ccc] p-0 flex h-full items-center justify-center">
									{iframeUrl && isIframeOpen && (
										<>
											{loaderIcon && (
												<PreviewLoader />
											)}

											<iframe
												ref={iframeRef}
												src={iframeUrl}
												className="w-full h-full bg-[#ccc]"
												onLoad={() => setLoaderIcon(false)}
												style={{ display: loaderIcon ? "none" : "block" }}
											/>
										</>
									)}
								</ModalBody>
							</form>
						</>
					)}
				</ModalContent>
			</Modal>
		</>
	);
});

EditAgentWebsiteModal.displayName = "EditAgentWebsiteModal";

export default EditAgentWebsiteModal;
