"use client";

import React, {
	useState, useEffect, useImperativeHandle, forwardRef, ChangeEvent 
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
import { faUser } from "@fortawesome/free-solid-svg-icons";

import { Data as IUserData } from "@/interfaces/global/IUserDetail";
import { pushNotification } from "@/store/slices/NotificationsModule";
import { modalTabStyles } from "@/components/primitives";
import Loader from "@/components/custom/loader/render";
import ProfileTab from "../templates/profileTab";
import TestimonialsTab from "@/components/custom/testimonials/templates/testimonialsTab";
import PressTab from "@/components/custom/pressReleases/templates/pressTab";

import {
	getLastUpdatedInfo, formatDateTime, formValidation, addFiles 
} from "@/src/utils/client-side";

export type AddAgentModalRefHandle = {
	open: (_tabName: string, _idAgent: any) => void;
	close: () => void;
};

type ModalProps = {
	onAgentUpdate: () => void;
}

const AddAgentModal = forwardRef<AddAgentModalRefHandle, ModalProps>(({onAgentUpdate}, ref) => {
	const store = useAppStore();

	const userDetail = useAppSelector(state => state.userDetail) as IUserData,
		idWebsite = userDetail?.user?.IdWebsite;

	const initValues = {
		idAgent: 0,
		isFeaturedAgent: false,
		agentStatus: false,
		firstName: "",
		lastName: "",
		businessTitle: "",
		// Contact
		agentPrimaryPhone: "",
		agentPrimaryPhoneType: "",
		agentSecondaryPhone: "",
		agentSecondaryPhoneType: "",
		agentEmail: "",
		// Address
		officeId: "",
		officeName: "",
		streetAddress: "",
		cityStateZip: "",
		// Mls
		mlsName: "",
		idMls: "",
		// About
		biography: "",
		agentPhoto: "",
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
		updatedEmail: "",
		// Testimonial
		testimonials: [],
		// Press
		pressReleases: []
	};

	const [idAgent, setIdAgent] = useState<any>(0);
	const [agentData, setAgentData] = useState<any>(initValues);
	const [tempTestimonialData, setTempTestimonialData] = useState<any>([]);
	const [tempPressData, setTempPressData] = useState<any>([]);
	const [activeTab, setActiveTab] = useState("profile");
	const [errors, setErrors] = useState<any>(initValues);
	const [isAgentModal, setIsAgentModal ] = useState(false);
	const [loaderIcon, setLoaderIcon] = useState(false);
	const lastUpdatedInfo = getLastUpdatedInfo();

	useImperativeHandle(ref, () => {
		return {
			open: (tabName: string, idAgent: any) => {
				setErrors({});
				setIdAgent(idAgent);
				setActiveTab(tabName);
				setTempTestimonialData([]);
				setTempPressData([]);
				if (idAgent !== 0) {
					fetchData(idWebsite, idAgent);
				}
				else {
					setIsAgentModal(true);
				}
			},
			close: () => setIsAgentModal(false)
		};
	});

	useEffect(() => {
		if (!isAgentModal) {
			setAgentData(initValues);
		}
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [isAgentModal]);

	const fetchData = async (idWebsite: any, idAgent: any) => {
		const requestPayload = {
			IdWebsite: parseInt(idWebsite),
			IdAgent: idAgent
		};

		const response = await fetch(
			"/api/agentmanager/getAgent",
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
				agentData = responseBE?.data;

			const testimonialsData = agentData?.testimonials !== null ? agentData?.testimonials : [];
			const pressData = agentData?.pressReleases !== null ? agentData?.pressReleases : [];

			if (testimonialsData.length) {
				for (let index = 0; index < testimonialsData.length; index++) {
					const testimonalArrayList = {
						id: Math.ceil(Math.random() * 1000),
						name: testimonialsData[index].Name,
						datePublished: testimonialsData[index].DatePublished,
						calendarDate: testimonialsData[index].DatePublished.split("T")[0],
						content: testimonialsData[index].Content
					};
					tempTestimonialData.push(testimonalArrayList);
				}
			}
			
			setTempTestimonialData(tempTestimonialData);

			if (pressData.length) {
				for (let index = 0; index < pressData.length; index++) {
					const pressArrayList = {
						id: Math.ceil(Math.random() * 1000),
						title: pressData[index].Title,
						imageThumbnail: pressData[index].ImageThumbnail,
						source: pressData[index].Source,
						datePublished: pressData[index].DatePublished,
						calendarDate: pressData[index].DatePublished.split("T")[0],
						articleUrl: pressData[index].ArticleUrl,
						content: pressData[index].Content
					};
					tempPressData.push(pressArrayList);
				}
			}

			setTempPressData(tempPressData);

			passAgentDataToModal(idWebsite, agentData);

		}
		else {
			console.error("Failed to get agent data");
		}      
	};

	const passAgentDataToModal = async (idWebsite: any, agentData: any) => {
		const idOffice = agentData.mlsLink !== null ? agentData.mlsLink[0].officeId : "";

		const requestPayload = {
			IdWebsite: parseInt(idWebsite),
			IdOffice: idOffice
		};

		const response = await fetch(
			"/api/officemanager/getOffice",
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
				officeData = responseBE?.data;

			const city = officeData?.office?.city ?? "",
				state = officeData?.office?.state ? ", " + officeData.office.state : "",
				zip = officeData?.office?.zip ? " " + officeData.office.zip : "";
			const addressWithZip = city + state + zip;

			setAgentData((prevValues: any)  => {
				return {
					...prevValues,
					isFeaturedAgent: agentData.featured,
					agentStatus: agentData.active,
					firstName: agentData.firstName || "",
					lastName: agentData.lastName || "",
					businessTitle: agentData.agentTitle || "",
					// Contact
					agentPrimaryPhone: agentData.contactInfo?.PrimaryPhone || "",
					agentPrimaryPhoneType: agentData.contactInfo?.PrimaryPhoneType,
					agentSecondaryPhone: agentData.contactInfo?.SecondaryPhone || "",
					agentSecondaryPhoneType: agentData.contactInfo?.SecondaryPhoneType,
					agentEmail: agentData.contactInfo?.PrimaryEmail || "",
					// Address
					officeId: officeData?.office?.mlsOfficeId || "",
					officeName: officeData?.office?.name || "",
					streetAddress: officeData?.office?.address || "",
					cityStateZip: addressWithZip,
					// MLS Link
					mlsName: agentData?.mlsLink !== null ? agentData?.mlsLink[0]?.mlsName : "",
					idAgent: agentData?.mlsLink !== null ? agentData?.mlsLink[0]?.agentId : 0,
					idMls: agentData?.mlsLink !== null ? agentData?.mlsLink[0]?.idMls : 0,
					// About
					biography: agentData.agentProfile || "",
					agentPhoto: agentData.profilePhoto || "",
					// Social Media
					facebookUrl: agentData.socialMedia?.Facebook || "",
					twitterUrl: agentData.socialMedia?.Twitter || "",
					pinterestUrl: agentData.socialMedia?.Pinterest || "",
					linkedInURL: agentData.socialMedia?.LinkedIn || "",
					instagramURL: agentData.socialMedia?.Instagram || "",
					youTubeURL: agentData.socialMedia?.Youtube || "",
					// Last Updated
					updatedDate: agentData?.meta ? formatDateTime(agentData?.meta?.updated?.date) : "",
					updatedBy: agentData?.meta?.updated?.name || "",
					updatedEmail: agentData?.meta?.updated?.email || "",
					// Testimonial
					testimonials: tempTestimonialData,
					// Press
					pressReleases: tempPressData
				};
			});

			setIsAgentModal(true);
		}
	};

	const handleInputChange = (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
		const target = e.target;
		const {
			name, value
		} = target;

		if (target instanceof HTMLInputElement && target.type === "file") {
			console.log("[upload] handleInputChange fired for file input:", name, "files:", target.files?.length);
			handleUploadImage(target);
		}
		else if (target instanceof HTMLInputElement && target.type === "checkbox") {
			setAgentData((prevValues: any) => {
				return {
					...prevValues,
					[name]: target.checked 
				};
			});
		}
		else {
			setAgentData((prevValues: any) => {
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

	const handleUploadImage = async (fileInput: HTMLInputElement) => {
		const supportedImageFileTypes = [ "image/jpeg", "image/gif", "image/png", "image/bmp", "image/svg+xml" ];
		const stateKey = fileInput.name || fileInput.id;
		const files = fileInput.files;
		console.log("[upload] handleUploadImage — stateKey:", stateKey, "files:", files?.length, "file[0].type:", files?.[0]?.type);
		if (!files || files.length === 0) {
			console.log("[upload] no files — aborting");
			return;
		}

		try {
			console.log("[upload] calling addFiles...");
			const response = await addFiles(Array.from(files), supportedImageFileTypes);
			console.log("[upload] addFiles returned:", response);

			if (!response) {
				store.dispatch(pushNotification({
					title: "Image Error",
					message: "Unsupported Image Type is used.",
					type: "danger"
				}));
			}
			else if (response.success) {
				setAgentData((prevValues: any)  => {
					return {
						...prevValues,
						[stateKey]: response.data[0].Url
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
					title: response.title,
					message: response.text,
					type: "danger"
				}));
			}
		}
		catch (error) {
			console.error("Error in File Uploading", error);
		}
	};

	const validateAgentForm = () => {
		const requiredFields = [ "firstName", "lastName", "agentPrimaryPhone", "agentEmail", "officeName" ],
			phoneNumber = [ "agentPrimaryPhone", "agentSecondaryPhone" ],
			emailValidation = [ "agentEmail" ],
			urlValidation = [ "facebookUrl", "twitterUrl", "pinterestUrl", "linkedInURL", "instagramURL", "youTubeURL" ];

		const validationResults = formValidation(agentData, requiredFields, phoneNumber, emailValidation, urlValidation);

		setErrors(validationResults.errorField);

		return validationResults.isValid;
	};

	const handleRemoveLogo = (imageId: any) => {
		setAgentData((prevValues: any)  => {
			return {
				...prevValues,
				[imageId]: ""
			};
		});
	};

	const handleAddressChange = (data: any) => {
		setAgentData((prev: any) => {
			return {
				...prev,
				officeId: data.officeId,
				officeName: data.officeName,
				streetAddress: data.streetAddress,
				cityStateZip: data.cityStateZip
			};
		});

		if (data.officeName) {
			setErrors((prevValues: any) => {
				return {
					...prevValues,
					officeName: "" 
				};
			});
		}
	};

	const handlePhoneType = (type: string, data: any) => {
		if (type === "primary") {
			setAgentData((prev: any) => {
				return {
					...prev,
					agentPrimaryPhoneType: data.agentPrimaryPhoneType
				};
			});
		}

		if (type === "secondary") {
			setAgentData((prev: any) => {
				return {
					...prev,
					agentSecondaryPhoneType: data.agentSecondaryPhoneType
				};
			});
		}
	};

	const handleTestimonialTabUpdate = (newData: any, action: string) => {
		if (action === "add") {
			const index = tempTestimonialData.findIndex((item: any) => item.id === newData.id);

			if (index !== -1) {
				tempTestimonialData[index] = {
					...tempTestimonialData[index], ...newData 
				};
			} 
			else {
				tempTestimonialData.push(newData);
			}

			setTempTestimonialData(tempTestimonialData);

			setAgentData((prev: any) => {
				return {
					...prev,
					testimonials: tempTestimonialData
				};
			});
		}
		else {
			const index = tempTestimonialData.findIndex((item: any) => item.id === newData);

			if (index !== -1) {
				tempTestimonialData.splice(index, 1);
			}

			setTempTestimonialData(tempTestimonialData);

			setAgentData((prev: any) => {
				return {
					...prev,
					testimonials: tempTestimonialData
				};
			});
		}
	};

	const handlePressTabUpdate = (newData: any, action: string) => {
		if (action === "add") {
			const index = tempPressData.findIndex((item: any) => item.id === newData.id);

			if (index !== -1) {
				tempPressData[index] = {
					...tempPressData[index], ...newData 
				};
			} 
			else {
				tempPressData.push(newData);
			}

			setTempPressData(tempPressData);

			setAgentData((prev: any) => {
				return {
					...prev,
					pressReleases: tempPressData
				};
			});
		}
		else {
			const index = tempPressData.findIndex((item: any) => item.id === newData);

			if (index !== -1) {
				tempPressData.splice(index, 1);
			}

			setTempPressData(tempPressData);

			setAgentData((prev: any) => {
				return {
					...prev,
					pressReleases: tempPressData
				};
			});
		}
	};

	const handleSaveAgent = async (e: any) => {
		e.preventDefault();

		const isValid = validateAgentForm();

		if (isValid) {
			setLoaderIcon(true);

			const agentData = prepareToSave();

			const requestPayload = {
				idWebsite: idWebsite,
				idAgent: idAgent,
				dataToSend: agentData
			};

			if (idAgent === 0) {
				const response = await fetch(
					"/api/agentmanager/createAgent",
					{
						method: "POST",
						headers: {
							"Content-Type": "application/json"
						},
						body: JSON.stringify(requestPayload)
					});

				if (response.ok) {
					const responseBE = await response.json(),
						result = responseBE.data;

					getRealTimeDataSyncStatus(result, "Agent Created Successfully");
				}
				else {
					setLoaderIcon(false);
					console.error("Failed to Create Agent");
				}
			}
			else {
				const response = await fetch(
					"/api/agentmanager/updateAgent",
					{
						method: "PUT",
						headers: {
							"Content-Type": "application/json"
						},
						body: JSON.stringify(requestPayload)
					});

				if (response.ok) {
					const responseBE = await response.json(),
						result = responseBE.data;

					getRealTimeDataSyncStatus(result, "Agent Updated Successfully");
				}
				else {
					setLoaderIcon(false);
					console.error("Failed to Update Agent");
				}
			}
		}
		else {
			setActiveTab("profile");
		}
	};

	const getRealTimeDataSyncStatus = async function (result: any, promptMsg: string) {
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
						setIsAgentModal(false);
						onAgentUpdate();

						setAgentData({});
						setTempTestimonialData([]);
						setTempPressData([]);

						store.dispatch(pushNotification({
							title: "Success",
							message: promptMsg,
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

	const prepareToSave = () => {
		const agentStatus = idAgent !== 0 ? agentData.agentStatus : true;
		let mlsLink = {};
		if (idAgent === 0) {
			mlsLink = {
				idWebsite: idWebsite,
				idMls: 0,
				mlsName: "None",
				officeId: agentData.officeId
			};
		}
		else {
			mlsLink = {
				idWebsite: idWebsite,
				agentId: agentData.idAgent,
				idMls: agentData.idMls,
				mlsName: agentData.mlsName,
				officeId: agentData.officeId
			};
		}

		const testimonialsList = agentData.testimonials;
		const pressList = agentData.pressReleases;

		testimonialsList.forEach(function (data: any) {
			delete data.id;
			delete data.calendarDate;
		});

		pressList.forEach(function (data: any) {
			delete data.id;
			delete data.calendarDate;
		});

		const dataToSend = {
			firstName: agentData.firstName,
			lastName: agentData.lastName,
			agentTitle: agentData.businessTitle,
			agentProfile: agentData.biography,
			profilePhoto: agentData.agentPhoto,
			contactInfo: {
				primaryEmail: agentData.agentEmail,
				primaryPhone: agentData.agentPrimaryPhone,
				primaryPhoneType: agentData?.agentPrimaryPhoneType?.toLowerCase() ?? "",
				secondaryPhone: agentData.agentSecondaryPhone,
				secondaryPhoneType: agentData?.agentSecondaryPhoneType?.toLowerCase() ?? ""
			},
			socialMedia: {
				facebook: agentData.facebookUrl,
				twitter: agentData.twitterUrl,
				linkedIn: agentData.linkedInURL,
				instagram: agentData.instagramURL,
				youtube: agentData.youTubeURL,
				pinterest: agentData.pinterestUrl
			},
			featured: agentData.isFeaturedAgent,
			active: agentStatus,
			mlsLink: [mlsLink],
			meta: lastUpdatedInfo,
			testimonials: testimonialsList,
			pressReleases: pressList
		};

		return dataToSend;
	};

	const handleAgentModalClose = () => {
		setAgentData({});
		setTempTestimonialData([]);
		setTempPressData([]);
	};

	return (
		<>
			<Modal
				isDismissable={false}
				isKeyboardDismissDisabled={true}
				isOpen={isAgentModal}
				onOpenChange={setIsAgentModal}
				onClose={handleAgentModalClose}
				className="absolute top-[30px] rounded w-[722px] max-w-[722px] my-0 sm:my-0"
				classNames={{
					closeButton:"text-[#000000] font-bold text-[20px] opacity-30 hover:bg-transparent hover:text-[#000000] hover:opacity-75"
				}}
			>
				<ModalContent>
					{() => (
						<>
							<form 
								onSubmit={handleSaveAgent}
							>
								<ModalHeader className="flex flex-col justify-center gap-1 bg-[#e7e7e8] text-sm font-bold h-[45px] text-[#5f5f5f] uppercase px-[10px] py-[13px]">
									<>
										<span className=""><FontAwesomeIcon icon={faUser} className="mr-[5px]" />
											{ idAgent !== 0 ? "Edit Agent" : "Add Agent" }
										</span>
									</>
								</ModalHeader>
								
								<ModalBody className="bg-[#f9f9f9] px-0 py-0 pb-[4px]">
									<div className="flex w-full flex-col">
										<Tabs
											selectedKey={activeTab}
											onSelectionChange={key => setActiveTab(key as string)}
											aria-label="Add Agent"
											fullWidth
											radius="none"
											disableAnimation={false}
											classNames={modalTabStyles}
										>
											<Tab key="profile" title="Profile" className="">
												<Card className="bg-[#f9f9f9] rounded-none shadow-none ">
													<CardBody>
														<ProfileTab
															idWebsite={idWebsite}
															idAgent={idAgent}
															data={agentData}
															errors={errors}
															onInputChange={handleInputChange}
															onRemoveLogo={(imageId: string) => handleRemoveLogo(imageId)}
															onAddressUpdate={(addressData: any) => handleAddressChange(addressData)}
															onPhoneTypeChange={handlePhoneType}
														/>
													</CardBody>
												</Card>
											</Tab>
											<Tab key="testimonials" title="Testimonials">
												<Card className="bg-[#f9f9f9] rounded-none shadow-none">
													<CardBody>
														<TestimonialsTab
															testimonialData={agentData?.testimonials}
															onTestimonialUpdate={handleTestimonialTabUpdate}
														/>
													</CardBody>
												</Card>
											</Tab>
											<Tab key="press" title="Press">
												<Card className="bg-[#f9f9f9] rounded-none shadow-none">
													<CardBody>
														<PressTab
															pressData={agentData?.pressReleases}
															onPressUpdate={handlePressTabUpdate}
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

AddAgentModal.displayName = "AddAgentModal";

export default AddAgentModal;
