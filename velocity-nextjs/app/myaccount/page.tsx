import { Metadata } from "next";
import AccountPage from "@/components/account/AccountPage";

export const metadata: Metadata = { title: "My Account" };

export default function MyAccountRoute() {
	return <AccountPage />;
}
