export default function imageProxyLoader(nextJsParams) {
	const {
		src, width, height, quality, bestfit, permitphotoenlargement, fallback
	} = nextJsParams;
 
	// add more features here if needed like bestfit
 
	let srcImage = src;

	if (!src) {
		return fallback || "";
	}
 
	if (src.includes("/assets/")) {
		return srcImage;
	}
 
	return `${process.env.NEXT_PUBLIC_VELOCITY_IMAGE_PROXY_URL}${encodeURIComponent(src)}?w=${width}&h=${height}&q=${quality || 75}&bestfit=${bestfit}&permitphotoenlargement=${permitphotoenlargement}`;
}
