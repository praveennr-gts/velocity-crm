export const DashboardBoxesData: Array<{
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
