"use client";

// ── Service Area multi-select ─────────────────────────────────────────────────
// Chip-based combobox styled to match NextUI's bordered Input: floating label
// sits on the top border line, border-2 border-default-200, focus→primary,
// error→danger. Data: GET /dotnet-api/api/location/suggest (anonymous),
// with fallback to a bundled county list on any failure.

import React from "react";
import { XMarkIcon } from "@heroicons/react/20/solid";
import { SERVICE_AREAS } from "@/lib/auth/serviceAreas";

export interface ServiceAreaItem {
	id: string;
	label: string;
}

function parseSuggestions(json: unknown): ServiceAreaItem[] {
	const root = (json ?? {}) as Record<string, unknown>;
	const pick = (a: string, b: string) => (root[a] ?? root[b] ?? []) as Array<Record<string, unknown>>;
	const groups = [...pick("Counties", "counties"), ...pick("Regions", "regions")];
	const seen = new Set<string>();
	const out: ServiceAreaItem[] = [];
	for (const item of groups) {
		const label = String(item.DisplayName ?? item.displayName ?? item.Name ?? item.name ?? "").trim();
		if (!label || seen.has(label.toLowerCase())) continue;
		seen.add(label.toLowerCase());
		out.push({ id: String(item.Id ?? item.id ?? label), label });
		if (out.length >= 8) break;
	}
	return out;
}

async function fetchSuggestions(keyword: string, signal: AbortSignal): Promise<ServiceAreaItem[] | null> {
	try {
		const res = await fetch(
			`/dotnet-api/api/location/suggest?keyword=${encodeURIComponent(keyword)}&includeAgent=false`,
			{ signal, headers: { Accept: "application/json" } },
		);
		if (!res.ok) return null;
		return parseSuggestions(await res.json());
	} catch {
		return null;
	}
}

function localSuggest(keyword: string): ServiceAreaItem[] {
	const q = keyword.trim().toLowerCase();
	const seen = new Set<string>();
	const out: ServiceAreaItem[] = [];
	for (const name of SERVICE_AREAS) {
		if (!name.toLowerCase().includes(q) || seen.has(name.toLowerCase())) continue;
		seen.add(name.toLowerCase());
		out.push({ id: name, label: name });
		if (out.length >= 8) break;
	}
	return out;
}

interface ServiceAreaInputProps {
	value: ServiceAreaItem[];
	onValueChange: (items: ServiceAreaItem[]) => void;
	isInvalid?: boolean;
	errorMessage?: string;
}

