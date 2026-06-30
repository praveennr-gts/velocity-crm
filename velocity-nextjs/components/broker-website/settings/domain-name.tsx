"use client";

import React, {
	useState, useEffect, useRef
} from "react";
import { defaultTheme } from "../theme";
import type { BrokerWebsiteTheme } from "../theme";
import LoadingSpinner from "../loading-spinner";
import Toast from "../toast";
import Modal, { ModalButtonPrimary } from "../modal";
import { vWebsiteStudioApi } from "@/lib/crm/client";

interface DomainNameProps {
	theme?: BrokerWebsiteTheme;
}

type DomainTab = "preLaunch" | "public";

const paragraphStyle: React.CSSProperties = {
	fontSize: 13,
	lineHeight: 1.6,
	color: "#475569",
	marginBottom: 14
};

function inputStyle(t: BrokerWebsiteTheme): React.CSSProperties {
	return {
		width: "100%",
		maxWidth: 420,
		padding: "8px 12px",
		borderRadius: 6,
		border: `1px solid ${t.formInputBorder}`,
		fontSize: 13,
		color: t.formInputColor,
		background: t.formInputBg,
		outline: "none",
		transition: "border-color .15s",
		textAlign: "center"
	};
}

function sslStatusLabel(processStatus: number | null | undefined): string {
	if (processStatus === null || processStatus === undefined) return "SSL Request Not Submitted";
	if (processStatus === 0) return "Pending";
	if (processStatus === 1) return "Processing";
	if (processStatus === 2) return "Completed";
	return "Unknown";
}

