"use client";

import React, {
	useState, ChangeEvent, FormEvent, forwardRef, useImperativeHandle
} from "react";
import { useAppStore } from "@/store/hooks";
import {
	ModalContent, ModalBody, DatePicker, Input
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
import {
	AppModal, ModalHeaderBar, ModalSaveFooter, MODAL_INPUT, MODAL_TEXTAREA
} from "@/components/ui/modal";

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

	const handleSubmitPress = (e: FormEvent) => {
		e.preventDefault();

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
			<AppModal
				isDismissable={false}
				isKeyboardDismissDisabled={true}
				isOpen={isPressModalOpen}
				onOpenChange={setPressModalOpen}
				onClose={handleModalClose}
				baseClassName="w-[500px] max-w-[500px]"
			>
				<ModalContent>
					{() => (
						<>
							<form
								id="addPressForm"
								onSubmit={handleSubmitPress}
								className="flex flex-col min-h-0 flex-1 overflow-hidden"
							>
								<ModalHeaderBar
									icon={<FontAwesomeIcon icon={faQuoteLeft} />}
									title={pressFormData.id ? "Edit Press" : "Add Press"}
									onClose={handleModalClose}
								/>

								<ModalBody className="bg-[var(--modal-body)] px-6 py-5 min-h-0 flex-1 overflow-y-auto">
									<div className="grid grid-cols-12 gap-x-4">
										<div className="col-span-12 lg:col-span-6">
											<label className="text-[#58585a] mt-[10px] mb-[10px] text-[11px] inline-block">* Title</label>
											<div className="flex">
												<input
													type="text"
													id="title"
													name="title"
													value={pressFormData.title}
													onChange={handleChange}
													className={MODAL_INPUT}
												/>
											</div>
											{ errors.title && <p className="text-red-500 text-[10px]">{errors.title}</p> }
										</div>

										<div className="col-span-12 lg:col-span-6">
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
															fontSize: "14px", color: "#b2b2b2", fontWeight: "400", cursor: "pointer"
														}}/>}
														classNames={{
															input: [
																"bg-[#fff]",
																"rounded-[6px]",
																"text-[var(--text-input)]",
																"group-data-[has-value=true]:text-[var(--text-input)]",
																"font-normal",
																"text-[13px]",
																"placeholder:text-[var(--placeholder)]",
																"placeholder:font-normal",
																"placeholder:text-[13px]",
																"data-[focus=true]:bg-[#fff]",
																"cursor-not-allowed"
															],
															inputWrapper: [
																"h-[38px]",
																"min-h-[38px]",
																"text-[var(--text-input)]",
																"border-[var(--border)]",
																"bg-[#fff]",
																"hover:bg-[#fff]",
																"data-[focus=true]:bg-[#fff]",
																"data-[focus=true]:border-[var(--primary)]",
																"group-data-[focus=true]:bg-[#fff]",
																"data-[hover=true]:bg-[#fff]",
																"data-[hover=true]:border-[var(--border)]",
																"rounded-[6px]",
																"border border-solid",
																"px-2"
															]
														}}
														readOnly
													/>
												</label>
											</div>
										</div>

										<div className="col-span-12 lg:col-span-6">
											<label className="text-[#58585a] mt-[10px] mb-[10px] text-[11px] inline-block">* Source</label>
											<div className="flex">
												<input
													type="text"
													id="source"
													name="source"
													value={pressFormData.source}
													onChange={handleChange}
													className={MODAL_INPUT}
												/>
											</div>
											{ errors.source && <p className="text-red-500 text-[10px]">{errors.source}</p> }
										</div>

										<div className="col-span-12 lg:col-span-6">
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
														base: "bg-[#ffffff] border border-solid border-[var(--border)] rounded-[6px] h-[38px] p-0",
														inputWrapper: [
															"hover:bg-[#ffffff]"
														],
														innerWrapper: "text-[13px] text-[var(--text-input)] gap-x-0"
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
													className={MODAL_INPUT}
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
													className={MODAL_TEXTAREA}
												/>
											</div>
											{ errors.content && <p className="text-red-500 text-[10px]">{errors.content}</p> }
										</div>
									</div>
								</ModalBody>

								<ModalSaveFooter formId="addPressForm" label="Save" />
							</form>
						</>
					)}
				</ModalContent>
			</AppModal>
		</>
	);
});

AddPressModal.displayName = "AddPressModal";

export default AddPressModal;
