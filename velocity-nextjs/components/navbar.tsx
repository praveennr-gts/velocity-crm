"use client";

import {
	useRef
} from "react";
import {
	Navbar as NextUINavbar,
	NavbarContent,
	NavbarBrand,
	Avatar,
	Image
} from "@nextui-org/react";
import NextLink from "next/link";
// import clsx from "clsx";
import menuStyles from "../styles/menu.module.css";

import { siteConfig } from "@/config/site";
import { useSession } from "next-auth/react";
import { useAppSelector } from "@/store/hooks";
import { signOut } from "next-auth/react";
import { useRouter } from "next/navigation";
import { UserSignOut } from "@/services/UserAuth";

import { Data as IContextData } from "@/interfaces/global/IUserContext";
import { Data as IUserData } from "@/interfaces/global/IUserDetail";
import { ISiteSettings } from "@/interfaces/global/ISiteSettings";
import { isUserAuthorized } from "@/misc/helpers/Helper.UserAccess";
import CreateTicketModal, { CreateTicketModalRefHandle } from "@/components/supportservice/modals/createTicket";
import BrokerageSettingsModal, { BrokerageSettingsModalRefHandle } from "@/components/brokerage-settings/modals/brokerage";
import AccountSettingsModal, {AccountSettingsModalRefHandle} from "@/components/account-settings/modals/account";
import PaymentModal, { PaymentModalRefHandle } from "./stripe-subscription/modals/productPayment";
import BWSTrialModule from "./bws-trial/render";

export const Navbar = () => {
	const brokerageSettingsRef = useRef<BrokerageSettingsModalRefHandle>(null);
	const createTicketRef = useRef < CreateTicketModalRefHandle > (null);
	const accountSettingsRef = useRef < AccountSettingsModalRefHandle > (null);
	const paymentModalRef = useRef < PaymentModalRefHandle > (null);
	const noProfileImage = "https://s3.amazonaws.com/gabriels-velocity.xcelerate-us/assets/templatestudio/user.png";
	const defaultBWSHeaderLogo = "https://s3.amazonaws.com/gabriels-velocity.xcelerate-us/assets/gabriels_logowhite.png";
	
	const userSession = useSession(),
		userContextState = useAppSelector(state => state.userContext) as IContextData,
		userDetailState = useAppSelector(state => state.userDetail) as IUserData,
		siteSettings = useAppSelector(state => state.siteSettings) as ISiteSettings,
		isUserHasAccess = function (permissionKey: string): boolean {
			return permissionKey === "" ? true : isUserAuthorized(userContextState, permissionKey);
		},
		headerLogoURL = siteSettings?.Data?.SiteSettings?.LogoUrl;

	const handleMenuClick = (label: string) => {
		switch (label) {
			case "New Request":
				createTicketRef.current?.open();
				break;
			case "Settings":
				brokerageSettingsRef.current?.open("settings");
				break;
			case "About Us":
				brokerageSettingsRef.current?.open("aboutus");
				break;
			case "My Account":
				accountSettingsRef.current?.open("myaccount");
				break;
			case "Admin Users":
				accountSettingsRef.current?.open("adminusers");
				break;
			case "Payment Method":
				paymentModalRef.current?.openPaymentSetup();
				break;	
			case "Log Out":
				handleLogout();
				break;
			default:
				break;
		}
	};

	const
		router = useRouter(),
		handleLogout = async () => {
		// remove session from BE server also
			const _response = await UserSignOut();
	
			const responseLogout = await signOut({
				redirect: false,
				callbackUrl: "/api/auth/signout"
			});
	
			if (responseLogout) {
				router.push("/login");
			}
		};

	const MenuItem = ({ item }: any) => (
		<li
			onMouseEnter={(e) => {
				const sub = e.currentTarget.querySelector<HTMLElement>(':scope > ul');
				if (sub) sub.style.display = 'block';
			}}
			onMouseLeave={(e) => {
				const sub = e.currentTarget.querySelector<HTMLElement>(':scope > ul');
				if (sub) sub.style.display = '';
			}}
		>
			<NextLink
				key={item.label}
				href={item.href}
				onClick={(e) => {
					if (item.subMenus?.length > 0 && item.href === "#") e.preventDefault();
					handleMenuClick(item.label);
				}}
			>
				{item.label}
			</NextLink>
			{item.subMenus && item.subMenus.length > 0 && (
				<ul key={item.subMenus.label} className={menuStyles.submenu}>
					{item.subMenus.map((menuItem: {label: string}) => (
						<MenuItem key={menuItem.label} item={menuItem} />
					))}
				</ul>
			)}
		</li>
	);

	const handleClosePaymentModal = () => {
		paymentModalRef.current?.close();
	};
	
	return (
		<>
			{ userSession?.status === "authenticated" ? <>
				<BWSTrialModule />
				<NextUINavbar maxWidth="full" position="static" height={"5rem"} classNames={{
					base: "!overflow-visible",
					wrapper: "bg-black text-white !overflow-visible"
				}}>
					<NavbarBrand className="gap-2">
						<NextLink className="flex items-start gap-1" href="/">
							<div className="p-2 rounded">
								<Image
									alt="CRM Logo"
									height={siteSettings?.Data?.SiteSettings?.BrandingHeight || 40}
									radius="none"
									src={headerLogoURL !== "" || headerLogoURL !== null ? headerLogoURL : defaultBWSHeaderLogo}
									classNames={{
										wrapper: "max-w-none"
									}}
								/>
							</div>
						</NextLink>
					</NavbarBrand>
				
					<NavbarContent className={`${menuStyles.menu} !overflow-visible`} justify="center" style={{ overflow: 'visible' }}>
						<ul className="hidden lg:flex gap-4 justify-center ml-2" key="main-menu">
							{siteConfig.navItems.map((item: any) => (
								// item?.permissionKey === "" || isUserAuthorized(item?.permissionKey)
								isUserHasAccess(item?.permissionKey) 
									?
									<MenuItem key={item.label} item={item} />
									: null
							))}
						</ul>
					</NavbarContent>

					<NavbarContent
						className="hidden lg:flex basis-1/5 sm:basis-full"
						justify="end"
					>
						<Avatar
							as="button"
							className="transition-transform"
							src={userDetailState?.user?.ProfileRoundelImageUrl || noProfileImage}
							// onClick={accountSettingsRef.current?.open("myaccount")}
						/>
					</NavbarContent>
					
				</NextUINavbar>
			</> : null }

			<BrokerageSettingsModal
				ref={brokerageSettingsRef}
			/>

			<CreateTicketModal
				ref={createTicketRef}
			/>

			<AccountSettingsModal
				ref={accountSettingsRef}
			/>

			<PaymentModal
				ref={paymentModalRef}
				type="method"
				onPaymentMethodUpdate={handleClosePaymentModal}
			/>
		</>
	);
};
