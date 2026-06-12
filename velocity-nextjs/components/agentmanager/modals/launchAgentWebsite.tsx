"use client";

import React, {
	useState, useEffect, useRef, useImperativeHandle, forwardRef
} from "react";

import { useAppStore } from "@/store/hooks";

import {
	Modal, ModalContent, ModalHeader, ModalBody, ModalFooter, Button 
} from "@nextui-org/react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faRocket } from "@fortawesome/free-solid-svg-icons";

import StripeSubscriptionRender, { usePurchasePlanModal } from "@/components/stripe-subscription/render";
import { pushNotification } from "@/store/slices/NotificationsModule";

import { Data as HomePageActiveTemplate } from "@/interfaces/components/AgentWebsite/IGetHomePageActiveTemplate";
import { IPreviewPayload } from "@/interfaces/components/AgentWebsite/IPreviewPayload";

import processTemplateData from "@/components/agentmanager/templates/previewTemplateBuilder";
import { customVariablesCSS } from "../settings/customStyles";
import DefaultAgentWebsiteModal, { DefaultAgentWebsiteModalRefHandle } from "./defaultAgentWebsite";
import EditAgentWebsiteModal, { EditAgentWebsiteModalRefHandle } from "./editAgentWebsite";

export type LaunchAgentWebsiteModalRefHandle = {
	open: (_agentName: any) => void;
	close: () => void;
};

type Props = {
	onCreateAgentWebsite: (_data: any) => void;
}

