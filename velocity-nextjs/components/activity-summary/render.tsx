"use client";

import Container from "./templates/container";
import ActivityIcon from "./templates/activityIcon";
import Title from "./templates/title";

const ActivitySummary = (
	props: {
		data: any[];
	}
) => {

	const {
		data
	} = props;

	return (
		<>
			<section className="flex flex-col lg:flex-row items-center lg:items-start justify-between">
				{
					data?.map((item: any, index: any) => (
						<Container key={index}>
							<ActivityIcon
								activityIcon={item.activityIcon}
								bgColor={item.bgColor}
							/>
							<Title 
								title={item.title}
								count={item.count}
							/>
						</Container>
					))
				}
			</section>
		</>
	);
};

export default ActivitySummary;
