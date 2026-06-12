"use client";

import TestimonialsTemplate from "@/components/custom/testimonials/templates/testimonialsTab";

export default function testimonialsRender ({
	testimonialData,
	onTestimonialUpdate
}: {
    testimonialData: any
	onTestimonialUpdate: (_newdata: any, _action: string) => void
}) {

	return (
		<section>
			<TestimonialsTemplate
				testimonialData={testimonialData}
				onTestimonialUpdate={onTestimonialUpdate}
			/>
		</section>
	);
}
