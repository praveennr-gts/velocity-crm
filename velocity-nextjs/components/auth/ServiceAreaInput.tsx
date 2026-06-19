"use client";

// ── Primary Service Area autocomplete ────────────────────────────────────────
// A lightweight county/region combobox for the register form. Mirrors the
// legacy "Primary Service Area" field (type-ahead of counties/regions).
//
// Data source: the existing .NET location-suggest endpoint, reached through the
// dev rewrite at /dotnet-api/* (nginx in prod). We deliberately call fetch()
// directly here instead of crmApi.getLocationSuggest — that shared helper calls
// useAuth().logout() and hard-redirects to /login on a 401, which is exactly the
// wrong behaviour on an unauthenticated auth screen. If the endpoint is
// unreachable (no backend, 401, 5xx, network error), we fall back to filtering a
// bundled county/region list so the type-ahead still works; live API results
// always take precedence. Whatever the user types is kept as the value either
// way, so the field also degrades to plain free text.

import React from "react";
import { Input } from "@nextui-org/input";
import { SERVICE_AREAS } from "@/lib/auth/serviceAreas";

interface Suggestion {
	id: string;
	label: string;
}

// The grouped response may arrive PascalCase (raw .NET) or camelCase (proxied),
// so read both. We surface Counties first, then Regions — the two buckets that
// match a "service area".
function parseSuggestions(json: unknown): Suggestion[] {
	const root = (json ?? {}) as Record<string, unknown>;
	const pick = (a: string, b: string) => (root[a] ?? root[b] ?? []) as Array<Record<string, unknown>>;
	const groups = [...pick("Counties", "counties"), ...pick("Regions", "regions")];
	const seen = new Set<string>();
	const out: Suggestion[] = [];
	for (const item of groups) {
		const label = String(item.DisplayName ?? item.displayName ?? item.Name ?? item.name ?? "").trim();
		if (!label || seen.has(label.toLowerCase())) continue;
		seen.add(label.toLowerCase());
		out.push({ id: String(item.Id ?? item.id ?? label), label });
		if (out.length >= 8) break;
	}
	return out;
}

// Returns null on failure so the caller can fall back to the bundled list.
// A successful (even empty) response is authoritative and short-circuits it.
async function fetchServiceAreas(keyword: string, signal: AbortSignal): Promise<Suggestion[] | null> {
	try {
		const res = await fetch(
			`/dotnet-api/api/location/suggest?keyword=${encodeURIComponent(keyword)}&includeAgent=false`,
			{ signal, headers: { Accept: "application/json" } },
		);
		if (!res.ok) return null; // 401/404/5xx → fall back to bundled list
		return parseSuggestions(await res.json());
	} catch {
		return null; // network error / aborted → fall back to bundled list
	}
}

// Substring, case-insensitive match against the bundled list (deduped — many
// county names repeat across states), capped to keep the dropdown tidy.
function localSuggest(keyword: string): Suggestion[] {
	const q = keyword.trim().toLowerCase();
	const seen = new Set<string>();
	const out: Suggestion[] = [];
	for (const name of SERVICE_AREAS) {
		if (!name.toLowerCase().includes(q) || seen.has(name.toLowerCase())) continue;
		seen.add(name.toLowerCase());
		out.push({ id: name, label: name });
		if (out.length >= 8) break;
	}
	return out;
}

interface ServiceAreaInputProps {
	value: string;
	onValueChange: (value: string) => void;
	isInvalid?: boolean;
	errorMessage?: string;
}