export default function DomainName({ theme = defaultTheme }: DomainNameProps) {
	const t = theme;

	const [activeTab, setActiveTab] = useState<DomainTab>("preLaunch");
	const [domainName, setDomainName] = useState("");
	const [initialDomainName, setInitialDomainName] = useState("");
	const [preLaunchSite, setPreLaunchSite] = useState("");
	const [nameServers] = useState("ns1.gabriels.net, ns2.gabriels.net");
	const [sslStatus, setSslStatus] = useState("SSL Request Not Submitted");

	const [loading, setLoading] = useState(true);
	const [saving, setSaving] = useState(false);
	const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);
	const [showNameServerModal, setShowNameServerModal] = useState(false);
	const fetchedRef = useRef(false);

	const isDirty = !loading && domainName !== initialDomainName;

	useEffect(() => {
		if (fetchedRef.current) {
			return;
		}
		fetchedRef.current = true;

		const fetchAll = async () => {
			try {
				const [domainData, sslData] = await Promise.all([
					vWebsiteStudioApi.getBrokerDomain() as Promise<any>,
					vWebsiteStudioApi.getBrokerSslStatus() as Promise<any>
				]);

				const d = domainData?.data?.domain ?? {};
				const dn = d.domainName ?? "";
				setDomainName(dn);
				setInitialDomainName(dn);
				setPreLaunchSite(d.preLaunchSite ?? "");
				if (dn.length > 0) {
					setActiveTab("public");
				}

				const ticket = sslData?.data?.sslTicket;
				setSslStatus(sslStatusLabel(ticket?.processStatus));
			}
			finally {
				setLoading(false);
			}
		};
		fetchAll();
	}, []);

	const handleSave = async () => {
		if (saving || !isDirty) {
			return;
		}
		setSaving(true);
		try {
			const data = await vWebsiteStudioApi.saveBrokerDomain({ domainName }) as any;
			if (data?.status) {
				setInitialDomainName(domainName);
				setToast({
					message: "Domain was updated",
					type: "success"
				});
				setShowNameServerModal(true);
			}
			else {
				setToast({
					message: data?.message && data.message.length > 0 ? data.message : "Domain was not saved",
					type: "error"
				});
			}
		}
		catch {
			setToast({
				message: "Domain was not saved", type: "error"
			});
		}
		finally {
			setSaving(false);
		}
	};

	if (loading) {
		return <LoadingSpinner theme={t} text="Loading domain settings..." />;
	}

	const preLaunchHref = preLaunchSite.length > 0 ? `//${preLaunchSite}` : "#";
	const preLaunchText = preLaunchSite.length > 0 ? preLaunchSite : "(not yet assigned)";

	const tabs = [
		{
			id: "preLaunch" as DomainTab, label: "PRE-LAUNCH SITE DOMAIN"
		},
		{
			id: "public" as DomainTab, label: "PUBLIC WEBSITE DOMAIN"
		}
	];

	return (
		<div style={{
			paddingTop: 32, paddingLeft: 20, paddingRight: 20
		}}>
			{/* Domain type tabs — folder-tab card matching the parent right-tab pattern */}
			<div style={{
				border: "1px solid #d5d9e2",
				borderRadius: 8,
				background: "#fafbfd"
			}}>
				{/* Tab strip */}
				<div
					role="tablist"
					style={{
						display: "flex",
						position: "relative",
						background: "#eef1f6",
						borderRadius: "8px 8px 0 0"
					}}
				>
					{/* Bottom border behind tabs (active tab will cover it) */}
					<div style={{
						position: "absolute",
						left: 0,
						right: 0,
						bottom: 0,
						height: 1,
						background: "#d5d9e2"
					}} />
					{tabs.map((tab, i) => {
						const isActive = activeTab === tab.id;
						const isLast = i === tabs.length - 1;
						return (
							<button
								key={tab.id}
								role="tab"
								aria-selected={isActive}
								onClick={() => setActiveTab(tab.id)}
								style={{
									flex: 1,
									height: 44,
									padding: "0 14px",
									border: "none",
									borderRight: isLast ? "none" : "1px solid #d5d9e2",
									background: isActive ? t.accent : "transparent",
									color: isActive ? "#fff" : "#94a3b8",
									fontSize: 11,
									fontWeight: 700,
									letterSpacing: ".5px",
									cursor: "pointer",
									borderTopLeftRadius: i === 0 ? 8 : 0,
									borderTopRightRadius: isLast ? 8 : 0,
									transition: "color .15s, background .15s"
								}}
								onMouseEnter={(e) => {
									if (!isActive) {
										e.currentTarget.style.color = t.accent;
									}
								}}
								onMouseLeave={(e) => {
									if (!isActive) {
										e.currentTarget.style.color = "#94a3b8";
									}
								}}
							>
								{tab.label}
							</button>
						);
					})}
				</div>

				{/* Tab content */}
				<div style={{
					padding: "32px 28px",
					background: "#fafbfd",
					borderRadius: "0 0 8px 8px",
					minHeight: 260
				}}>
					{activeTab === "preLaunch" && (
						<div style={{ textAlign: "center" }}>
							<p style={paragraphStyle}>
								Your Website is Instantly Created Upon Purchase with a Subdomain for Pre-Launch Implementation
							</p>
							<p style={{
								...paragraphStyle, marginBottom: 0
							}}>
								<a
									href={preLaunchHref}
									target="_blank"
									rel="noreferrer"
									style={{
										color: t.accent,
										textDecoration: "underline",
										fontSize: 14,
										fontWeight: 600
									}}
								>
									{preLaunchText}
								</a>
							</p>
						</div>
					)}

					{activeTab === "public" && (
						<div>
							<p style={{
								...paragraphStyle, textAlign: "center", marginBottom: 20
							}}>
								Enter the Domain Name to Use for Your Public Website
							</p>

							<div style={{
								display: "flex", flexDirection: "column", alignItems: "center", gap: 16
							}}>
								<input
									id="DomainName"
									type="text"
									value={domainName}
									onChange={e => setDomainName(e.target.value)}
									placeholder="Enter Domain Name"
									style={inputStyle(t)}
									onFocus={(e) => {
										e.currentTarget.style.borderColor = t.formInputFocusBorder;
									}}
									onBlur={(e) => {
										e.currentTarget.style.borderColor = t.formInputBorder;
									}}
								/>
								<ModalButtonPrimary
									onClick={handleSave}
									disabled={!isDirty || saving}
									theme={t}
								>
									{saving ? "SAVING..." : "SAVE"}
								</ModalButtonPrimary>
							</div>

							<p style={{
								...paragraphStyle, marginTop: 28, marginBottom: 0, textAlign: "center"
							}}>
								<strong style={{
									fontWeight: 700, color: "#1e293b"
								}}>Status:</strong>{" "}
								<span style={{ color: "#475569" }}>{sslStatus}</span>
							</p>
						</div>
					)}
				</div>
			</div>

			{showNameServerModal && (
				<Modal
					title="Custom domain setup"
					onClose={() => setShowNameServerModal(false)}
					theme={t}
					footer={handleClose => (
						<ModalButtonPrimary onClick={handleClose} theme={t}>
							CLOSE
						</ModalButtonPrimary>
					)}
				>
					<div style={{
						fontSize: 13, lineHeight: 1.6, color: "#475569"
					}}>
						<p style={{ marginBottom: 12 }}>
							Your domain name needs to be pointed to the following IP address assigned to your website.
						</p>
						<p style={{ marginBottom: 12 }}>
							Login to your domain provider account (i.e. GoDaddy, Network Solutions) and follow the instructions or contact their support for help.
						</p>
						<p style={{ marginBottom: 16 }}>
							Your website will resolve to your domain name URL once the domain is pointing to this IP address.
						</p>
						<p style={{
							padding: "10px 14px",
							background: "#f1f5f9",
							border: "1px solid #e2e8f0",
							borderRadius: 6,
							fontWeight: 600,
							color: "#1e293b",
							marginBottom: 0
						}}>
							Nameservers: {nameServers}
						</p>
					</div>
				</Modal>
			)}

			{toast && (
				<Toast
					message={toast.message}
					type={toast.type}
					onDone={() => setToast(null)}
				/>
			)}
		</div>
	);
}
