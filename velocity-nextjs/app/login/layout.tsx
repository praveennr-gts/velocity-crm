import React from "react";

export default function LoginLayout({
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