const LaunchAgentWebsiteModal = forwardRef<LaunchAgentWebsiteModalRefHandle, Props>(( {onCreateAgentWebsite}, ref) => {

	const store = useAppStore();
	const [launchModalOpen, setLaunchModalOpen] = useState(false);
	const [agentData, setAgentData] = useState<any>({});
	const [isLoading, setIsLoading] = useState(false);
	const [noTemplate, setNoTemplate] = useState(false);

	//iFrame
	const iframeRef = useRef<any>(null);
	const [fullHeight, setFullHeight] = useState(0);
	const [previewHtml, setPreviewHtml] = useState<any>(null);
	const [pageBackgroundColor, setPageBackgroundColor] = useState<any>(null);
	const [pageTextColor, setPageTextColor] = useState<any>(null);
	const [addBodyClass, setAddBodyClass] = useState("");
	const [removeBodyClass, setRemoveBodyClass] = useState("");

	const {
		purchasePlanModalRef, 
		openPurchasePlanModal
	} = usePurchasePlanModal();

	const editAgentWebsiteRef = useRef<EditAgentWebsiteModalRefHandle>(null);
	const defaultAgentWebsiteRef = useRef<DefaultAgentWebsiteModalRefHandle>(null);

	useImperativeHandle(ref, () => {
		return {
			open: (data) => {
				setAgentData(data);
				setPreviewHtml(null);
				setNoTemplate(false);
				setIsLoading(false);
				setLaunchModalOpen(true);
			},
			close: () => setLaunchModalOpen(false)
		};
	});

	useEffect(() => {
		if (launchModalOpen) {
			getHomePageActiveTemplate();
			sessionStorage.setItem("AgentData", JSON.stringify(agentData));
		}
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [launchModalOpen]);

	const getHomePageActiveTemplate = async () => {
		setIsLoading(true);
		const requestPayload = {};

		try {
			const responseBE = await fetch(
				"/api/agentwebsite/getHomePageActiveTemplate",
				{
					method: "POST",
					headers: {
						"Content-Type": "application/json"
					},
					body: JSON.stringify(requestPayload)
				});

			if (responseBE.ok) {
				const templateResponse = await responseBE.json(),
					activeTemplate = templateResponse?.data?.Data as HomePageActiveTemplate;

				if (activeTemplate) {
					setNoTemplate(false);

					const dataSections = await processTemplateData(activeTemplate);
					const getPageBgColor = activeTemplate.IdCategory.toString() === "1" ? "#000" : "#fff";
					const getPageTextColor = activeTemplate.IdCategory.toString() === "1" ? "#fff" : "#58585a";

					setPageBackgroundColor(getPageBgColor);
					setPageTextColor(getPageTextColor);
					
					if (dataSections) {
						updateBodyClasses(dataSections);
						getWebsitePreviewData(dataSections);
					}
					else {
						setIsLoading(false);
						setLaunchModalOpen(false);
						store.dispatch(pushNotification({
							title: "Error",
							message: "VELOCITY: Cannot process all sections data in required time!",
							type: "danger"
						}));
					}
				}
				else {
					setIsLoading(false);
					setNoTemplate(true);
				}
			}
			else {
				setIsLoading(false);
				setLaunchModalOpen(false);
				store.dispatch(pushNotification({
					title: "Error",
					message: "Please retry.",
					type: "danger"
				}));
			}
		}
		catch(err) {
			console.log(err);
		}
	};

	const getWebsitePreviewData = async (data: IPreviewPayload) => {

		const requestPayload = {
			header: data.header,
			footer: data.footer,
			modules: data.modules,
			collection: data.collection,
			saved: data.saved,
			siteSettings: data.siteSettings
		};

		try {
			const responseBE = await fetch(
				"/api/agentwebsite/getWebsitePreview",
				{
					method: "POST",
					headers: {
						"Content-Type": "application/json"
					},
					body: JSON.stringify(requestPayload)
				});

			if (responseBE.ok) {
				setIsLoading(false);

				const previewHtml = await responseBE.json();
				const iframeHtml = `
					<html>
						<body>
							${previewHtml.data}
						</body>
					</html>
					`;
				setPreviewHtml(iframeHtml);
			}
			else {
				setIsLoading(false);
				setLaunchModalOpen(false);
				store.dispatch(pushNotification({
					title: "Error",
					message: "Please retry.",
					type: "danger"
				}));
			}
		}
		catch(err) {
			console.log(err);
		}
	};

	const handlePostPayment = (data: any) => {
		setLaunchModalOpen(false);
		onCreateAgentWebsite("Start Creating Agent Website");
		store.dispatch(pushNotification({
			title: "Success",
			message: data,
			type: "success"
		}));
	};

	const handleCloseLaunchModal = () => {
		sessionStorage.removeItem("AgentData");
		setPreviewHtml(null);
		setLaunchModalOpen(false);
	};

	const handleiFramePreview = () => {
		const iframe = iframeRef.current;

		if (!iframe) {
			return;
		}

		const doc = iframe.contentDocument || iframe.contentWindow?.document;

		if (!doc) {
			return;
		}

		let styleEl = doc.getElementById("customVariables");

		if (!styleEl) {
			styleEl = doc.createElement("style");
			styleEl.id = "customVariables";
			doc.head.appendChild(styleEl);
		}

		const cleanedCSS = customVariablesCSS
			.replace(/\\n/g, "")
			.replace(/\\t/g, "");

		styleEl.innerHTML = cleanedCSS;

		// Template Category Styles
		doc.documentElement.style.backgroundColor = pageBackgroundColor;
		doc.documentElement.style.color = pageTextColor;
		doc.documentElement.style.pointerEvents = "none";

		doc.body.style.backgroundColor = pageBackgroundColor;
		doc.body.style.color = pageTextColor;

		// Body Classes
		if (addBodyClass) {
			addBodyClass
				.split(" ")
				.filter(Boolean)
				.forEach((cls: string) => doc.body.classList.add(cls));
		}

		if (removeBodyClass) {
			removeBodyClass
				.split(" ")
				.filter(Boolean)
				.forEach((cls: string) => doc.body.classList.remove(cls));
		}

		requestAnimationFrame(() => {
			const fullHeight = Math.max(
				doc.body.scrollHeight,
				doc.documentElement.scrollHeight
			);

			setFullHeight(fullHeight * 0.5);
		});
	};

	const defaultParams = {
		idAgent: agentData.IdAgent,
		agentName: agentData.AgentName,
		planType: "MonthlyBrokerAgentWebsite",
		isSSL: true,
		promoCode: "",
		isEmailToAgent: true,
		productName: "Broker Agent Website",
		productType: 4
	};

	const PreviewLoader = () => {
		if (isLoading) {
			return (
				<div className="flex items-center justify-center h-full bg-[#000] opacity-40 text-white text-center font-sans w-full">											
					<div className="flex flex-col items-center">
						<p className="mb-2 text-[11px]">Loading Preview, Please Wait</p>
						<div className="flex space-x-1">
							<span className="w-2.5 h-2.5 bg-white rounded-full animate-pulse [animation-delay:0s]"></span>
							<span className="w-2.5 h-2.5 bg-white rounded-full animate-pulse [animation-delay:0.2s]"></span>
							<span className="w-2.5 h-2.5 bg-white rounded-full animate-pulse [animation-delay:0.4s]"></span>
						</div>
					</div>
				</div>
			);
		}

		if (noTemplate) {
			return (
				<div className="relative flex items-center justify-center h-full w-full">
					<div
						className="absolute inset-0 w-full h-full bg-cover bg-no-repeat blur-md"
						style={{
							backgroundImage:
								"url(https://s3.us-east-1.amazonaws.com/gabriels-velocity.xcelerate-us/page-builder/templates/5/v1.png)"
						}}
					/>

					<div className="relative">
						<div className="text-sm uppercase text-white drop-shadow-[1px_1px_2px_black] mb-3">
							There is no active homepage template on your website!
						</div>
						<div className="text-center">
							<Button
								className="rounded-md bg-[#91a1c1] hover:bg-[#ffc70d] data-[hover=true]:bg-[#ffc70d] data-[hover=true]:opacity-100 
								text-[#ffffff] text-center hover:text-[#000c5b] px-[10px] py-[5px] 
								min-w-[92px] h-[26px] text-[10px] font-semibold font-sans uppercase tracking-widest"
								onClick={handleCreateDesign}
							>
								Create Design
							</Button>
						</div>
					</div>
				</div>
			);
		}

		return null;
	};

	const handleCreateDesign = () => {
		setLaunchModalOpen(false);
		defaultAgentWebsiteRef.current?.open();
	};

	const handlePurchase = () => {
		const data = sessionStorage.getItem("AgentData");
		if (data) {
			const parseData = JSON.parse(data),
				defaultParams = {
					idAgent: parseData.IdAgent,
					agentName: parseData.AgentName,
					planType: "MonthlyBrokerAgentWebsite",
					isSSL: true,
					promoCode: "",
					isEmailToAgent: true,
					productName: "Broker Agent Website",
					productType: 4
				};

			openPurchasePlanModal(defaultParams, false);
			sessionStorage.removeItem("AgentData");
		}
	};

	const updateBodyClasses = (data: IPreviewPayload) => {
		const classesToAdd = [];
		const classesToRemove = [];

		const isFixedHeader = data.header?.props?.styles?.headerContainerPosition === "fixed";
		const isTransparentHeader = data.header?.props?.properties?.background_type === "transparent";

		if (isFixedHeader) {
			classesToAdd.push("fixed-header");
		}
		else {
			classesToRemove.push("fixed-header");
		}

		if (isTransparentHeader) {
			classesToAdd.push("fixed-transparent-header");
		}
		else {
			classesToRemove.push("fixed-transparent-header");
		}

		if (classesToAdd.length > 0) {
			const addCls = classesToAdd.join(" ");
			setAddBodyClass(addCls);
		}

		if (classesToRemove.length > 0) {
			const removeCls = classesToRemove.join(" ");
			setRemoveBodyClass(removeCls);
		}
	};

	return (
		<>
			<Modal
				isDismissable={false}
				isKeyboardDismissDisabled={true}
				isOpen={launchModalOpen}
				onOpenChange={setLaunchModalOpen}
				placement="top"
				className="absolute top-0 rounded w-[722px] max-w-[722px] border border-solid border-[#6e7073] p-0 sm:mt-4"
				classNames={{
					base: "m-0 h-full",
					wrapper: "items-start overflow-hidden",
					closeButton: "hidden"
				}}
			>
				<ModalContent>
					{() => (
						<>
							<form 
								className="flex flex-col h-full"
							>
								<ModalHeader className="relative flex items-center justify-between rounded rounded-b-none bg-black text-sm font-bold h-14 border-b-1 border-b-[#6e7073] px-[10px] py-[13px]">
									<div className="text-white uppercase flex items-center gap-1">
										<FontAwesomeIcon icon={faRocket} fontSize={18} style={{
											transform: "rotate(-45deg)", color: "#92a1c1"
										}} /> Agent Website
									</div>
									
									<div className="absolute left-1/2 -translate-x-1/2 text-white uppercase text-center">
										{agentData.AgentName}
									</div>

									<div>
										{previewHtml && (
											<>
												<Button 
													type="button"
													className="rounded-sm mr-2 border border-[#91a1c1] bg-black hover:bg-[#91A1C1] text-[#91A1C1] hover:text-white min-w-[83px] h-7 text-[10px] font-bold uppercase"
													onClick={() => {
														setLaunchModalOpen(false);
														editAgentWebsiteRef.current?.open(agentData);
													}}
												>
													Edit
												</Button>

												<Button 
													type="button"
													className="rounded-sm bg-[#fec90d] hover:bg-[#fec90d] data-[hover=true]:bg-[#fec90d] data-[hover=true]:opacity-100 text-[#000c5b] min-w-[83px] h-7 text-[10px] font-bold uppercase"
													onClick={() => openPurchasePlanModal(defaultParams, false)}
												>
													Launch
												</Button>
											</>
										)}
									</div>
								</ModalHeader>
						
								<ModalBody
									className="bg-[#ccc] p-0 flex-grow overflow-hidden w-[722px] max-w-[722px]"
								>
									{previewHtml ? (
										<>
											<div
												style={{
													height: `${fullHeight}px`
												}}>
												<iframe
													ref={iframeRef}
													srcDoc={previewHtml}
													onLoad={handleiFramePreview}
													className="w-[1440px] min-h-[1100px] scale-50 origin-top-left border-none block"
												/>
											</div>
										</>
									) : 
										(
											<PreviewLoader />
										)
									}
								</ModalBody>

								<ModalFooter 
									className="flex justify-center rounded rounded-t-none bg-black h-11 py-2.5 border-t-1 border-t-[#6e7073]"
								>
									<Button 
										type="button"
										className="rounded-sm bg-[#6e7073] hover:bg-[#6e7073] data-[hover=true]:bg-[#6e7073] data-[hover=true]:opacity-100 text-[#ffffff] text-center min-w-[90px] h-6 text-[10px] font-semibold uppercase tracking-widest"
										onClick={handleCloseLaunchModal}
									>
										Close
									</Button>
								</ModalFooter>
							</form>
						</>
					)}
				</ModalContent>
			</Modal>
			
			<EditAgentWebsiteModal
				ref={editAgentWebsiteRef}
				type="editandpurchase"
				onPurchase={handlePurchase}
			/>

			<StripeSubscriptionRender
				purchasePlanModalRef={purchasePlanModalRef}
				onPostPayment={handlePostPayment}
				onInValidSubscription={handleCloseLaunchModal}
			/>

			<DefaultAgentWebsiteModal
				ref={defaultAgentWebsiteRef}
			/>
		</>
	);
});

LaunchAgentWebsiteModal.displayName = "LaunchAgentWebsiteModal";

export default LaunchAgentWebsiteModal;
