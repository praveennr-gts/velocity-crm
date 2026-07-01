"use client";

import React, {
	useState, useMemo
} from "react";
import { useAuth } from "@/store/crm-auth";
import {
	SquarePen, Copy, Trash2, CircleDot
} from "lucide-react";
import type { IHomePageTemplate } from "@/interfaces/components/BrokerWebsiteManagement/IHomePageTemplate";
import {
	useAppDispatch, useAppSelector
} from "@/store/hooks";
import { brokerWebsiteActions } from "@/store/slices/BrokerWebsite/BrokerWebsiteState";
import { homepageBuilderContentActions } from "@/store/slices/BrokerWebsite/HomepageBuilderContentState";
import { deserializeTemplate } from "@/components/homepage-builder/serializer";
import { vWebsiteStudioApi } from "@/lib/crm/client";
import type { BrokerWebsiteTheme } from "../theme";
import { defaultTheme } from "../theme";
import LoadingSpinner from "../loading-spinner";
import Toast from "../toast";
import Modal from "../modal";
import ActionButton from "../action-button";

interface SavedDesignsProps {
	theme?: BrokerWebsiteTheme;
}

function parseNetDate(dateValue: unknown): Date | null {
	if (dateValue === null || dateValue === undefined || dateValue === "") {
		return null;
	}
	if (dateValue instanceof Date) {
		return isNaN(dateValue.getTime()) ? null : dateValue;
	}
	if (typeof dateValue === "number") {
		const ms = dateValue < 1e12 ? dateValue * 1000 : dateValue;
		const fromNum = new Date(ms);
		return isNaN(fromNum.getTime()) ? null : fromNum;
	}
	if (typeof dateValue === "string") {
		const match = dateValue.match(/\/Date\((\d+)\)\//);
		if (match) {
			return new Date(parseInt(match[1]));
		}
		const parsed = new Date(dateValue);
		return isNaN(parsed.getTime()) ? null : parsed;
	}
	return null;
}

function formatDate(dateValue: unknown): string {
	const date = parseNetDate(dateValue);
	if (!date) {
		return "—";
	}
	return date.toLocaleDateString("en-US", {
		month: "numeric",
		day: "numeric",
		year: "numeric"
	});
}

function formatDateTime(dateValue: unknown): { date: string; time: string } | null {
	const date = parseNetDate(dateValue);
	if (!date) {
		return null;
	}
	return {
		date: date.toLocaleDateString("en-US", {
			month: "numeric",
			day: "numeric",
			year: "numeric"
		}),
		time: date.toLocaleTimeString("en-US", {
			hour: "2-digit",
			minute: "2-digit"
		})
	};
}

const GRID_COLS = "1fr 130px 130px 170px";

type SortField = "Title" | "Created" | "Updated";
type SortDir = "asc" | "desc";

function SortIcon({ field, sortField, sortDir }: { field: SortField; sortField: SortField; sortDir: SortDir }) {
	if (sortField !== field) {
		return <span style={{ opacity: 0.45, fontSize: 9, lineHeight: 1 }}>↕</span>;
	}
	return <span style={{ fontSize: 9, lineHeight: 1 }}>{sortDir === "asc" ? "▲" : "▼"}</span>;
}

export default function SavedDesigns({ theme = defaultTheme }: SavedDesignsProps) {
	const t = theme;
	const user = useAuth(s => s.user);

	const dispatch = useAppDispatch();
	const templates = useAppSelector(s => s.brokerWebsite.templates);
	const templatesLoaded = useAppSelector(s => s.brokerWebsite.templatesLoaded);
	const loading = !templatesLoaded;

	const [deletingTemplate, setDeletingTemplate] = useState<IHomePageTemplate | null>(null);
	const [deleting, setDeleting] = useState(false);
	const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);
	const [sortField, setSortField] = useState<SortField>("Updated");
	const [sortDir, setSortDir] = useState<SortDir>("desc");

	const handleSort = (field: SortField) => {
		if (sortField === field) {
			setSortDir(d => d === "asc" ? "desc" : "asc");
		} else {
			setSortField(field);
			setSortDir("desc");
		}
	};

	const {
		activeTemplate, savedDesigns
	} = useMemo(() => {
		const userTemplates = templates.filter(t => t.UserTheme === true);
		const active = userTemplates.find(t => t.IsCurrentTemplate === true) || null;
		const saved = userTemplates
			.filter(t => t.IsCurrentTemplate !== true)
			.sort((a, b) => {
				if (sortField === "Title") {
					const aTitle = a.Title ?? "";
					const bTitle = b.Title ?? "";
					const cmp = aTitle.localeCompare(bTitle);
					return sortDir === "asc" ? cmp : -cmp;
				}
				const getDate = (tpl: IHomePageTemplate) => {
					const raw = sortField === "Created" ? tpl.Created : (tpl.Updated || tpl.Created);
					return parseNetDate(raw)?.getTime() ?? 0;
				};
				const diff = getDate(a) - getDate(b);
				return sortDir === "asc" ? diff : -diff;
			});
		return {
			activeTemplate: active, savedDesigns: saved
		};
	}, [templates, sortField, sortDir]);

	const handleEdit = async (template: IHomePageTemplate) => {
		if (!user) {
			return;
		}
		try {
			const data = await vWebsiteStudioApi.getBrokerHomepageTemplateById(template.TemplateId) as any;
			if (!data?.status || !data?.data) {
				setToast({
					message: "Failed to load template", type: "error"
				});
				return;
			}
			const merged = {
				...data.data,
				Updated: data.data.Updated || template.Updated,
				Created: data.data.Created || template.Created
			};
			const deserialized = deserializeTemplate(merged);
			if (!deserialized) {
				setToast({
					message: "Template Sections JSON is invalid", type: "error"
				});
				return;
			}
			dispatch(homepageBuilderContentActions.loadFromTemplate(deserialized));
		}
		catch {
			setToast({
				message: "Failed to load template", type: "error"
			});
		}
	};

	const handleCopy = async (template: IHomePageTemplate) => {
		if (!user) {
			return;
		}
		try {
			const data = await vWebsiteStudioApi.getBrokerHomepageTemplateById(template.TemplateId) as any;
			if (!data?.status || !data?.data) {
				setToast({
					message: "Failed to copy template", type: "error"
				});
				return;
			}
			const copy: IHomePageTemplate = {
				...data.data,
				TemplateId: 0,
				IsCurrentTemplate: false,
				Title: `${data.data.Title ?? "Untitled"} - Copy`
			};
			const deserialized = deserializeTemplate(copy);
			if (!deserialized) {
				setToast({
					message: "Template Sections JSON is invalid", type: "error"
				});
				return;
			}
			dispatch(homepageBuilderContentActions.loadFromTemplate(deserialized));
		}
		catch {
			setToast({
				message: "Failed to copy template", type: "error"
			});
		}
	};

	const handleActivate = async (template: IHomePageTemplate) => {
		if (!user || template.IsCurrentTemplate) {
			return;
		}

		const previous = templates;
		dispatch(brokerWebsiteActions.setActiveTemplate(template.TemplateId));
		dispatch(brokerWebsiteActions.bumpPreviewVersion());

		try {
			const data = await vWebsiteStudioApi.activateBrokerHomepageTemplate(template.TemplateId) as any;
			if (data?.status) {
				setToast({
					message: "Design activated", type: "success"
				});
				return;
			}
			dispatch(brokerWebsiteActions.setTemplates(previous));
			setToast({
				message: "Failed to activate design", type: "error"
			});
		}
		catch {
			dispatch(brokerWebsiteActions.setTemplates(previous));
			setToast({
				message: "Failed to activate design", type: "error"
			});
		}
	};

	const handleDelete = async () => {
		if (!user || !deletingTemplate) {
			return;
		}

		setDeleting(true);
		try {
			const data = await vWebsiteStudioApi.deleteBrokerHomepageTemplate(deletingTemplate.TemplateId) as any;
			if (data?.status) {
				dispatch(brokerWebsiteActions.removeTemplate(deletingTemplate.TemplateId));
				setToast({
					message: "Design deleted", type: "success"
				});
				setDeletingTemplate(null);
				return;
			}
			setToast({
				message: "Failed to delete design", type: "error"
			});
		}
		catch {
			setToast({
				message: "Failed to delete design", type: "error"
			});
		}
		finally {
			setDeleting(false);
		}
	};

	if (loading) {
		return (
			<div className="flex items-center justify-center py-12">
				<LoadingSpinner text="Loading designs..." theme={t} />
			</div>
		);
	}

	const colHeaderStyle: React.CSSProperties = {
		padding: "10px 14px",
		color: "#94a3b8"
	};

	const sortBtnStyle: React.CSSProperties = {
		...colHeaderStyle,
		display: "flex",
		alignItems: "center",
		gap: 4,
		background: "none",
		border: "none",
		cursor: "pointer",
		font: "inherit",
		fontWeight: 700,
		fontSize: 11,
		letterSpacing: ".5px"
	};

	const renderHeader = () => (
		<div
			className="grid text-[11px] font-semibold tracking-[.5px]"
			style={{
				gridTemplateColumns: GRID_COLS,
				background: "#eef1f6",
				borderBottom: "1px solid #e8eaef"
			}}
		>
			<span style={colHeaderStyle}>Title</span>
			<span style={{ ...colHeaderStyle, textAlign: "center" }}>
				{activeTemplate ? "Activated" : "Created"}
			</span>
			<span style={{ ...colHeaderStyle, textAlign: "center" }}>Updated</span>
			<span style={{ ...colHeaderStyle, textAlign: "right" }} />
		</div>
	);

	const renderRow = (template: IHomePageTemplate, dateField: "Activated" | "Created", index: number, actions: React.ReactNode, titleClickable = false) => (
		<div
			key={template.TemplateId}
			className="grid items-center transition-colors"
			style={{
				gridTemplateColumns: GRID_COLS,
				height: 52,
				borderBottom: "1px solid #e8eaef",
				background: index % 2 === 1 ? "#f9fafb" : "#fff",
				color: "#334155"
			}}
			onMouseEnter={(e) => {
				e.currentTarget.style.background = "#f8f9ff";
			}}
			onMouseLeave={(e) => {
				e.currentTarget.style.background = index % 2 === 1 ? "#f9fafb" : "#fff";
			}}
		>
			{titleClickable ? (
				<button
					type="button"
					onClick={() => handleEdit(template)}
					style={{
						padding: "0 14px",
						color: "#2563eb",
						background: "none",
						border: "none",
						cursor: "pointer",
						textAlign: "left",
						fontFamily: "inherit",
						fontSize: 13,
						fontWeight: 600,
						overflow: "hidden",
						textOverflow: "ellipsis",
						whiteSpace: "nowrap",
						width: "100%"
					}}
				>
					{template.Title}
				</button>
			) : (
				<span className="truncate text-[13px] font-semibold" style={{
					padding: "0 14px", color: "#334155"
				}}>
					{template.Title}
				</span>
			)}
			<span className="text-[13px]" style={{
				padding: "0 14px", textAlign: "center", color: "#64748b"
			}}>
				{formatDate(template[dateField])}
			</span>
			<span className="text-[13px] leading-[1.3]" style={{
				padding: "0 14px", textAlign: "center", color: "#64748b"
			}}>
				{(() => {
					const dt = formatDateTime(template.Updated || template.Created);
					if (!dt) {
						return "—";
					}
					return (
						<>
							{dt.date}
							<br />
							{dt.time}
						</>
					);
				})()}
			</span>
			<div className="flex items-center justify-end gap-1.5" style={{ padding: "0 14px" }}>
				{actions}
			</div>
		</div>
	);

	return (
		<>
			<div className="flex flex-col gap-6">
				{/* Active Homepage Section */}
				<div>
					<p className="uppercase text-[10px] font-semibold tracking-[.08em] mb-2" style={{ color: t.contentLabelText }}>
						Active Homepage
					</p>
					{activeTemplate ? (
						<div className="rounded-lg overflow-hidden" style={{ border: "1px solid #d5d9e2" }}>
							{renderHeader()}
							{renderRow(activeTemplate, "Activated", 0, (
								<>
									<ActionButton icon={<SquarePen size={14} />} title="Edit" onClick={() => handleEdit(activeTemplate)} />
									<ActionButton icon={<Copy size={14} />} title="Copy" onClick={() => handleCopy(activeTemplate)} />
								</>
							))}
						</div>
					) : (
						<div
							className="rounded-lg p-6 text-center text-[13px]"
							style={{
								border: "1px solid #d5d9e2",
								background: "#fff",
								color: "#64748b"
							}}
						>
							No active design yet. Activate one of your saved designs below.
						</div>
					)}
				</div>

				{/* Saved Designs Section */}
				<div>
					<p className="uppercase text-[10px] font-semibold tracking-[.08em] mb-2" style={{ color: t.contentLabelText }}>
						Saved Designs
					</p>
					{savedDesigns.length === 0 ? (
						<div
							className="rounded-lg p-6 text-center text-[13px]"
							style={{
								border: "1px solid #d5d9e2",
								background: "#fff",
								color: "#64748b"
							}}
						>
							No saved designs yet. Use the Create Design tab to start a new one.
						</div>
					) : (
						<div className="rounded-lg overflow-hidden" style={{ border: "1px solid #d5d9e2" }}>
							<div
								className="grid text-[11px] font-semibold tracking-[.5px]"
								style={{
									gridTemplateColumns: GRID_COLS,
									background: "#eef1f6",
									borderBottom: "1px solid #e8eaef"
								}}
							>
								<button
									type="button"
									onClick={() => handleSort("Title")}
									style={sortBtnStyle}
								>
									Title <SortIcon field="Title" sortField={sortField} sortDir={sortDir} />
								</button>
								<button
									type="button"
									onClick={() => handleSort("Created")}
									style={{ ...sortBtnStyle, justifyContent: "center", textAlign: "center" }}
								>
									Created <SortIcon field="Created" sortField={sortField} sortDir={sortDir} />
								</button>
								<button
									type="button"
									onClick={() => handleSort("Updated")}
									style={{ ...sortBtnStyle, justifyContent: "center", textAlign: "center" }}
								>
									Updated <SortIcon field="Updated" sortField={sortField} sortDir={sortDir} />
								</button>
								<span style={{ ...colHeaderStyle, textAlign: "right" }} />
							</div>
							{savedDesigns.map((template, index) => renderRow(template, "Created", index, (
								<>
									<ActionButton icon={<SquarePen size={14} />} title="Edit" onClick={() => handleEdit(template)} />
									<ActionButton icon={<CircleDot size={14} />} title="Activate" onClick={() => handleActivate(template)} />
									<ActionButton icon={<Copy size={14} />} title="Copy" onClick={() => handleCopy(template)} />
									<ActionButton icon={<Trash2 size={14} />} title="Delete" danger onClick={() => setDeletingTemplate(template)} />
								</>
							), true))}
						</div>
					)}
				</div>
			</div>

			{deletingTemplate && (
				<Modal
					title="Delete Design"
					onClose={() => setDeletingTemplate(null)}
					width={420}
					theme={t}
					footer={(
						<button
							onClick={handleDelete}
							disabled={deleting}
							style={{
								padding: "8px 20px",
								borderRadius: 6,
								border: "none",
								background: "#dc2626",
								color: "#fff",
								fontSize: 13,
								fontWeight: 600,
								cursor: deleting ? "default" : "pointer",
								opacity: deleting ? 0.6 : 1
							}}
							onMouseEnter={(e) => {
								if (!deleting) {
									e.currentTarget.style.background = "#b91c1c";
								}
							}}
							onMouseLeave={(e) => {
								if (!deleting) {
									e.currentTarget.style.background = "#dc2626";
								}
							}}
						>
							{deleting ? "Deleting..." : "Delete"}
						</button>
					)}
				>
					<p style={{
						fontSize: 13, color: "#475569", lineHeight: 1.6
					}}>
						Are you sure you want to delete <strong>&quot;{deletingTemplate.Title}&quot;</strong>? This action cannot be undone.
					</p>
				</Modal>
			)}

			{toast && (
				<Toast
					message={toast.message}
					type={toast.type}
					onDone={() => setToast(null)}
				/>
			)}

		</>
	);
}
