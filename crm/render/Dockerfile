# Velocity render worker image — runs Remotion + headless Chrome to produce
# MP4 versions of the SocialPost composition.
#
# Why Debian (bookworm) instead of Alpine: Remotion bundles Chromium and
# needs a large set of system libraries (libnss, libatk, libcups, fontconfig,
# the ffmpeg runtime, etc.). Alpine is missing/incompatible with several of
# these (musl vs glibc). Debian gives us a clean install path; the image is
# larger but the only thing this container does is render videos.
#
# Bundled tools:
#   • Node 20  — Remotion requires 18+, 20 is current LTS
#   • Chromium dependencies via apt
#   • ffmpeg   — for the audio mux step (Remotion produces silent MP4;
#                we layer Azure voiceover + music on top via ffmpeg)
FROM node:20-bookworm-slim AS base

# Headless Chrome dependency packages. List sourced from Puppeteer/Remotion
# official documentation. fonts-* packages are essential — without them,
# any text we render through CSS that references "Open Sans" or any other
# font falls back to ugly defaults and the render visibly differs from
# the preview.
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    fonts-liberation \
    fonts-noto-color-emoji \
    fonts-open-sans \
    libasound2 \
    libatk-bridge2.0-0 \
    libatk1.0-0 \
    libatspi2.0-0 \
    libc6 \
    libcairo2 \
    libcups2 \
    libdbus-1-3 \
    libdrm2 \
    libexpat1 \
    libgbm1 \
    libgcc-s1 \
    libglib2.0-0 \
    libgtk-3-0 \
    libnspr4 \
    libnss3 \
    libpango-1.0-0 \
    libx11-6 \
    libx11-xcb1 \
    libxcb1 \
    libxcomposite1 \
    libxdamage1 \
    libxext6 \
    libxfixes3 \
    libxrandr2 \
    libxss1 \
    libxtst6 \
    ffmpeg \
    wget \
    xdg-utils \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install Node deps first so Docker caches the npm install layer between
# code changes. Only invalidates when package.json / package-lock.json change.
COPY package.json ./
RUN npm install --no-audit --no-fund

# ── Pre-install headless Chrome at build time ──
# Without this, each fresh worker container downloads Chrome (~91MB,
# ~15-25s) on first render. Doing it at image build means Chrome is
# baked into the layer cache + every container starts ready to render.
# Major win for autoscaling (spinning up a new worker is free of the
# Chrome-download tax).
RUN npx remotion browser ensure

# Now copy source. Composition + render entry. .dockerignore omits the
# node_modules/, out/, and dist/ folders from the host.
COPY tsconfig.json remotion.config.ts ./
COPY src/ ./src/

# ── Pre-bundle the composition at build time ──
# The first call to bundle() webpack-compiles the React composition
# (~5-10s). Doing it here means the worker process can call bundle()
# once on startup and get a cached result instantly. Stored at
# /app/remotion-bundle so render-job.ts can find it.
RUN npx remotion bundle src/index.ts /app/remotion-bundle

# Default command is worker mode — the long-running daemon that pulls
# render jobs from BullMQ and produces MP4s. For smoke tests / demo
# renders, override at run time:
#   docker run --rm velocity-render:latest npx tsx src/render-job.ts \
#     --props=src/demo-props.json --out=/app/out/demo.mp4
CMD ["npx", "tsx", "src/worker.ts"]
