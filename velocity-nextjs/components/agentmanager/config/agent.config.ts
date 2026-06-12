export type formFields = {
	id: string,
	label: string
};

export const agentInfo: formFields[] = [
	{
		id: "firstName",
		label: "* First Name"
	},
	{
		id: "lastName",
		label: "* Last Name"
	},
	{
		id: "businessTitle",
		label: "Business Title"
	}
];

export const contactDetails: formFields[] = [
	{
		id: "agentPrimaryPhone",
		label: "* Primary Phone"
	},
	{
		id: "agentSecondaryPhone",
		label: "Secondary Phone"
	},
	{
		id: "agentEmail",
		label: "* Email"
	}
];

export const mlsInfo: formFields[] = [
	{
		id: "mlsName",
		label: "Multiple Listing Service"
	},
	{
		id: "idAgent",
		label: "Agent ID"
	}
];

export const socialMedia: formFields[] = [
	{
		id: "facebookUrl",
		label: "Facebook URL"
	},
	{
		id: "twitterUrl",
		label: "Twitter URL"
	},
	{
		id: "pinterestUrl",
		label: "Pinterest URL"
	},
	{
		id: "linkedInURL",
		label: "LinkedIn URL"
	},
	{
		id: "instagramURL",
		label: "Instagram URL"
	},
	{
		id: "youTubeURL",
		label: "YouTube URL"
	}
];

export const lastUpdatedInfo: formFields[] = [
	{
		id: "updatedDate",
		label: "Updated"
	},
	{
		id: "updatedBy",
		label: "Updated By"
	},
	{
		id: "updatedEmail",
		label: "Email"
	}
];

export const filterByAgents: formFields[] = [
	{
		id: "All Agents",
		label: "All Agents"
	},
	{
		id: "Agent Websites",
		label: "Agent Websites"
	},
	{
		id: "Active Agents",
		label: "Active Agents"
	},
	{
		id: "Inactive Agents",
		label: "Inactive Agents"
	}
];
