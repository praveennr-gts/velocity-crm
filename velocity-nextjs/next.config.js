// Fail loud at startup on missing required server env vars. Without this a missing
// value fails silently downstream — e.g. the MLS Integration page needs
// ADMIN_API_ENDPOINT to reach the legacy Admin API; if it's unset the proxy routes
// return opaque 500s and the page just shows "No records found". See .env.example.
const REQUIRED_ENV = ["ADMIN_API_ENDPOINT", "VELOCITY_API_ENDPOINT", "NEXTAUTH_SECRET"];
const missingEnv = REQUIRED_ENV.filter((key) => !process.env[key]);
if (missingEnv.length > 0) {
    console.error(
        `\n✖  velocity-nextjs: missing required env var(s): ${missingEnv.join(", ")}.\n` +
        "   MLS Integration data needs ADMIN_API_ENDPOINT; auth needs NEXTAUTH_SECRET.\n" +
        "   Copy velocity-nextjs/.env.example to .env.local and fill these in.\n"
    );
    // Fail the process rather than start silently broken — a bad deploy should not boot.
    process.exit(1);
}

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
            // Enumerate Fastify routes explicitly — a catch-all /api/:path* would intercept
            // /api/auth/* (NextAuth) and forward it to Fastify, causing 401 "Missing Bearer token".
            // Nginx strips the /api prefix when proxying, so /api/contacts → Fastify /contacts.
            const fastifyRoutes = [
                'contacts', 'people', 'sync', 'sync-token', 'dismissed',
                'events', 'listings', 'activities', 'leads', 'notes',
                'social-posts', 'social-accounts', 'deals', 'tasks',
                'calendar', 'agents', 'admin', 'health',
            ];
            for (const route of fastifyRoutes) {
                afterFiles.push({ source: `/api/${route}`, destination: `${crmBase}/${route}` });
                afterFiles.push({ source: `/api/${route}/:path*`, destination: `${crmBase}/${route}/:path*` });
            }
        }
        return { afterFiles };
    },
}

module.exports = nextConfig
