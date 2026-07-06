import { Metadata } from "next";
import UserManagement from "@/components/usermanagement/UserManagement";

export const metadata: Metadata = { title: "User Management" };

export default function UserManagementRoute() {
	return <UserManagement />;
}
