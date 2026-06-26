import "@/styles/globals.css";
import { Metadata, Viewport } from "next";
import Script from "next/script";
import { Providers } from "./providers";
import { siteConfig } from "@/config/site";
import TopNav from "@/components/crm/TopNav";
import { getSession } from "./api/auth/[...nextauth]/options";
import NotificationsModule from "@/components/notifications-module/render";

export const metadata: Metadata = {
	title: {
		default: siteConfig.name,
		template: `%s - ${siteConfig.name}`
	},
	description: siteConfig.description,
	icons: {
		icon: "/gabriels_logowhite.png"
	},
	robots: {
		index: false,
		follow: false
	}
};

export const viewport: Viewport = {
	themeColor: [
		{ media: "(prefers-color-scheme: light)", color: "white" },
		{ media: "(prefers-color-scheme: dark)", color: "black" }
	]
};

export default async function RootLayout({
	children
}: {
  children: React.ReactNode;
}) {
	const session = await getSession();

	// suppressHydrationWarning on <html>: next-themes applies the theme
	// class/style to <html> on the client, which legitimately differs from the
	// server — the documented way to silence the benign "Extra attributes from
	// the server: class,style" warning.
	return (
		<html lang="en" suppressHydrationWarning>
			<head>
				<link rel="preconnect" href="https://fonts.googleapis.com" />
				<link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
				<link href="https://fonts.googleapis.com/css2?family=Open+Sans:wght@300;400;500;600;700;800&display=swap" rel="stylesheet" />
				{/* Preload the brand wordmark — it's the LCP image on /login and the
				    TopNav logo on every authenticated page, so early fetch helps both. */}
				<link rel="preload" as="image" href="/gabriels_logowhite.png" />
			</head>
			<body className="antialiased">
				<Providers
					themeProps={{
						attribute: "class",
						defaultTheme: "light"
					}}
					authSession={session}
				>
					<div id="velocity-app">
						<TopNav />
						<div id="velocity-content">
							{children}
						</div>
					</div>
					<NotificationsModule />
				</Providers>
			{/* OAuth provider scripts — same load order as the Vite app's index.html.
			    afterInteractive = loaded after page hydration, before user interaction.
			    MSAL and GIS must load before the oauth/* scripts that depend on them. */}
			<Script src="https://unpkg.com/@azure/msal-browser@2.38.3/lib/msal-browser.js" strategy="afterInteractive" />
			<Script src="https://accounts.google.com/gsi/client" strategy="afterInteractive" />
			<Script src="https://apis.google.com/js/api.js" strategy="afterInteractive" />
			<Script src="/oauth/config.js" strategy="afterInteractive" />
			<Script src="/oauth/google-serverflow.js" strategy="afterInteractive" />
			<Script src="/oauth/gmail.js" strategy="afterInteractive" />
			<Script src="/oauth/outlook.js" strategy="afterInteractive" />
			<Script src="/oauth/google-calendar.js" strategy="afterInteractive" />
			<Script src="/oauth/outlook-calendar.js" strategy="afterInteractive" />
			<Script src="/oauth/email-provider.js" strategy="afterInteractive" />
			</body>
		</html>
	);
}
