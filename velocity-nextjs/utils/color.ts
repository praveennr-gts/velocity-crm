// Verbatim port of legacy gts.colorpicker.js color helpers.
// Output must match legacy bit-exact — existing broker-website templates depend on these algorithms.

export type Rgb = [number, number, number];
export type Hsb = [number, number, number];

export function hexToRgb(hex: string): Rgb {
	let h = hex.startsWith("#") ? hex.slice(1) : hex;
	let hasAlpha = false;

	if (h.length === 3) {
		h = h.split("").map(x => x + x).join("");
	}
	else if (h.length === 8) {
		hasAlpha = true;
	}

	const intValue = parseInt(h, 16);
	return [
		intValue >>> (hasAlpha ? 24 : 16),
		(intValue & (hasAlpha ? 0x00ff0000 : 0x00ff00)) >>> (hasAlpha ? 16 : 8),
		(intValue & (hasAlpha ? 0x0000ff00 : 0x0000ff)) >>> (hasAlpha ? 8 : 0)
	];
}

export function rgbToHex(r: number, g: number, b: number): string {
	return ((r << 16) + (g << 8) + b).toString(16).padStart(6, "0").toUpperCase();
}

export function rgbToHsb(r: number, g: number, b: number): Hsb {
	const rNormalized = r / 255;
	const gNormalized = g / 255;
	const bNormalized = b / 255;

	const max = Math.max(rNormalized, gNormalized, bNormalized);
	const range = max - Math.min(rNormalized, gNormalized, bNormalized);

	const hue = range === 0
		? 0
		: range && max === rNormalized
			? (gNormalized - bNormalized) / range
			: max === gNormalized
				? 2 + (bNormalized - rNormalized) / range
				: 4 + (rNormalized - gNormalized) / range;

	return [
		60 * (hue < 0 ? hue + 6 : hue),
		max && (range / max) * 100,
		max * 100
	];
}

export function hsbToRgb(h: number, s: number, b: number): Rgb {
	const sNormalized = s / 100;
	const bNormalized = b / 100;

	const k = (n: number) => (n + h / 60) % 6;
	const f = (n: number) => bNormalized * (1 - sNormalized * Math.max(0, Math.min(k(n), 4 - k(n), 1)));

	return [255 * f(5), 255 * f(3), 255 * f(1)];
}

export function lighten(hex: string, alpha: number): string {
	const rgb = hexToRgb(hex);
	const blendFactor = alpha / 100;
	const r = blendFactor * 255 + (1 - blendFactor) * rgb[0];
	const g = blendFactor * 255 + (1 - blendFactor) * rgb[1];
	const b = blendFactor * 255 + (1 - blendFactor) * rgb[2];

	return "#" + rgbToHex(Math.round(r), Math.round(g), Math.round(b));
}

export function brighten(hex: string, s: number, b: number, fixed: boolean): string {
	const rgb = hexToRgb(hex);
	const hsb = rgbToHsb(rgb[0], rgb[1], rgb[2]);

	if (s > 0) {
		if (fixed) {
			hsb[1] = s;
		}
		else {
			hsb[1] += (hsb[1] * s) / 100;
			if (hsb[1] > 100) {
				hsb[1] = 100;
			}
		}
	}

	if (b > 0) {
		if (fixed) {
			hsb[2] = b;
		}
		else {
			hsb[2] += ((100 - hsb[2]) * b) / 100;
			if (hsb[2] > 100) {
				hsb[2] = 100;
			}
		}
	}

	const out = hsbToRgb(hsb[0], hsb[1], hsb[2]);
	return "#" + rgbToHex(Math.round(out[0]), Math.round(out[1]), Math.round(out[2]));
}

export function hexToComplimentary(hex: string): string {
	const stripped = hex.replace("#", "");
	const segmentLength = stripped.length / 3;
	const channelMatches = stripped.match(new RegExp("(.{" + segmentLength + "})", "g"));
	if (!channelMatches) {
		return "#" + stripped.toUpperCase();
	}

	const rgbValues = channelMatches.map(channel =>
		parseInt(stripped.length % 2 ? channel + channel : channel, 16)
	);

	let r = rgbValues[0] / 255;
	let g = rgbValues[1] / 255;
	let b = rgbValues[2] / 255;

	const max = Math.max(r, g, b);
	const min = Math.min(r, g, b);
	const lightness = (max + min) / 2;

	let hue = 0;
	let saturation = 0;

	if (max !== min) {
		const range = max - min;
		saturation = lightness > 0.5 ? range / (2 - max - min) : range / (max + min);

		if (max === r && g >= b) {
			hue = (1.0472 * (g - b)) / range;
		}
		else if (max === r && g < b) {
			hue = (1.0472 * (g - b)) / range + 6.2832;
		}
		else if (max === g) {
			hue = (1.0472 * (b - r)) / range + 2.0944;
		}
		else if (max === b) {
			hue = (1.0472 * (r - g)) / range + 4.1888;
		}
	}

	hue = (hue / 6.2832) * 360;
	hue += 180;
	if (hue > 360) {
		hue -= 360;
	}
	hue /= 360;

	if (saturation === 0) {
		r = g = b = lightness;
	}
	else {
		const hue2rgb = (p: number, q: number, t: number): number => {
			let tNorm = t;
			if (tNorm < 0) {
				tNorm += 1;
			}
			if (tNorm > 1) {
				tNorm -= 1;
			}
			if (tNorm < 1 / 6) {
				return p + (q - p) * 6 * tNorm;
			}
			if (tNorm < 1 / 2) {
				return q;
			}
			if (tNorm < 2 / 3) {
				return p + (q - p) * (2 / 3 - tNorm) * 6;
			}
			return p;
		};

		const q = lightness < 0.5 ? lightness * (1 + saturation) : lightness + saturation - lightness * saturation;
		const p = 2 * lightness - q;

		r = hue2rgb(p, q, hue + 1 / 3);
		g = hue2rgb(p, q, hue);
		b = hue2rgb(p, q, hue - 1 / 3);
	}

	const rOut = Math.round(r * 255);
	const gOut = Math.round(g * 255);
	const bOut = Math.round(b * 255);
	const packed = bOut | (gOut << 8) | (rOut << 16);

	return "#" + (0x1000000 | packed).toString(16).substring(1).toUpperCase();
}

// Legacy 4-color chain from a primary color (brokerwebsiteview.js:269-274).
// Used in Style Guide when user picks a primary; produces [primary, secondary, tertiary, accent].
export function generateFourColorChain(primary: string): [string, string, string, string] {
	return [
		primary,
		lighten(primary, 25),
		lighten(primary, 50),
		brighten(primary, 2, 98, true)
	];
}

// Convert a hex color to the rgb(R, G, B) string format used in --style-color-N CSS variables.
export function hexToRgbString(hex: string): string {
	const [r, g, b] = hexToRgb(hex);
	return `rgb(${r}, ${g}, ${b})`;
}
