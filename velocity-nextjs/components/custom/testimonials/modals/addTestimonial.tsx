"use client";

import React, { 
	useState, ChangeEvent, forwardRef, useImperativeHandle
} from "react";
import {
	Modal, ModalContent, ModalHeader, ModalBody, ModalFooter, Button, DatePicker
} from "@nextui-org/react";
import {
	parseDate, getLocalTimeZone, today
} from "@internationalized/date";

import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faQuoteLeft } from "@fortawesome/free-solid-svg-icons";

import { getUtcDateTime } from "@/src/utils/client-side";

export type AddTestimonialModalRefHandle = {
	open: (_data: any) => void;
	close: () => void;
};

type ModalProps = {
	onAddTestimonial: (_data: any) => void;
};

const AddTestimonialModal = forwardRef < AddTestimonialModalRefHandle, ModalProps > (({ onAddTestimonial }, ref) => {

	const [isTestimonialModalOpen, setTestimonialModalOpen] = useState(false);
	const [addFormData, setAddFormData] = useState<any | null>({
		id: 0,
		title: "",
		datePublished: "",
		testimonial: "",
		calendarDate: ""
	});
	const [errors, setErrors] = useState<any | null>({});

	useImperativeHandle(ref, () => {
		return {
			open: (data: any) => {
				if (data) {
					setAddFormData((prev: any) => {
						return {
							...prev,
							id: data.id,
							title: data.name,
							datePublished: data.datePublished,
							testimonial: data.content,
							calendarDate: data.datePublished.split("T")[0]
						};
					});
				}

				setTestimonialModalOpen(true);
			},
			close: () => setTestimonialModalOpen(false)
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

		setAddFormData((prevData: any) => {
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

	const validate = (data: any) => {
		let newErrors: Record<string, any> = {} ;
		const requiredFields = ["title", "datePublished", "testimonial"];

		requiredFields.forEach((field) => {
			if(!data[field]) {
				newErrors[field] = "This is required";
			}
		});

		return newErrors;
	};

	const handleSubmitTestimonial = () => {

		const newErrors = validate(addFormData);
		setErrors(newErrors);

		if (Object.keys(newErrors).length === 0) {
			const testimonialId = addFormData.id ? addFormData.id : Math.ceil(Math.random() * 1000);

			const data = {
				id: testimonialId,
				name: addFormData.title,
				datePublished: addFormData.datePublished,
				content: addFormData.testimonial
			};

			onAddTestimonial(data);

			setTestimonialModalOpen(false);

			setAddFormData({});

		}
	};

	const publishedDateHandler = (value: any) => {
		const selectedDate = value.month + "/" + value.day + "/" + value.year;
		const publishDateFormatted = dateFormatter.format(new Date(selectedDate));
		const publishDate: string = new Date(publishDateFormatted).toLocaleDateString("fr-CA");

		setAddFormData((prevValues: any) => {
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
		setAddFormData({});
		setErrors({});
		setTestimonialModalOpen(false);
	};

	return (
		<>
			<Modal
				isDismissable={false}
				isKeyboardDismissDisabled={true}
				isOpen={isTestimonialModalOpen}
				onOpenChange={setTestimonialModalOpen}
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
											{ addFormData.id ? "Edit Testimonial" : "Add Testimonial" }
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
														value={addFormData.title}
														onChange={handleChange}
														className="bg-[#fff] flex-grow rounded-sm text-[#858585] text-xs border border-[#d7d7d7] focus:outline-[#68a6ce] inline-block leading-9 pl-[5px]" 
													/>
												</div>
												{ errors.title && <p className="text-red-500 text-[10px]">{errors.title}</p> }
											</div>
											<div className="col-span-12 lg:col-span-6 pl-6">
												<label className="text-[#58585a] mt-[10px] mb-[10px] text-[11px] inline-block">* Date Created</label>
												<div className="flex">
													<DatePicker
														name="datePublished"
														size="sm"
														radius="none"
														aria-label="Date Created"
														value={addFormData.calendarDate ? parseDate(addFormData.calendarDate) as any : null}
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
												<label htmlFor="testimonials" className="text-[#58585a] mt-[10px] mb-[10px] text-[11px] inline-block">* Testimonial</label>
												<div className="flex">
													<textarea
														id="testimonial"
														name="testimonial"
														rows={2}
														cols={10}
														value={addFormData?.testimonial}
														onChange={handleChange}
														className="bg-[#fff] flex-grow rounded-sm text-[#858585] text-xs border border-[#d7d7d7] focus:outline-[#68a6ce] inline-block leading-6 pl-1 resize-none" 
													/>
												</div>
												{ errors.testimonial && <p className="text-red-500 text-[10px]">{errors.testimonial}</p> }
											</div>
										</div>
									</div>
								</ModalBody>

								<ModalFooter className="flex justify-center bg-[#ccc] h-11 py-2.5">
									<Button 
										type="button"
										onClick={handleSubmitTestimonial}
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

AddTestimonialModal.displayName = "AddTestimonialModal";

export default AddTestimonialModal;