export default function ServiceAreaInput({ value, onValueChange, isInvalid, errorMessage }: ServiceAreaInputProps) {
	const [suggestions, setSuggestions] = React.useState<Suggestion[]>([]);
	const [open, setOpen]               = React.useState(false);
	const [focused, setFocused]         = React.useState(false);
	const [activeIndex, setActiveIndex] = React.useState(-1);
	const listId = React.useId();
	const tipId  = React.useId();

	const debounceRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
	const abortRef    = React.useRef<AbortController | null>(null);
	const blurRef     = React.useRef<ReturnType<typeof setTimeout> | null>(null);

	React.useEffect(() => {
		// Clean up any pending timers/requests on unmount.
		return () => {
			if (debounceRef.current) clearTimeout(debounceRef.current);
			if (blurRef.current) clearTimeout(blurRef.current);
			abortRef.current?.abort();
		};
	}, []);

	const runSearch = (keyword: string) => {
		if (debounceRef.current) clearTimeout(debounceRef.current);
		abortRef.current?.abort();

		if (keyword.trim().length < 2) {
			setSuggestions([]);
			setOpen(false);
			return;
		}
		debounceRef.current = setTimeout(async () => {
			const ctrl = new AbortController();
			abortRef.current = ctrl;
			const api = await fetchServiceAreas(keyword.trim(), ctrl.signal);
			if (ctrl.signal.aborted) return;
			// Live results win; on a failed request fall back to the bundled list.
			const results = api ?? localSuggest(keyword);
			setSuggestions(results);
			setActiveIndex(-1);
			setOpen(results.length > 0);
		}, 250);
	};

	const handleChange = (v: string) => {
		onValueChange(v);
		runSearch(v);
	};

	const choose = (s: Suggestion) => {
		onValueChange(s.label);
		setSuggestions([]);
		setOpen(false);
		setActiveIndex(-1);
	};

	const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
		if (!open || suggestions.length === 0) return;
		if (e.key === "ArrowDown") {
			e.preventDefault();
			setActiveIndex((i) => (i + 1) % suggestions.length);
		} else if (e.key === "ArrowUp") {
			e.preventDefault();
			setActiveIndex((i) => (i <= 0 ? suggestions.length - 1 : i - 1));
		} else if (e.key === "Enter" && activeIndex >= 0) {
			e.preventDefault();
			choose(suggestions[activeIndex]);
		} else if (e.key === "Escape") {
			setOpen(false);
		}
	};

	return (
		// Focus handlers live on the wrapper, not the NextUI Input: React's
		// onFocus/onBlur bubble (focusin/focusout), so the container reliably
		// detects focus on the inner input even though NextUI doesn't forward the
		// raw handlers. mousedown+preventDefault on options keeps the input focused
		// through a click, so picking a suggestion doesn't trigger onBlur.
		<div
			className="relative"
			onFocus={() => { setFocused(true); if (suggestions.length > 0) setOpen(true); }}
			onBlur={() => { setFocused(false); blurRef.current = setTimeout(() => setOpen(false), 120); }}
		>
			{/* Focus-revealed tooltip carrying the field guidance (replaces a static
			    description so it only shows while the user is in the field). Sits
			    above the input; the suggestions list opens below, so they never
			    collide. */}
			{focused && (
				<div
					id={tipId}
					role="tooltip"
					className="pointer-events-none absolute bottom-full left-0 z-50 mb-2 w-max max-w-[260px] rounded-md border border-crm-border bg-white px-3 py-2 text-12 leading-snug text-crm-text shadow-crm-dd"
				>
					Enter the county or region for the primary area that you service.
					<span aria-hidden className="absolute -bottom-1 left-6 h-2 w-2 rotate-45 border-b border-r border-crm-border bg-white" />
				</div>
			)}

			<Input
				value={value}
				onValueChange={handleChange}
				onKeyDown={handleKeyDown}
				isInvalid={isInvalid}
				errorMessage={errorMessage}
				color="primary"
				variant="bordered"
				radius="sm"
				label="Primary Service Area"
				name="serviceArea"
				placeholder="County or region you serve"
				autoComplete="off"
				role="combobox"
				aria-autocomplete="list"
				aria-expanded={open}
				aria-controls={listId}
				aria-describedby={focused ? tipId : undefined}
			/>
			{open && suggestions.length > 0 && (
				<ul
					id={listId}
					role="listbox"
					className="absolute z-50 mt-1 w-full overflow-hidden rounded-md border border-crm-border bg-white shadow-crm-dd"
				>
					{suggestions.map((s, i) => (
						<li
							key={s.id}
							role="option"
							aria-selected={i === activeIndex}
							// onMouseDown (not onClick) fires before the input blur closes the list.
							onMouseDown={(e) => { e.preventDefault(); choose(s); }}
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
