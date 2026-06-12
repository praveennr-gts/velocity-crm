"use client";

import { useSession } from "next-auth/react";
import { Image } from "@nextui-org/image";

import Container from "./templates/container";
import Title from "./templates/title";
import Description from "./templates/description";
import Features from "./templates/features";
import ButtonRender from "./templates/button";
import BWSDashboard from "../bws-dashboard/render";

const DashboardBoxes = (
	props: {
		isBrokerWebsiteEnabled: boolean
	}
) => {

	const {
		data: session, 
		status
	} = useSession();

	const {
		isBrokerWebsiteEnabled
	} = props;

	if (status === "loading" || !session) {
		return null;
	}

	const data: Array<{
		title: string;
		type: "agent-profile" | "agent-website" | "property-website" | "velocity-crm";
		description: string;
		features: string[];
		permission?: string;
		button: string;
	}> = [
		{
			title: "Agent Profile",
			type: "agent-profile",
			description: "Access tools to easily update your Agent Profile and get better exposure on CityHomes.com",
			features: [
				"Agent Photo",
				"Contact Information",
				"Bio",
				"Top of Agent Directory",
				"Listings Displayed",
				"Profile Page Link"
			],
			button: "Update"
		},
		{
			title: "Agent Website",
			type: "agent-website",
			description: "Your own Agent Website created instantly, including technology, data and content from CityHomes.com",
			features: [
				"Custom Domain",
				"All Leads Go to You",
				"Active & Sold Listings",
				"Building Media",
				"Neighborhood Video",
				"Design Flexibility"
			],
			permission: "website-design-studio",
			button: "Create Website"
		},
		{
			title: "Property Website",
			type: "property-website",
			description: "Impress sellers of your exclusive listings with an instantly created Property Website",
			features: [
				"Custom Domain",
				"All Leads Go to You",
				"Created in Minutes",
				"Multiple Designs",
				"User-Friendly",
				"Focus on Your Listing"
			],
			button: "Create Website"
		},
		{
			title: "Velocity CRM",
			type: "velocity-crm",
			description: "CRM & Marketing tools to increase productivity, accelerate sales and generate more revenue",
			features: [
				"Contact Management",
				"Automation",
				"Listing Marketing",
				"Agent Promotion",
				"Drip Campaigns",
				"Never Miss a Follow Up"
			],
			button: "Coming Soon",
			permission: "coming-soon"
		}
	];

	if (status === "authenticated") {
		if (isBrokerWebsiteEnabled) {
			return (
				<BWSDashboard
					isHelpModal={false}
				/>
			);
		}
		else {
			return (
				<>
					<Image
						alt="Velocity"
						className="w-full"
						radius="none"
						sizes="100vw"
						src="https://s3.amazonaws.com/gabriels-velocity.xcelerate-us/assets/Homes.NYC/dashboard-image.png"
					/> 
				
					<section className="p-5 flex flex-col lg:flex-row items-center lg:items-start justify-between ">
						{
							data?.map((item, index) => (
								<Container key={index}>
									<Title title={item.title} type={item.type} />
									<Description description={item.description} />
									<Features features={item.features} type={item.type} />
									<ButtonRender text={item.button} type={item.type} permission={item.permission} />
								</Container>
							))
						}
					</section>
				</>
			);
		}
	}

	return null;
};

export default DashboardBoxes;
