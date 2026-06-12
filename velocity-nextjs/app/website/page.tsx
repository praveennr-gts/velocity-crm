import { getServerSession } from "next-auth/next";
import { redirect } from "next/navigation";

import { options } from "../api/auth/[...nextauth]/options";

import { title } from "@/components/primitives";

export default async function WebsitePage() {
	const session = await getServerSession(options);

	if (!session) {
		redirect("/api/auth/signin");
	}

	return (
		<div>
			<h1 className={title()}>Website Page Title</h1>
		</div>
	);
}
