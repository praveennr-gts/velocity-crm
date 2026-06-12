"use client";

import PressTemplate from "@/components/custom/pressReleases/templates/pressTab";

export default function pressRender ({
	pressData,
	onPressUpdate
}: {
    pressData: any
	onPressUpdate: (_newdata: any, _action: string) => void
}) {

	return (
		<section>
			<PressTemplate
				pressData={pressData}
				onPressUpdate={onPressUpdate}
			/>
		</section>
	);
}
