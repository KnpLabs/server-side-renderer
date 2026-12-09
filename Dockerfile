FROM node:24.22.1-slim as dev

# Install fonts to support major charsets (Chinese, Japanese, Arabic, Hebrew, Thai and a few others),
# and unzip for Puppeteer to extract Chrome
RUN apt-get update \
    && apt-get install -y \
      procps=2:4.0.2-3 \
      fonts-ipafont-gothic=00303-23 \
      fonts-wqy-zenhei=0.9.45-8 \
      fonts-thai-tlwg=1:0.7.3-1 \
      fonts-kacst=2.01+mry-15 \
      fonts-freefont-ttf=20120503-10 \
      unzip=6.0-28+deb12u1 \
      --no-install-recommends \
    && rm -rf /var/lib/apt/lists/*

ADD https://github.com/Yelp/dumb-init/releases/download/v1.2.1/dumb-init_1.2.1_amd64 /usr/local/bin/dumb-init
RUN chmod +x /usr/local/bin/dumb-init

WORKDIR /app

COPY --chown=1000:1000 src/ src/
COPY --chown=1000:1000 scripts/ scripts/
COPY --chown=1000:1000 package.json package.json
COPY --chown=1000:1000 yarn.lock yarn.lock
COPY --chown=1000:1000 babel.config.cjs babel.config.cjs

# Chrome for Testing, at the version this Puppeteer release targets, so
# Dependabot bumps of puppeteer update Chrome too. Puppeteer's postinstall
# download is skipped so Chrome is installed once, here, along with the system
# libraries it lists in its deb.deps (--install-deps).
ENV PUPPETEER_CACHE_DIR=/opt/puppeteer \
    PUPPETEER_CHROME_HEADLESS_SHELL_SKIP_DOWNLOAD=true
RUN PUPPETEER_SKIP_DOWNLOAD=true yarn install \
    && yarn cache clean \
    && apt-get update \
    && npx puppeteer browsers install chrome --install-deps \
    && rm -rf /var/lib/apt/lists/* \
    && chown -R 1000:1000 /opt/puppeteer

USER 1000

ENTRYPOINT ["dumb-init", "--"]
CMD ["yarn", "start-dev"]

################################################################################

FROM dev as prod

USER 0

ENV BABEL_ENV=production
ENV NODE_ENV=production

RUN yarn build

USER 1000

CMD ["yarn", "start"]
