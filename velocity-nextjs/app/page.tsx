import { getServerSession } from "next-auth/next";
import { redirect } from "next/navigation";
import { options } from "./api/auth/[...nextauth]/options";

export default async function Home() {
	const session = await getServerSession(options);
	redirect(session ? "/dashboard" : "/Login");
}
