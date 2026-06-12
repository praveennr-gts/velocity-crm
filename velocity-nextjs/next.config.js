/** @type {import('next').NextConfig} */
const nextConfig = {
    eslint: { ignoreDuringBuilds: true },
    typescript: { ignoreBuildErrors: true },
    images: {
        loader: process.env.NEXT_PUBLIC_USE_VELOCITY_IMAGE_PROXY === "true" ? "custom" : undefined,
        loaderFile: process.env.NEXT_PUBLIC_USE_VELOCITY_IMAGE_PROXY === "true" ? "./src/utils/imageLoader.js" : undefined
    }
}

module.exports = nextConfig
