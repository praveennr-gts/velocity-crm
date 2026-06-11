"use client";

import React, {
	useState, useImperativeHandle, forwardRef, ChangeEvent 
} from "react";
import {
	useAppSelector, useAppStore 
} from "@/store/hooks";

import {
	Tabs, Tab, Card, CardBody 
} from "@nextui-org/react";
import {
	Modal, ModalContent, ModalHeader, ModalBody, ModalFooter, Button 
} from "@nextui-org/react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faBriefcase } from "@fortawesome/free-solid-svg-icons";

import { Data as IUserData } from "@/interfaces/global/IUserDetail";
import { pushNotification } from "@/store/slices/NotificationsModule";
import { modalTabStyles } from "@/components/primitives";
import Loader from "@/components/custom/loader/render";
import SettingsTab from "../templates/settings";
import AboutUsTab from "../templates/aboutus";

import {
	getLastUpdatedInfo, formatDateTime, formValidation, addFiles 
} from "@/src/utils/client-side";
import { ISiteSettings } from "@/interfaces/global/ISiteSettings";
import { 
	setSiteSettings
} from "@/store/slices/SiteSettingsState";

export type BrokerageSettingsModalRefHandle = {
	open: (_tabName: string) => void;
	close: () => void;
};

const BrokerageSettingsModal = forwardRef<BrokerageSettingsModalRefHandle>((props, ref) => {

	const store = useAppStore();

	const userDetail = useAppSelector(state => state.userDetail) as IUserData,
		idWebsite = userDetail?.user?.IdWebsite,
		siteSettings = useAppSelector(state => state.siteSettings) as ISiteSettings;

	const initValues = {
		brokerageName: "",
		executiveName: "",
		executiveTitle: "",
		executivePrimaryPhone: "",
		executiveSecondaryPhone: "",
		executiveEmail: "",
		// Main Office
		officeAddress: "",
		officeCity: "",
		officeState: "",
		officeZipCode: "",
		// IDX Lead Recipient
		idxName: "",
		idxEmail: "",
		idxccEmail: "",
		// Contact Us Recipient
		contactPhone: "",
		contactEmail: "",
		contactCcEmail: "",
		// Brokerage Logos
		darkLogo: "",
		whiteLogo: "",
		// FavIcon
		favIcon: "",
		// Branding Logo
		brandingLogo: "",
		// About Us
		aboutTitle: "",
		aboutContent: "",
		aboutImage: "",
		// Social Media
		facebookUrl: "",
		twitterUrl: "",
		pinterestUrl: "",
		linkedInURL: "",
		instagramURL: "",
		youTubeURL: "",
		// Last Updated
		updatedDate: "",
		updatedBy: "",
		updatedEmail: ""
	};

	const [brokerageData, setBrokerageData] = useState<any>(initValues);
	const [activeTab, setActiveTab] = useState("settings");
	const [errors, setErrors] = useState<any>(initValues);
	const [isSettingsModal, setIsSettingsModal ] = useState(false);
	const [loaderIcon, setLoaderIcon] = useState(false);
	const lastUpdatedInfo = getLastUpdatedInfo();

	useImperativeHandle(ref, () => {
		return {
			open: (tabName: string) => {
				setErrors({});
				setActiveTab(tabName);
				fetchData(idWebsite);
			},
			close: () => setIsSettingsModal(false)
		};
	});

	const fetchData = async (idWebsite: any) => {

		const response = await fetch(
			"/api/brokerage/getBrokerSettings",
			{
				method: "POST",
				headers: {
					"Content-Type": "application/json"
				},
				body: JSON.stringify({
					idWebsite: parseInt(idWebsite)
				})
			}
		);

		if (response.ok) {
			const responseBE = await response.json(),
				brokerData = responseBE?.data;

			setBrokerageData((prevValues: any)  => {
				return {
					...prevValues,
					brokerageName: brokerData.name || "",
					executiveName: brokerData.executiveInfo.contactName || "",
					executiveTitle: brokerData.executiveInfo.title || "",
					executivePrimaryPhone: brokerData.executiveInfo.phones.primary || "",
					executiveSecondaryPhone: brokerData.executiveInfo.phones.secondary || "",
					executiveEmail: brokerData.executiveInfo.email || "",
					// Main Office
					officeAddress: brokerData.mainOffice.address || "",
					officeCity: brokerData.mainOffice.city || "",
					officeState: brokerData.mainOffice.state || "",
					officeZipCode: brokerData.mainOffice.zip || "",
					// IDX Lead Recipient
					idxName: brokerData.idx.leadRecipientInfo.name || "",
					idxEmail: brokerData.idx.leadRecipientInfo.email || "",
					idxccEmail: brokerData.idx.leadRecipientInfo.ccEmail || "",
					// Contact Us Recipient
					contactPhone: brokerData.contact.phone || "",
					contactEmail: brokerData.contact.email || "",
					contactCcEmail: brokerData.contact.emailcc || "",
					// Brokerage Logos
					darkLogo: brokerData.logos.dark || "",
					whiteLogo: brokerData.logos.white || "",
					// FavIcon
					favIcon: brokerData.favicon || "",
					// Branding Logo
					brandingLogo: siteSettings?.Data?.SiteSettings?.LogoUrl || "",
					// About Us
					aboutTitle: brokerData.aboutUs.title || "",
					aboutContent: brokerData.aboutUs.text || "",
					aboutImage: brokerData.aboutUs.backgroundImage || "",
					// Social Media
					facebookUrl: brokerData.socialMedia.facebook || "",
					twitterUrl: brokerData.socialMedia.Twitter || "",
					pinterestUrl: brokerData.socialMedia.pinterest || "",
					linkedInURL: brokerData.socialMedia.linkedIn || "",
					instagramURL: brokerData.socialMedia.instagram || "",
					youTubeURL: brokerData.socialMedia.youtube || "",
					// Last Updated
					updatedDate: formatDateTime(brokerData.meta.updated.date) || "",
					updatedBy: brokerData.meta.updated.name || "",
					updatedEmail: brokerData.meta.updated.email || ""
				};
			});

			setIsSettingsModal(true);
		}
		else {
			console.error("Failed to get broker settings data");
		}      
	};

	const handleInputChange = (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
		const target = e.target;
		const {
			name, value 
		} = target;

		if (target instanceof HTMLInputElement && target.type === "file") {
			handleUploadImage(name);
		}
		else {
			setBrokerageData((prevValues: any) => {
				return {
					...prevValues,
					[name]: value 
				};
			});
		}

		setErrors((prevValues: any) => {
			return {
				...prevValues,
				[name]: "" 
			};
		});
	};

	const handleUploadImage = async (imageId: any) => {
		const supportedImageFileTypes = [ "image/jpeg", "image/gif", "image/png", "image/bmp", "image/svg+xml", "image/x-icon", "image/webp" ];
		const fileInput = document.getElementById(imageId) as HTMLInputElement;
		const files = fileInput.files;
		if (!files) {
			return;
		}

		try {
			const response = await addFiles(Array.from(files), supportedImageFileTypes);

			if (!response) {
				store.dispatch(pushNotification({
					title: "Image Error",
					message: "Unsupported Image Type is used.",
					type: "danger"
				}));
			}
			else if (response.success) {
				setBrokerageData((prevValues: any)  => {
					return {
						...prevValues,
						[imageId]: response.data[0].Url
					};
				});

				store.dispatch(pushNotification({
					title: response.title,
					message: response.text,
					type: "success"
				}));
			}
			else {
				store.dispatch(pushNotification({
					title: "Error",
					message: response.error,
					type: "danger"
				}));
			}
		}
		catch (error) {
			console.error("Error in File Uploading", error);
		}
	};

	const validateBrokerageForm = () => {
		const requiredFields = [ "brokerageName", "officeAddress", "officeCity", "officeState", "officeZipCode", "idxName", "idxEmail", "contactPhone", "contactEmail" ],
			phoneNumber = [ "executivePrimaryPhone", "executiveSecondaryPhone", "contactPhone" ],
			emailValidation = [ "executiveEmail", "idxEmail", "idxccEmail", "contactEmail", "contactCcEmail" ],
			urlValidation = [ "facebookUrl", "twitterUrl", "pinterestUrl", "linkedInURL", "instagramURL", "youTubeURL" ];

		const validationResults = formValidation(brokerageData, requiredFields, phoneNumber, emailValidation, urlValidation);

		setErrors(validationResults.errorField);

		return validationResults.isValid;
	};

	const handleRemoveLogo = (imageId: any) => {
		setBrokerageData((prevValues: any)  => {
			return {
				...prevValues,
				[imageId]: ""
			};
		});
	};

	const handleSaveBrokerage = async (e: any) => {
		e.preventDefault();

		const isValid = validateBrokerageForm();

		if (isValid) {
			setLoaderIcon(true);

			const brokerData = prepareToSave();
			const requestPayload = {
				idWebsite: idWebsite,
				dataToSend: brokerData
			};

			const paramsToDB = {
				address: brokerageData.officeAddress,
				city: brokerageData.officeCity,
				state: brokerageData.officeState,
				zip: brokerageData.officeZipCode,
				brandingLogo: brokerageData.brandingLogo
			};

			try {
				const response = await fetch(
					"/api/brokerage/updateBroker",
					{
						method: "PUT",
						headers: {
							"Content-Type": "application/json"
						},
						body: JSON.stringify(requestPayload)
					});
	
				if (response.ok) {
					setLoaderIcon(false);
					setIsSettingsModal(false);
	
					saveBrokerageAddressToDB(paramsToDB);
	
					store.dispatch(pushNotification({
						title: "Success",
						message: "Brokerage Settings Saved Successfully",
						type: "success"
					}));
				}
				else {
					setLoaderIcon(false);
					setIsSettingsModal(true);

					store.dispatch(pushNotification({
						title: "Error",
						message: "Please retry.",
						type: "danger"
					}));
				}
			}
			catch (error) {
				console.error("Error updating brokerage settings", error);
			}
		}
	};

	const saveBrokerageAddressToDB = async (requestPayload: any) => {
		try {
			const response = await fetch(
				"/api/brokerage/saveBrokerageAddressToDB",
				{
					method: "POST",
					headers: {
						"Content-Type": "application/json"
					},
					body: JSON.stringify(requestPayload)
				});

			if (response.ok) {
				markSetupCompleted();
				refreshSiteSettingsSlice();
			}
			else {
				console.error("Failed saving brokerage address to DB");
			}
		}
		catch (error) {
			console.error("Error saving Brokerage Address to DB:", error);
		}
	};

	const markSetupCompleted = async () => {
		const requestPayload = {};
		try {
			const response = await fetch(
				"/api/brokerage/markBrokerSettingsCompleted",
				{
					method: "POST",
					headers: {
						"Content-Type": "application/json"
					},
					body: JSON.stringify(requestPayload)
				});

			if (!response.ok) {
				console.error("Failed to Mark Brokerage Settings Completed");
			}
		}
		catch (error) {
			console.error("Error marking brokerage settings completed", error);
		}
	};

	const refreshSiteSettingsSlice = async () => {
		const requestPayload = {};
		try {
			const siteSettingsResponse = await fetch(
				"/api/user/getSiteSettings",
				{
					method: "POST",
					headers: {
						"Content-Type": "application/json"
					},
					body: JSON.stringify(requestPayload)
				});
			const siteSettingsData = await siteSettingsResponse.json();
			const siteSettings = siteSettingsData?.data;

			if (siteSettings) {
				store.dispatch(setSiteSettings(siteSettings));
			}

			if (!siteSettingsResponse.ok) {
				console.error("Failed to get user data");
			}
		}
		catch (error) {
			console.error("Error Failed to get user data", error);
		}
	};

	const prepareToSave = () => {
		const dataToSend = {
			name: brokerageData.brokerageName,
			executiveInfo: {
				contactName: brokerageData.executiveName,
				title: brokerageData.executiveTitle,
				phones: {
					primary: brokerageData.executivePrimaryPhone,
					secondary: brokerageData.executiveSecondaryPhone
				},
				email: brokerageData.executiveEmail
			},
			mainOffice: {
				address: brokerageData.officeAddress,
				city: brokerageData.officeCity,
				state: brokerageData.officeState,
				zip: brokerageData.officeZipCode
			},
			contact: {
				phone: brokerageData.contactPhone,
				email: brokerageData.contactEmail,
				emailCC: brokerageData.contactCcEmail
			},
			idx: {
				leadRecipientInfo: {
					name: brokerageData.idxName,
					email: brokerageData.idxEmail,
					ccEmail: brokerageData.idxccEmail
				}
			},
			logos: {
				dark: brokerageData.darkLogo,
				white: brokerageData.whiteLogo
			},
			favicon: brokerageData.favIcon,
			socialMedia: {
				facebook: brokerageData.facebookUrl,
				twitter: brokerageData.twitterUrl,
				pinterest: brokerageData.pinterestUrl,
				linkedin: brokerageData.linkedInURL,
				instagram: brokerageData.instagramURL,
				youtube: brokerageData.youTubeURL
			},
			aboutUs: {
				backgroundImage: brokerageData.aboutImage,
				title: brokerageData.aboutTitle,
				text: brokerageData.aboutContent
			},
			meta: lastUpdatedInfo
		};

		return dataToSend;
	};

	return (
		<>
			<Modal
				isDismissable={false}
				isKeyboardDismissDisabled={true}
				isOpen={isSettingsModal}
				onOpenChange={setIsSettingsModal}
				className="absolute top-[30px] rounded w-[722px] max-w-[722px] my-0 sm:my-0"
				classNames={{
					closeButton:"text-[#000000] font-bold text-[20px] opacity-30 hover:bg-transparent hover:text-[#000000] hover:opacity-75"
				}}
			>
				<ModalContent>
					{() => (
						<>
							<form onSubmit={handleSaveBrokerage}>
								<ModalHeader className="flex flex-col justify-center gap-1 bg-[#e7e7e8] text-sm font-bold h-[45px] text-[#5f5f5f] uppercase  px-[10px] py-[13px]">
									<>
										<span className=""><FontAwesomeIcon icon={faBriefcase} className="mr-[5px]" />Brokerage</span>
									</>
								</ModalHeader>
								
								<ModalBody className="bg-[#f9f9f9] px-0 py-0 pb-[4px]">
									<div className="flex w-full flex-col">
										<Tabs
											selectedKey={activeTab}
											onSelectionChange={key => setActiveTab(key as string)}
											aria-label="Brokerage"
											fullWidth
											radius="none"
											disableAnimation={false}
											classNames={modalTabStyles}
										>
											<Tab key="settings" title="Settings" className="">
												<Card className="bg-[#f9f9f9] rounded-none shadow-none ">
													<CardBody>
														<SettingsTab 
															data={brokerageData}
															errors={errors}
															onInputChange={handleInputChange}
															onRemoveLogo={(imageId: string) => handleRemoveLogo(imageId)}
														/>
													</CardBody>
												</Card>
											</Tab>
											<Tab key="aboutus" title="About Us">
												<Card className="bg-[#f9f9f9] rounded-none shadow-none">
													<CardBody>
														<AboutUsTab
															data={brokerageData}
															onInputChange={handleInputChange}
															onRemoveLogo={(imageId: string) => handleRemoveLogo(imageId)}
														/>
													</CardBody>
												</Card>
											</Tab>
										</Tabs>
									</div>
								</ModalBody>
								<ModalFooter className="bg-[#ccc] h-11 justify-center py-2.5">
									<Button color="primary"
										disabled={loaderIcon}
										type="submit"
										className="rounded-sm bg-[#000c5b] hover:bg-[#000c5b] data-[hover=true]:bg-[#000c5b] data-[hover=true]:opacity-100 text-[#ffffff] text-center min-w-[92px] h-[24px] text-[10px] font-semibold uppercase tracking-widest"
									>
										{ loaderIcon ? <Loader /> : "" } SAVE
									</Button>
								</ModalFooter>
							</form>
						</>
					)}
				</ModalContent>
			</Modal>
		</>
	);
});

BrokerageSettingsModal.displayName = "BrokerageSettingsModal";

export default BrokerageSettingsModal;
