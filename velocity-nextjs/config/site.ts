export type SiteConfig = typeof siteConfig;

export const siteConfig = {
	name: "Velocity",
	description: "Velocity Marketing Suite",
	navItems: [
		{
			label: "Dashboard",
			href: "/dashboard",
			permissionKey: ""
		},
		{
			label: "Contacts",
			href: "/contacts",
			permissionKey: "",
			subMenus: [
				{ label: "List View",      href: "/contacts" },
				{ label: "Grid View",      href: "/contacts?view=grid" },
				{ label: "Active Clients", href: "/contacts?view=active-clients" },
				{ label: "Sync Contacts",  href: "/contacts?view=sync" },
				{ label: "Inbox",          href: "/contacts/inbox" },
				{ label: "Calendar",       href: "/contacts/calendar" }
			]
		},
		{
			label: "Marketing",
			href: "/marketing/social",
			permissionKey: "",
			subMenus: [
				{ label: "Social Media",     href: "/marketing/social" },
				{ label: "Video Production", href: "/marketing/video" },
				{ label: "Email Campaigns",  href: "/marketing/campaigns" }
			]
		},
		{
			label: "Websites",
			href: "#",
			permissionKey: "",
			subMenus: [
				{
					label: "Brokerage Website",
					href: "#",
					id: "brokeragewebsite",
					subMenus: [
						{
							label: "Home Page Designer",
							href: "/brokerwebsite#homepage",
							id: "homepage"
						},
						{
							label: "Media Carousel",
							href: "/brokerwebsite#carousel",
							id: "carousel"
						},
						{
							label: "Website Style",
							href: "/brokerwebsite#style",
							id: "style"
						},
						{
							label: "Page Manager",
							href: "/brokerwebsite#pages",
							id: "pages"
						},
						{
							label: "Settings",
							href: "/brokerwebsite#domain",
							id: "domain"
						}
					]
				},
				{
					label: "Property Websites",
					href: "#",
					id: "propertywebsite",
					subMenus: [
						{
							label: "Create Website",
							href: "#",
							id: ""
						},
						{
							label: "Update Website",
							href: "#",
							id: ""
						}
					]
				}
			]
		},
		{
			label: "Company",
			href: "#",
			hasDropdown: true,
			permissionKey: "website-design-studio",
			subMenus: [
				{
					label: "Brokerage",
					href: "#",
					id: "brokerage",
					subMenus: [
						{
							label: "Settings",
							href: "#",
							id: "settings"
						},
						{
							label: "About Us",
							href: "#",
							id: "aboutus"
						}
					]
				},
				{
					label: "My Listings",
					href: "/mylistingmanager",
					permissionKey: ""
				},
				{
					label: "Agents",
					href: "/agentmanager",
					permissionKey: ""
				},
				{
					label: "Teams",
					href: "/teamsmanager",
					permissionKey: ""
				},
				{
					label: "Offices",
					href: "/officemanager",
					permissionKey: ""
				},
				{
					label: "MLS Integration",
					href: "/mlsintegration",
					permissionKey: ""
				}
			]
		},
		{
			label: "Account",
			href: "#",
			hasDropdown: true,
			permissionKey: "",
			subMenus: [
				{
					label: "My Account",
					href: "#"
				},
				{
					label: "Admin Users",
					href: "#",
					permissionKey: ""
				},
				{
					label: "Payment Method",
					href: "#",
					permissionKey: ""
				},
				{
					label: "Terms and Conditions",
					href: "/Terms-and-Conditions",
					permissionKey: ""
				},
				{
					label: "Log Out",
					href: "#",
					permissionKey: ""
				}
			]
		},
		{
			label: "Help",
			href: "#",
			id: "help",
			permissionKey: "",
			subMenus: [
				{
					label: "Support Services",
					href: "#",
					id: "supportservice",
					subMenus: [
						{
							label: "New Request",
							href: "#",
							id: "createticket"
						},
						{
							label: "Request History",
							href: "/supportservice",
							id: "requesthistory"
						}
					]
				},
				{
					label: "Tooltips",
					href: "#"
				},
				{
					label: "Help Guide",
					href: "#"
				},
				{
					label: "Feedback",
					href: "#"
				}
			]
		}
	],
	links: {}
};