export default function ServiceAreaInput({ value, onValueChange, isInvalid, errorMessage }: ServiceAreaInputProps) {
	const [query, setQuery]             = React.useState("");
	const [suggestions, setSuggestions] = React.useState<ServiceAreaItem[]>([]);
	const [open, setOpen]               = React.useState(false);
	const [focused, setFocused]         = React.useState(false);
	const [activeIndex, setActiveIndex] = React.useState(-1);
	const listId  = React.useId();
	const inputId = React.useId();

	const debounceRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
	const abortRef    = React.useRef<AbortController | null>(null);
	const blurRef     = React.useRef<ReturnType<typeof setTimeout> | null>(null);

	React.useEffect(() => {
		return () => {
			if (debounceRef.current) clearTimeout(debounceRef.current);
			if (blurRef.current) clearTimeout(blurRef.current);
			abortRef.current?.abort();
		};
	}, []);

	const selectedIds = new Set(value.map((a) => a.id));

	const runSearch = (keyword: string) => {
		if (debounceRef.current) clearTimeout(debounceRef.current);
		abortRef.current?.abort();
		if (keyword.trim().length < 2) { setSuggestions([]); setOpen(false); return; }

		debounceRef.current = setTimeout(async () => {
			const ctrl = new AbortController();
			abortRef.current = ctrl;
			const api = await fetchSuggestions(keyword.trim(), ctrl.signal);
			if (ctrl.signal.aborted) return;
			const results = (api ?? localSuggest(keyword)).filter((s) => !selectedIds.has(s.id));
			setSuggestions(results);
			setActiveIndex(-1);
			setOpen(results.length > 0);
		}, 250);
	};

	const add = (item: ServiceAreaItem) => {
		if (!selectedIds.has(item.id)) onValueChange([...value, item]);
		setQuery(""); setSuggestions([]); setOpen(false); setActiveIndex(-1);
	};

	const remove = (id: string) => onValueChange(value.filter((a) => a.id !== id));

	const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
		if (e.key === "Backspace" && query === "" && value.length > 0) {
			remove(value[value.length - 1].id);
			return;
		}
		if (!open || suggestions.length === 0) return;
		if (e.key === "ArrowDown") { e.preventDefault(); setActiveIndex((i) => (i + 1) % suggestions.length); }
		else if (e.key === "ArrowUp") { e.preventDefault(); setActiveIndex((i) => (i <= 0 ? suggestions.length - 1 : i - 1)); }
		else if (e.key === "Enter" && activeIndex >= 0) { e.preventDefault(); add(suggestions[activeIndex]); }
		else if (e.key === "Escape") setOpen(false);
	};

	// Match NextUI bordered Input: default-200 → hover default-400 → focus primary → invalid danger
	const borderClass = isInvalid
		? "border-danger"
		: focused
			? "border-primary"
			: "border-default-200 hover:border-default-400";

	// Label color mirrors the border state, same as NextUI
	const labelClass = isInvalid
		? "text-danger"
		: focused
			? "text-primary"
			: "text-default-500";

	return (
		<div className="relative">
			{/* Floating label — always elevated (chips or input always present).
			    bg-white cuts through the border line, matching NextUI's effect. */}
			<label
				htmlFor={inputId}
				className={`pointer-events-none absolute left-3 top-0 z-10 origin-top-left -translate-y-1/2 scale-[0.85] bg-white px-1 text-small transition-colors ${labelClass}`}
			>
				Service Area
			</label>

			{/* Chip container — border-2 matches NextUI's bordered variant */}
			<div
				className={`flex min-h-[56px] flex-wrap items-center gap-1.5 rounded-lg border-2 px-3 pb-2 pt-4 transition-colors ${borderClass}`}
				onClick={() => document.getElementById(inputId)?.focus()}
			>
				{value.map((item) => (
					<span
						key={item.id}
						className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-0.5 text-12 text-crm-primary"
					>
						{item.label}
						<button
							type="button"
							onMouseDown={(e) => { e.preventDefault(); remove(item.id); }}
							aria-label={`Remove ${item.label}`}
							className="flex items-center rounded-full transition-colors hover:text-crm-danger focus:outline-none"
						>
							<XMarkIcon className="h-3 w-3" />
						</button>
					</span>
				))}

				<input
					id={inputId}
					value={query}
					onChange={(e) => { setQuery(e.target.value); runSearch(e.target.value); }}
					onKeyDown={handleKeyDown}
					onFocus={() => {
						setFocused(true);
						if (suggestions.length > 0) setOpen(true);
					}}
					onBlur={() => {
						setFocused(false);
						blurRef.current = setTimeout(() => setOpen(false), 120);
					}}
					placeholder={value.length === 0 ? "County or region you serve" : "Add another…"}
					autoComplete="off"
					role="combobox"
					aria-autocomplete="list"
					aria-expanded={open}
					aria-controls={listId}
					className="min-w-[140px] flex-1 bg-transparent text-14 text-foreground outline-none placeholder:text-default-400"
				/>
			</div>

			{isInvalid && errorMessage && (
				<p className="mt-1 px-1 text-tiny text-danger">{errorMessage}</p>
			)}

			{open && suggestions.length > 0 && (
				<ul
					id={listId}
					role="listbox"
					className="absolute z-50 mt-1 w-full overflow-hidden rounded-lg border border-crm-border bg-white shadow-crm-dd"
				>
					{suggestions.map((s, i) => (
						<li
							key={s.id}
							role="option"
							aria-selected={i === activeIndex}
							onMouseDown={(e) => { e.preventDefault(); add(s); }}
							onMouseEnter={() => setActiveIndex(i)}
							className={`cursor-pointer px-3 py-2 text-13 text-crm-text ${i === activeIndex ? "bg-indigo-50 text-crm-primary" : "hover:bg-crm-row"}`}
						>
							{s.label}
						</li>
					))}
				</ul>
			)}
		</div>
	);
}
