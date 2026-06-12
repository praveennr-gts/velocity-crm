import { subtitle } from "@/components/primitives";
import {
	EnvelopeIcon
} from "@heroicons/react/24/outline";

export default function TermsandConditionsPage() {
	const
		titleStyle = "font-bold text-xs text-gray-600",
		contentStyle = "text-xs text-gray-600";
	return (
		<>
			<div className="bg-white flex w-full h-[60px] shadow border-b-1 border-solid border-[#ccc] px-4 py-0.5">
				<h1 className={subtitle() +"font-light"}>
					<EnvelopeIcon className="w-9 h-9 inline-block mr-2" />
					<span className="inline-block">Terms and Conditions</span>
				</h1>
			</div>
			<div className=" flex flex-col h-full gap-4 px-4 py-2 mx-4 mb-4 bg-white border-b-1 border-solid border-[#cdcdcd]">
				<p className={titleStyle}>Acceptance of Terms</p>

				<p className={contentStyle}>By accessing or using any part of the Gabriels Technology Solutions Inc. (“GTS”) real estate tools (Velocity and Affinity for Property Websites and Agent Websites, etc) or the services provided on it or other Web sites, Web pages or other applications as set forth below (collectively, the “Services”), you agree to accept and comply with the terms and conditions and as may be modified by GTS from time-to-time without notice to you (the “Terms of Use”). These Terms of Use constitute a binding contract between you and GTS.</p>

				<p className={titleStyle}>Interpretation of the Terms of Use</p>
				<p className={contentStyle}>If any part of the Terms of Use is determined to be invalid or unenforceable pursuant to applicable law including, but not limited to, the warranty disclaimers and liability limitations contained herein, then the invalid or unenforceable provision will be deemed superseded by a valid, enforceable provision that most closely matches the intent of the original provision and the remainder of the Terms of Use shall continue in effect. Unless otherwise specified herein (or in any other definitive written agreement between you and GTS, the Terms of Use constitutes the entire agreement between you and GTS with respect to the Velocity and Affinity platform and it supersedes all prior or contemporaneous communications and proposals, whether electronic, oral or written, between you and GTS with respect to the Velocity and Affinity platform.</p>

				<p className={titleStyle}>Pricing and Payment</p>
				<p className={contentStyle}>If you purchase any Services that we offer for a fee, either on a subscription basis or one-time, you agree GTS or its third party payment processing service provider storing your payment card information. You also agree to pay the applicable fees for the services as they become due plus related taxes. Some products and services auto renew at the stated upon schedule.  If you do not want to have the convenience of auto-renewal, please login to the appropriate application and cancel your products and services. GTS reserves the right to modify pricing upon the next renewal of products and You may cancel your services as provided on the Velocity Platform and Affinity Platform from time to time.</p>
				
				<p className={titleStyle}>Intellectual Property</p>
				<p className={contentStyle}>The Velocity and Affinity platform and its contents including, but not limited to, all information, text, messages, images, photos, illustrations, designs, icons, video clips, files, trademarks, copyrighted material, software, and other content or materials is owned by GTS and/or third parties with all rights reserved unless otherwise noted.  GTS grants you a limited license to access and use the GTS Content. </p>

				<p className={contentStyle}>GTS does not attempt to independently verify the completeness, accuracy or authenticity of this information. This information may be subject to transcription and transmission errors. Any reliance upon the information by users shall be at their own risk.</p>

				<p className={contentStyle}>You acknowledge that GTS does not screen or approve third-party Content, and that GTS shall have the right (but not the obligation) in its sole discretion to refuse, modify, or delete any Content.</p>

				<p className={titleStyle}>Content You Provide</p>
				<p className={contentStyle}>To the extent that you post, upload, input, submit or otherwise transmit (collectively, “Transmit” or “Transmitting” as appropriate) Content on or through the products and services from the Velocity and Affinity Platforms, you agree to provide true, accurate and complete information and to refrain from impersonating or falsely representing your affiliation with any person or entity. You are entirely responsible for all Content that you provide or otherwise make available via the Velocity and Affinity Platforms CityHomes.com website. You also warrant and represent that you own or otherwise control all of the rights to such Content including, without limitation, all the rights necessary for you to Transmit such Content, and to transfer your or others’ interests in such Content to Velocity and Affinity Platforms.</p>

				<p className={contentStyle}>By Transmitting Content to the Velocity and Affinity Platforms, you grant, and you represent and warrant that you have the right to grant, to Velocity and Affinity Platforms City an irrevocable, perpetual, non-exclusive, fully paid, worldwide license to use, copy, perform, display, and distribute the Content and to prepare derivative works of, or incorporate into other works, the Content. Furthermore, by posting Content to any public area of the Velocity and Affinity Platforms, you grant GTS all rights necessary to prohibit any subsequent aggregation, display, copying, duplication, reproduction, or exploitation of the Content on the Velocity and Affinity Platforms by any party for any purpose. In addition, GTS has the right to use your feedback and comments provided in the feedback modal and other channels.</p>

				<p className={contentStyle}>You may also authorize GTS to help provision data from different sources, in which you have secured the rights to that data including but not limited to listings data from Multiple Listing Services (MLS), in which you have the rights to display and use on the Affinity and Velocity platforms.  In addition, you represent that you have the right to receive leads on the listing content (from your listings and MLS/IDX content).</p>

				<p className={contentStyle}>You may also be required to supply third party information such as Google Maps Platform API keys.</p>

				<p className={contentStyle}>Certain items that you may have provisioned or purchased (such as SSL certificates or domain names) may expire at the end of the original term unleass expressly renewed by you). In addition, if you cancel the subscription to a specific product, those items may terminate.</p>

				<p className={titleStyle}>Privacy and Data Protection</p>
				<p className={contentStyle}>When you use GTS Affinity and Velocity Platforms to find, communicate or connect to clients, potential clients and real estate professionals, we take precautions as you are trusting us with your data. This policy explains what information we collect, why we use it, who we share it with, and how we protect it.</p>

				<p className={titleStyle}>Information collected by Affinity and Velocity</p>
				<p className={contentStyle}>When you use our services, we collect a variety of information from and about you and your devices. Some of this information identifies you directly (like an email address) while some of it is associated with you through your account, profile, or device (like the content you choose to save or your location data).</p>

				<p className={contentStyle}>The kind of data we collect about you depends on how you use the Affinity and Velocity Platforms. Even if you don’t have an account with us, we may still collect some data about you, like your email address and phone number.</p>

				<p className={titleStyle}>Information you give us or create using our services</p>
				<p className={contentStyle}>When you use our services, we often ask you for information about yourself. This usually includes basic things like your name, email address, and phone number.  You may also provide information about other people through our services. Below are some examples of what information we collect for our website.</p>

				<p className={titleStyle}>Device information</p>
				<p className={contentStyle}>Like other websites and apps, we collect data about the browsers and devices you use to access Affinity and Velocity.  The data we collect includes browser or device model and settings, operating system, unique identifiers, and the version of the app you’re using. We also collect data about how your browsers and devices interact with our services, including IP address, crash reports, and system activity.</p>

				<p className={titleStyle}>Cookies, pixel tags, and other tracking technologies</p>
				<p className={contentStyle}>We and our partners use various tools to collect data when you visit our sites and apps, including cookies, pixel tags, and other similar technologies. Cookies are bits of electronic data that can be transferred to your computer or other device to identify your browser.</p>

				<p className={contentStyle}>When you use Affinity and Velocity, we and our partners may use cookies and other tools to gather information about how you view and use our services and content, and to connect your activity with other data we store about you.  The use of cookies helps us serve you better by understanding what you’re interested in, tracking trends, measuring the effectiveness of ads, saving your preferences, and storing information you may want to retrieve on a regular basis, such as your favorite homes. We also allow specific, approved partners to collect data from your browser or device for advertising and measurement purposes using their own cookies or similar tools.</p>

				<p className={contentStyle}>You can disable cookies altogether by adjusting the settings on your browser. However, if you choose to disable some or all cookies, many parts of our services may no longer work.</p>

				<p className={titleStyle}>Inferences</p>
				<p className={contentStyle}>To improve our services and make them more useful to you, we use data about your activity to understand and infer your preferences.</p>

				<p className={titleStyle}>Providing and improving our services</p>
				<p className={contentStyle}>We use your information to provide our services to you. This includes things like returning more relevant results. We also use your information to improve our existing services and develop new ones.</p>

				<p className={titleStyle}>Personalizing your experience</p>
				<p className={contentStyle}>We use the information we collect about you and your activity on our services to personalize the services we offer. We also use it to show advertising, content, or features that we think are relevant to you.</p>

				<p className={titleStyle}>Sharing your information</p>
				<p className={contentStyle}>We understand that sharing information with third parties is a big responsibility. We’re committed to sharing information only when needed for a legitimate business or legal purpose, and then only with recipients who will protect it.</p>

				<p className={titleStyle}>Information you ask us to share</p>
				<p className={contentStyle}>We share information when you ask us to share it.</p>

				<p className={titleStyle}>Legal and compliance transfers</p>
				<p className={contentStyle}>When GTS needs to share data to satisfy a legal or regulatory requirement, including responding to a subpoena or other lawful government request for data, we will share information only as necessary to comply with that requirement.  We may also share information if needed to enforce our legal rights, detect or prevent fraud or security concerns, and protect public safety.</p>

				<p className={titleStyle}>Public and anonymized data</p>
				<p className={contentStyle}>We may share information that is collected from public sources or that you choose to share publicly (such as public reviews and home facts) with third parties. We may also share aggregated and/or anonymized information that cannot reasonably be used to identify you.</p>

				<p className={titleStyle}>Sales of personal information</p>
				<p className={contentStyle}>GTS may allow certain companies to place tracking technologies like cookies and pixels on our sites, which allow those companies to receive information about your activity on the Affinity and Velocity products and services.  The companies may use that data to serve you more relevant ads on our sites or others. Under some state laws, sharing data for online advertising like this may be considered a “sale” of information. Except for this kind of sharing, GTS doesn’t sell any of your information.</p>

				<p className={titleStyle}>Email subscriptions</p>
				<p className={contentStyle}>GTS may send you email for a variety of reasons. For example, if you save a search, we’ll send you emails with new homes on the market that match your search. If you save a home, we’ll keep you posted on status updates like when that home has an open house scheduled.</p>

				<p className={titleStyle}>Refunds and Cancellations</p>
				<p className={contentStyle}>All purchases for products and services are final.  In the event that you have paid for a specific time period, and that time period has not elapsed, there are no refunds for unused products and services. </p>

				<p className={titleStyle}>Agreement Termination</p>
				<p className={contentStyle}>You and GTS can terminate this agreement subject to the terms specified under the products and services.</p>

				<p className={titleStyle}>Governing Law</p>
				<p className={contentStyle}>All agreements for products and services under the Velocity and Affinity Platforms are subject to the governing law and jurisdiction of New York State.</p>

				<p className={titleStyle}>Contact Information for Inquiries and Support</p>
				<p className={contentStyle}>If you have any questions, you may direct inquiries to support@gabriels.net.  Please provide your contact information, and clearly describe your request or inquiry,</p>
				
				<p className={titleStyle}>Acceptance</p>
				<p className={contentStyle}> Within the Velocity and Affinity Platforms, there are various instances where there are online acceptance, via clicking a call-to-action that confirms acceptance or purchase of a product or service.</p>

				<p className={titleStyle}>Copyright</p>
				<p className={contentStyle}>All materials on the Affinity and Velocity platform (as well as the organization and layout of the Affinity and Velocity platform) are owned and copyrighted or licensed by GTS, its corporate affiliates or its third-party vendors. </p>
			</div>
		</>
	);
}
