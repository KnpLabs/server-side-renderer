FROM node:26.15.1-slim AS base

# Install fonts to support major charsets (Chinese, Japanese, Arabic, Hebrew, Thai and a few others),
# unzip for Puppeteer to extract Chrome, and dumb-init as PID 1
RUN apt-get update \
    && apt-get install -y \
      dumb-init=1.2.5-3 \
      procps=2:4.0.4-9 \
      fonts-ipafont-gothic=00303-23 \
      fonts-wqy-zenhei=0.9.45-8 \
      fonts-thai-tlwg=1:0.7.3-1 \
      fonts-freefont-ttf=20211204+svn4273-2 \
      unzip=6.0-29+deb13u1 \
      --no-install-recommends \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY --chown=1000:1000 package.json package.json
COPY --chown=1000:1000 package-lock.json package-lock.json

# Production dependencies, and Chrome for Testing at the version this Puppeteer
# release targets, so Dependabot bumps of puppeteer update Chrome too.
# Puppeteer's postinstall download is skipped so Chrome is installed once,
# here, along with the system libraries it lists in its deb.deps
# (--install-deps).
ENV PUPPETEER_CACHE_DIR=/opt/puppeteer \
    PUPPETEER_CHROME_HEADLESS_SHELL_SKIP_DOWNLOAD=true
RUN PUPPETEER_SKIP_DOWNLOAD=true npm ci --omit=dev \
    && npm cache clean --force \
    && apt-get update \
    && npx puppeteer browsers install chrome --install-deps \
    && rm -rf /var/lib/apt/lists/* \
    && chown -R 1000:1000 /opt/puppeteer

ENTRYPOINT ["dumb-init", "--"]

################################################################################

FROM base AS dev

RUN PUPPETEER_SKIP_DOWNLOAD=true npm ci \
    && npm cache clean --force

COPY --chown=1000:1000 src/ src/
COPY --chown=1000:1000 scripts/ scripts/
COPY --chown=1000:1000 babel.config.cjs babel.config.cjs

USER 1000

CMD ["npm", "run", "start-dev"]

################################################################################

FROM dev AS build

USER 0

ENV BABEL_ENV=production

RUN npm run build

USER 1000

################################################################################

# Starts from base so the image only ships production dependencies.
FROM base AS prod

ENV NODE_ENV=production

# npm is only needed to install the dependencies: removing it drops its own
# bundled dependencies (tar, glob, minimatch...) from the image.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx

COPY --chown=1000:1000 scripts/ scripts/
COPY --from=build --chown=1000:1000 /app/build/ build/

USER 1000

# Docker Swarm replaces a replica once its health server reports it unhealthy
# three times in a row (see the "Health check" section of the README).
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD ["node", "build/healthcheck.js"]

CMD ["node", "build/index.js"]
