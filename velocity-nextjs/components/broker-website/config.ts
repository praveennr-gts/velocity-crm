import type { IconDefinition } from "@fortawesome/fontawesome-svg-core";
import {
	faHome,
	faWindowMaximize,
	faPaintBrush,
	faFile,
	faGear,
	faBars
} from "@fortawesome/free-solid-svg-icons";
import {
	Images, Home, MapPin, Image
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export interface SubTab {
	id: string;
	label: string;
	target: string;
	icon?: LucideIcon;
	/** Optional inline color for the icon when the sub-tab is inactive. When the
	 *  tab is active (purple bg), the icon falls back to white. */
	iconColor?: string;
}

export interface MainTab {
	id: string;
	label: string;
	title: string;
	icon: IconDefinition;
	subTabs: SubTab[];
}

export const adminV4Tabs: MainTab[] = [
	{
		id: "carousel",
		label: "Carousel",
		title: "Homepage Media Carousel",
		icon: faWindowMaximize,
		subTabs: [
			{
				id: "active-media", label: "Active Media", target: "ActiveMedia", icon: Images
			},
			{
				id: "carousel-listings", label: "Listings", target: "listing", icon: Home, iconColor: "#1d4ed8"
			},
			{
				id: "carousel-locations", label: "Locations", target: "neighborhood", icon: MapPin, iconColor: "#15803d"
			},
			{
				id: "carousel-custom", label: "Custom", target: "custom", icon: Image, iconColor: "#92400e"
			}
		]
	},
	{
		id: "navigation-menu",
		label: "Navigation Menu",
		title: "Navigation Menu",
		icon: faBars,
		subTabs: [
			{
				id: "navigation-menu", label: "Navigation Menu", target: "pagePageManager"
			}
		]
	},
	{
		id: "static-pages",
		label: "Static Pages",
		title: "Static Pages",
		icon: faFile,
		subTabs: [
			{
				id: "static-pages", label: "Static Pages", target: "pageStaticPages"
			}
		]
	}
];

export const mainTabs: MainTab[] = [
	{
		id: "homepage",
		label: "Homepage",
		title: "Homepage Designer",
		icon: faHome,
		subTabs: [
			{
				id: "saved-designs", label: "Saved Designs", target: "contentPageBuilder"
			},
			{
				id: "create-design", label: "Create Design", target: "contentCreateDesign"
			}
		]
	},
	{
		id: "carousel",
		label: "Carousel",
		title: "Homepage Media Carousel",
		icon: faWindowMaximize,
		subTabs: [
			{
				id: "active-media", label: "Active Media", target: "ActiveMedia", icon: Images
			},
			{
				id: "carousel-listings", label: "Listings", target: "listing", icon: Home, iconColor: "#1d4ed8"
			},
			{
				id: "carousel-locations", label: "Locations", target: "neighborhood", icon: MapPin, iconColor: "#15803d"
			},
			{
				id: "carousel-custom", label: "Custom", target: "custom", icon: Image, iconColor: "#92400e"
			}
		]
	},
	{
		id: "style",
		label: "Style",
		title: "Website Style",
		icon: faPaintBrush,
		subTabs: [
			{
				id: "style-guide", label: "Style Guide", target: "style"
			},
			{
				id: "page-style", label: "Page Style", target: "pageStyle"
			}
		]
	},
	{
		id: "pages",
		label: "Pages",
		title: "Page Manager",
		icon: faFile,
		subTabs: [
			{
				id: "page-manager", label: "Page Manager", target: "pagePageManager"
			},
			{
				id: "custom-pages", label: "Custom Page", target: "pageCustomPages"
			}
		]
	},
	{
		id: "settings",
		label: "Settings",
		title: "Settings",
		icon: faGear,
		subTabs: [
			{
				id: "domain", label: "Domain Name", target: "domainCustom"
			},
			{
				id: "seo", label: "SEO", target: "domainSeo"
			},
			{
				id: "google-analytics", label: "Google Analytics", target: "domainGoogleAnalytics"
			},
			{
				id: "google-maps", label: "Google Maps", target: "domainMaps"
			}
		]
	}
];
