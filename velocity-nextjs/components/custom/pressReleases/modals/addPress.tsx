"use client";

import React, { 
	useState, ChangeEvent, forwardRef, useImperativeHandle
} from "react";
import { useAppStore } from "@/store/hooks";
import {
	Modal, ModalContent, ModalHeader, ModalBody, ModalFooter, Button, DatePicker, Input
} from "@nextui-org/react";
import {
	parseDate, getLocalTimeZone, today
	// type DateValue
} from "@internationalized/date";

import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
	faFolderOpen, faQuoteLeft 
} from "@fortawesome/free-solid-svg-icons";
import { pushNotification } from "@/store/slices/NotificationsModule";
import {
	addFiles, getUtcDateTime 
} from "@/src/utils/client-side";

export type AddPressModalRefHandle = {
	open: (_data: any) => void;
	close: () => void;
};

type ModalProps = {
	onAddPress: (_data: any) => void;
};

const AddPressModal = forwardRef < AddPressModalRefHandle, ModalProps > (({ onAddPress }, ref) => {

	const store = useAppStore();

	const [isPressModalOpen, setPressModalOpen] = useState(false);
	const [pressFormData, setPressFormData] = useState<any | null>({
		id: 0,
		title: "",
		imageThumbnail: "",
		source: "",
		datePublished: "",
		articleUrl: "",
		content: "",
		calendarDate: ""
	});
	const [errors, setErrors] = useState<any | null>({});

	useImperativeHandle(ref, () => {
		return {
			open: (data: any) => {
				if (data) {
					setPressFormData((prev: any) => {
						return {
							...prev,
							id: data.id,
							title: data.title,
							imageThumbnail: data?.imageThumbnail,
							source: data.source,
							datePublished: data.datePublished,
							articleUrl: data.articleUrl,
							content: data.content,
							calendarDate: data.datePublished.split("T")[0]
						};
					});
				}

				setPressModalOpen(true);
			},
			close: () => setPressModalOpen(false)
		};
	});

	let now = today(getLocalTimeZone());
	const dateFormatter = new Intl.DateTimeFormat("en-US", {
		month: "2-digit",
		day: "2-digit",
		year: "numeric"
	});

	const handleChange = (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
		const {
			name, value 
		} = e.target;

		setPressFormData((prevData: any) => {
			return {
				...prevData, [name]: value 
			};
		});

		if (value) {
			setErrors((prevData: any) => {
				return {
					...prevData, [name]: "" 
				};
			});
		}
	};
    
	const handleUploadImage = async () => {
		const supportedImageFileTypes = [ "image/jpeg", "image/gif", "image/png", "image/bmp", "image/svg+xml" ];
		const fileInput = document.getElementById("fileInput") as HTMLInputElement;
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
				setPressFormData((prevValues: any)  => {
					return {
						...prevValues,
						imageThumbnail: response.data[0].Url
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

	const validate = (data: any) => {
		let newErrors: Record<string, any> = {} ;
		const requiredFields = ["title", "source", "datePublished", "articleUrl", "content"];

		requiredFields.forEach((field) => {
			if(!data[field]) {
				newErrors[field] = "This is required";
			}
		});

		return newErrors;
	};

	const handleSubmitPress = () => {

		const newErrors = validate(pressFormData);
		setErrors(newErrors);

		if (Object.keys(newErrors).length === 0) {
			const pressId = pressFormData.id ? pressFormData.id : Math.ceil(Math.random() * 1000);

			const data = {
				id: pressId,
				title: pressFormData.title,
				imageThumbnail: pressFormData.imageThumbnail || "",
				source: pressFormData.source,
				datePublished: pressFormData.datePublished,
				articleUrl: pressFormData.articleUrl,
				content: pressFormData.content
			};

			onAddPress(data);

			setPressModalOpen(false);

			setPressFormData({});

		}
	};

	const publishedDateHandler = (value: any) => {
		const selectedDate = value.month + "/" + value.day + "/" + value.year;
		const publishDateFormatted = dateFormatter.format(new Date(selectedDate));
		const publishDate: string = new Date(publishDateFormatted).toLocaleDateString("fr-CA");

		setPressFormData((prevValues: any) => {
			return {
				...prevValues,
				datePublished: getUtcDateTime(publishDate),
				calendarDate: publishDate
			};
		});

		setErrors((prevData: any) => {
			return {
				...prevData, datePublished: "" 
			};
		});
	};

	const handleModalClose = () => {
		setPressFormData({});
		setErrors({});
		setPressModalOpen(false);
	};

	return (
		<>
			<Modal
				isDismissable={false}
				isKeyboardDismissDisabled={true}
				isOpen={isPressModalOpen}
				onOpenChange={setPressModalOpen}
				onClose={handleModalClose}
				className="absolute top-0 rounded w-[500px] max-w-[500px]"
				classNames={{
					closeButton:"text-[#000000] font-bold text-[20px] opacity-30 hover:bg-transparent hover:text-[#000000] hover:opacity-75"
				}}
			>
				<ModalContent>
					{() => (
						<>
							<form>
								<ModalHeader className="flex flex-col justify-center gap-1 bg-[#e7e7e8] text-sm font-bold h-[45px] px-[10px] py-[13px]">
									<>
										<div className="text-[#5f5f5f] uppercase">
											<FontAwesomeIcon icon={faQuoteLeft} style={{
												fontSize: "18px", marginRight: "5px"
											}} /> 
											{ pressFormData.id ? "Edit Press" : "Add Press" }
										</div>
									</>
								</ModalHeader>
						
								<ModalBody className="bg-[#f9f9f9] pt-[10px] px-[5px] ">
									<div className="px-[15px]">
										<div className="grid grid-cols-12">
											<div className="col-span-12 lg:col-span-6 pl-0">
												<label className="text-[#58585a] mt-[10px] mb-[10px] text-[11px] inline-block">* Title</label>
												<div className="flex">
													<input 
														type="text"
														id="title"
														name="title"
														value={pressFormData.title}
														onChange={handleChange}
														className="bg-[#fff] flex-grow rounded-sm text-[#858585] text-xs border border-[#d7d7d7] focus:outline-[#68a6ce] inline-block leading-9 pl-[5px]" 
													/>
												</div>
												{ errors.title && <p className="text-red-500 text-[10px]">{errors.title}</p> }
											</div>

											<div className="col-span-12 lg:col-span-6 pl-6">
												<label className="text-[#58585a] mt-[10px] mb-[10px] text-[11px] inline-block">Upload Image</label>
												<div className="flex">
													<label className="w-full">
														<Input
															id="fileInput"
															className="js-select-image hidden"
															multiple
															name="file"
															type="file"
															onChange={handleUploadImage}
														/>
														<Input
															type="text"
															id="name"
															name="name"
															placeholder="Browse"
															value={pressFormData.imageThumbnail}
															onChange={handleUploadImage}
															endContent={<FontAwesomeIcon icon={faFolderOpen} style={{
																fontSize: "14px", color: "#d7d7d7", fontWeight: "400", cursor: "pointer"
															}}/>}
															classNames={{
																input: [
																	"bg-[#fff]",
																	"rounded-none",
																	"text-[#b2b2b2]",
																	"group-data-[has-value=true]:text-[#b2b2b2]",
																	"font-normal",
																	"text-[11px]",
																	"placeholder:text-[#b2b2b2]",
																	"placeholder:font-normal",
																	"placeholder:text-[11px]",
																	"data-[focus=true]:bg-[#fff]",
																	"cursor-not-allowed"
																],
																inputWrapper: [
																	"h-[37px]",
																	"text-[#b2b2b2]",
																	"border-[#d7d7d7]",
																	"bg-[#fff]",
																	"hover:bg-[#fff]",
																	"data-[focus=true]:bg-[#fff]",
																	"group-data-[focus=true]:bg-[#fff]",
																	"data-[hover=true]:bg-[#fff]",
																	"rounded-sm",
																	"border border-solid",
																	"px-2"
																]
															}}
															readOnly
														/>
													</label>
												</div>
											</div>

											<div className="col-span-12 lg:col-span-6 pl-0">
												<label className="text-[#58585a] mt-[10px] mb-[10px] text-[11px] inline-block">* Source</label>
												<div className="flex">
													<input 
														type="text"
														id="source"
														name="source"
														value={pressFormData.source}
														onChange={handleChange}
														className="bg-[#fff] flex-grow rounded-sm text-[#858585] text-xs border border-[#d7d7d7] focus:outline-[#68a6ce] inline-block leading-9 pl-[5px]" 
													/>
												</div>
												{ errors.source && <p className="text-red-500 text-[10px]">{errors.source}</p> }
											</div>

											<div className="col-span-12 lg:col-span-6 pl-6">
												<label className="text-[#58585a] mt-[10px] mb-[10px] text-[11px] inline-block">* Date</label>
												<div className="flex">
													<DatePicker
														name="datePublished"
														size="sm"
														radius="none"
														aria-label="Date Created"
														value={pressFormData.calendarDate ? parseDate(pressFormData.calendarDate) as any : null}
														onChange={publishedDateHandler}
														dateInputClassNames={{
															base: "bg-[#ffffff] border border-solid border-[#d7d7d7] rounded-sm h-[36px] p-0",
															inputWrapper: [
																"hover:bg-[#ffffff]"
															],
															innerWrapper: "text-[10px] text-[#666] gap-x-0"
														}}
														className="bg-[#ffffff]"
														calendarProps={{
															nextButtonProps: {
																variant: "bordered"
															},
															prevButtonProps: {
																variant: "bordered"
															}
														}}
														CalendarBottomContent={
															<div
																className="font-semibold text-[#5f5f5f] text-center h-[28px] cursor-pointer mb-[5px]"
																onClick={() => publishedDateHandler(now)}>Today
															</div>
														}
													/>
												</div>
												{ errors.datePublished && <p className="text-red-500 text-[10px]">{errors.datePublished}</p> }
											</div>

											<div className="col-span-12">
												<label className="text-[#58585a] mt-[10px] mb-[10px] text-[11px] inline-block">* Article URL</label>
												<div className="flex">
													<input 
														type="text"
														id="articleUrl"
														name="articleUrl"
														value={pressFormData.articleUrl}
														onChange={handleChange}
														className="bg-[#fff] flex-grow rounded-sm text-[#858585] text-xs border border-[#d7d7d7] focus:outline-[#68a6ce] inline-block leading-9 pl-[5px]" 
													/>
												</div>
												{ errors.articleUrl && <p className="text-red-500 text-[10px]">{errors.articleUrl}</p> }
											</div>

											<div className="col-span-12">
												<label htmlFor="description" className="text-[#58585a] mt-[10px] mb-[10px] text-[11px] inline-block">* Description</label>
												<div className="flex">
													<textarea
														id="content"
														name="content"
														rows={4}
														cols={10}
														value={pressFormData?.content}
														onChange={handleChange}
														className="bg-[#fff] flex-grow rounded-sm text-[#858585] text-xs border border-[#d7d7d7] focus:outline-[#68a6ce] inline-block leading-6 pl-1 resize-none" 
													/>
												</div>
												{ errors.content && <p className="text-red-500 text-[10px]">{errors.content}</p> }
											</div>
										</div>
									</div>
								</ModalBody>

								<ModalFooter className="flex justify-center bg-[#ccc] h-11 py-2.5">
									<Button 
										type="button"
										onClick={handleSubmitPress}
										className="rounded-sm bg-[#000c5b] hover:bg-[#000c5b] data-[hover=true]:bg-[#000c5b] data-[hover=true]:opacity-100 text-[#ffffff] text-center min-w-[92px] h-[24px] text-[10px] font-semibold uppercase tracking-widest"
									>
                                        Save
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

AddPressModal.displayName = "AddPressModal";

export default AddPressModal;
