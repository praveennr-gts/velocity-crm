"use client";

import React, {
	useState, ChangeEvent, FormEvent, forwardRef, useImperativeHandle
} from "react";
import {
	ModalContent, ModalBody, DatePicker
} from "@nextui-org/react";
import {
	parseDate, getLocalTimeZone, today
} from "@internationalized/date";

import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faQuoteLeft } from "@fortawesome/free-solid-svg-icons";

import { getUtcDateTime } from "@/src/utils/client-side";
import {
	AppModal, ModalHeaderBar, ModalSaveFooter, MODAL_INPUT, MODAL_TEXTAREA
} from "@/components/ui/modal";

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

	const handleSubmitTestimonial = (e: FormEvent) => {
		e.preventDefault();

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
			<AppModal
				isDismissable={false}
				isKeyboardDismissDisabled={true}
				isOpen={isTestimonialModalOpen}
				onOpenChange={setTestimonialModalOpen}
				onClose={handleModalClose}
				baseClassName="w-[500px] max-w-[500px]"
			>
				<ModalContent>
					{() => (
						<>
							<form
								id="addTestimonialForm"
								onSubmit={handleSubmitTestimonial}
								className="flex flex-col min-h-0 flex-1 overflow-hidden"
							>
								<ModalHeaderBar
									icon={<FontAwesomeIcon icon={faQuoteLeft} />}
									title={addFormData.id ? "Edit Testimonial" : "Add Testimonial"}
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
													value={addFormData.title}
													onChange={handleChange}
													className={MODAL_INPUT}
												/>
											</div>
											{ errors.title && <p className="text-red-500 text-[10px]">{errors.title}</p> }
										</div>
										<div className="col-span-12 lg:col-span-6">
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
											<label htmlFor="testimonials" className="text-[#58585a] mt-[10px] mb-[10px] text-[11px] inline-block">* Testimonial</label>
											<div className="flex">
												<textarea
													id="testimonial"
													name="testimonial"
													rows={2}
													cols={10}
													value={addFormData?.testimonial}
													onChange={handleChange}
													className={MODAL_TEXTAREA}
												/>
											</div>
											{ errors.testimonial && <p className="text-red-500 text-[10px]">{errors.testimonial}</p> }
										</div>
									</div>
								</ModalBody>

								<ModalSaveFooter formId="addTestimonialForm" label="Save" />
							</form>
						</>
					)}
				</ModalContent>
			</AppModal>
		</>
	);
});

AddTestimonialModal.displayName = "AddTestimonialModal";

export default AddTestimonialModal;
