import React from "react";
import type { Metadata } from "next";

export const metadata: Metadata = {
	title: "Verify your email",
};

export default function VerifyEmailLayout({
	children
}: {
  children: React.ReactNode;
}) {
	return (
		<section className="h-screen">
			<div className="relative z-10 h-full">
				{children}
			</div>
		</section>
	);
}
