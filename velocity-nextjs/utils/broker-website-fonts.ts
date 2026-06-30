// Font options used across broker website style components.
// Mirrors legacy constants.ts FONT_OPTIONS — frozen contract.

export interface FontOption {
	value: string;
	label: string;
}

export const FONT_OPTIONS: FontOption[] = [
	{ value: "Arial, Helvetica, sans-serif", label: "Arial" },
	{ value: "Calibri, Candara, Segoe, 'Segoe UI', Optima, Arial, sans-serif", label: "Calibri" },
	{ value: "Georgia, serif", label: "Georgia" },
	{ value: "'Gothic A1', Arial, sans-serif", label: "Gothic A1" },
	{ value: "Helvetica, Arial, sans-serif", label: "Helvetica" },
	{ value: "Inter, ui-sans-serif, system-ui", label: "Inter" },
	{ value: "Lato, 'Segoe UI', Arial, sans-serif", label: "Lato" },
	{ value: "'Courier New', Courier, monospace", label: "Monospace" },
	{ value: "Montserrat, 'Segoe UI', Arial, sans-serif", label: "Montserrat" },
	{ value: "'Open Sans', 'Segoe UI', Arial, sans-serif", label: "Open Sans" },
	{ value: "'Playfair Display', Georgia, serif", label: "Playfair Display" },
	{ value: "Poppins, 'Segoe UI', Arial, sans-serif", label: "Poppins" },
	{ value: "Roboto, 'Segoe UI', Arial, sans-serif", label: "Roboto" },
	{ value: "system-ui, -apple-system, sans-serif", label: "System" },
	{ value: "'Times New Roman', Times, serif", label: "Times New Roman" },
	{ value: "Verdana, Geneva, sans-serif", label: "Verdana" },
];

export function getFontOptions(brandFonts?: FontOption[]): FontOption[] {
	const base = [...FONT_OPTIONS].sort((a, b) => a.label.localeCompare(b.label));
	if (!brandFonts || brandFonts.length === 0) {
		return base;
	}
	const brand = [...brandFonts].sort((a, b) => a.label.localeCompare(b.label));
	return [...brand, ...base];
}
