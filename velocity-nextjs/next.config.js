/** @type {import('next').NextConfig} */
const nextConfig = {
    eslint: { ignoreDuringBuilds: true },
    typescript: { ignoreBuildErrors: true },
    images: {
        loader: process.env.NEXT_PUBLIC_USE_VELOCITY_IMAGE_PROXY === "true" ? "custom" : undefined,
        loaderFile: process.env.NEXT_PUBLIC_USE_VELOCITY_IMAGE_PROXY === "true" ? "./src/utils/imageLoader.js" : undefined
    },
    async rewrites() {
        // Only active when DEV_CRM_BASE / DEV_DOTNET_BASE / DEV_PORTFOLIO_BASE are set.
        // On the production server nginx handles all routing before requests reach Next.js,
        // so these rewrites are harmless there but essential for local dev.
        const crmBase      = process.env.DEV_CRM_BASE;      // Fastify  e.g. http://172.18.56.46:3000
        const dotnetBase   = process.env.DEV_DOTNET_BASE;   // .NET     e.g. http://172.18.56.46:5100
        const portfolioBase = process.env.DEV_PORTFOLIO_BASE; // Portfolio e.g. http://172.18.56.46:3001
        if (!crmBase && !dotnetBase && !portfolioBase) return [];

        // afterFiles: Next.js API routes in app/api/** take priority; only requests
        // that don't match an existing route handler are forwarded to the dev server.
        const afterFiles = [];
        if (dotnetBase) {
            afterFiles.push({ source: '/dotnet-api/:path*', destination: `${dotnetBase}/:path*` });
        }
        if (portfolioBase) {
            afterFiles.push({ source: '/portfolio-api/:path*', destination: `${portfolioBase}/:path*` });
        }
        if (crmBase) {
            // Fastify routes are mounted at root (nginx strips /api prefix when proxying).
            // Rewrite /api/contacts → http://...:3000/contacts, etc.
            afterFiles.push({ source: '/api/:path*', destination: `${crmBase}/:path*` });
        }
        return { afterFiles };
    },
}

module.exports = nextConfig
