# Image used for building dependencies
FROM node:24.22.1-trixie-slim AS builder
ENV GITHUB_REPOSITORY=openstad/openstad-headless

LABEL org.opencontainers.image.source=https://github.com/${GITHUB_REPOSITORY}

ARG OPENSTAD_VERSION
LABEL version=$OPENSTAD_VERSION

# Create app directory
WORKDIR /opt/openstad-headless

# Install all base dependencies and clean up unnecessary files after installation
RUN apt-get update && \
    apt-get install -y python3 make cmake git bash g++ && \
    apt-get clean && \
    rm -rf /var/lib/apt/lists/*

RUN npm update -g npm

# Install safe-chain to prevent installing malware through npm
RUN npm i -g @aikidosec/safe-chain && safe-chain setup-ci
# setup-ci only wires PATH via GITHUB_PATH/TF_BUILD/BASH_ENV, which don't exist inside
# a docker build. Add the shims dir manually so npm routes through safe-chain and its
# --safe-chain-* flags are consumed (otherwise npm 12 fails them with EUNKNOWNCONFIG).
ENV PATH="/root/.safe-chain/shims:/root/.safe-chain/bin:${PATH}"

# Install app dependencies
COPY --chown=node:node package*.json .
# patch-package's postinstall (triggered by npm ci below) needs this present first
COPY --chown=node:node patches/ ./patches
# Bundle all packages during build, only the installed ones will persist
COPY --chown=node:node packages/ ./packages
COPY --chown=node:node apps/ ./apps
COPY --chown=node:node vendor/ ./vendor

RUN npm config set fetch-retry-maxtimeout 300000
RUN npm config set fetch-retry-mintimeout 60000
RUN npm config set fetch-timeout 300000
RUN npm config set legacy-peer-deps true
# npm 12 defaults allow-git to "none", blocking git dependencies (e.g. image-steam).
# "root" allows only git deps declared in our own workspace package.json files.
RUN npm config set allow-git root
# npm 12 blocks dependency install scripts by default; native builds (sharp, sqlite3,
# bcrypt, ...) need them. Run all scripts like npm 11 did; safe-chain still scans for malware.
RUN npm config set dangerously-allow-all-scripts true

ARG BUILD_ENV=production
ENV BUILD_ENV=${BUILD_ENV}

# set Cypress cache to a writable temp path (avoids issues with /root/.cache)
ENV CYPRESS_CACHE_FOLDER=/tmp/CypressCache

RUN npm ci --include=optional --safe-chain-skip-minimum-package-age

# Build plugin-loader (TypeScript → dist/) before app builds need it
RUN npm run build --if-present -w packages/plugin-loader

# Minimal target for update-lock. It only serves to update the lock file.
FROM node:24.22.1-trixie-slim AS update-lock
WORKDIR /opt/openstad-headless
RUN npm update -g npm
# Install safe-chain so --safe-chain-skip-minimum-package-age is recognized when updating the lock file
RUN npm i -g @aikidosec/safe-chain && safe-chain setup-ci
# See builder stage: setup-ci does not modify PATH inside a docker build, so wire it manually.
ENV PATH="/root/.safe-chain/shims:/root/.safe-chain/bin:${PATH}"
# npm 12 blocks git deps by default; allow those declared in our workspace package.json files.
RUN npm config set allow-git root
# npm 12 blocks install scripts by default; run them so native modules build.
RUN npm config set dangerously-allow-all-scripts true
CMD ["sh", "-lc", "rm -rf node_modules && npm run update-lock"]

FROM builder AS base

ARG APP
ENV WORKSPACE=apps/${APP}

RUN npm run build-packages --if-present -w $WORKSPACE

RUN npm cache clean --force

# Remove all folders from ./apps except the one specified by APP
RUN find ./apps -mindepth 1 -maxdepth 1 -type d ! -name "${APP}" -exec rm -rf {} +
# Prune reinstalls from the reviewed lock file; like npm ci it may skip the
# safe-chain minimum-age check when it needs to re-download tarballs.
RUN npm prune --ws --safe-chain-skip-minimum-package-age
RUN if [ "${APP}" = "image-server" ]; then \
      SHARP_VERSION="$(node -p "const p=require('./package-lock.json').packages; const s=p['node_modules/image-steam/node_modules/sharp']||p['node_modules/sharp']; if(!s||!s.version) throw new Error('sharp not in lockfile'); s.version")" && \
      [ -n "${SHARP_VERSION}" ] && \
      BUILD_ARCH="$(uname -m)" && \
      SHARP_CPU="$(case "${BUILD_ARCH}" in \
        amd64|x86_64) echo "x64" ;; \
        arm64|aarch64) echo "arm64" ;; \
        armv7l|armv6l) echo "arm" ;; \
        *) echo "${BUILD_ARCH}" ;; \
      esac)" && \
      npm install --no-save --package-lock=false --include=optional --os=linux --libc=glibc --cpu="${SHARP_CPU}" --safe-chain-skip-minimum-package-age "sharp@${SHARP_VERSION}" && \
      node -e "require('sharp')"; \
    fi


# Development image
FROM base AS development
ENV NODE_ENV=${NODE_ENV:-development}
ARG OPENSTAD_VERSION
ENV OPENSTAD_VERSION=$OPENSTAD_VERSION
ENV NEXT_PUBLIC_OPENSTAD_VERSION=$OPENSTAD_VERSION

# Create app directory
WORKDIR /opt/openstad-headless

# Generate and store release ID dynamically
# Alleen uitvoeren voor de cms-server
RUN if [ "$APP" = "cms-server" ]; then \
      releaseId=$(node -e "console.log(require('./apps/cms-server/apos-build/release-id.json').releaseId)"); \
      echo "APOS_RELEASE_ID=$releaseId" >> /opt/openstad-headless/.env; \
    else \
      echo "Skipping APOS_RELEASE_ID for $APP"; \
    fi

CMD ["npm", "run", "dev", "-w", "${WORKSPACE}"]

# Prepare production
FROM base AS prepare-production
ARG NODE_ENV
ENV NODE_ENV=${NODE_ENV:-production}
ARG OPENSTAD_VERSION
ENV OPENSTAD_VERSION=$OPENSTAD_VERSION
ENV NEXT_PUBLIC_OPENSTAD_VERSION=$OPENSTAD_VERSION
RUN npm run build --if-present -w $WORKSPACE
RUN npm prune --ws --production --safe-chain-skip-minimum-package-age
RUN if [ "${APP}" = "image-server" ]; then \
      SHARP_VERSION="$(node -p "const p=require('./package-lock.json').packages; const s=p['node_modules/image-steam/node_modules/sharp']||p['node_modules/sharp']; if(!s||!s.version) throw new Error('sharp not in lockfile'); s.version")" && \
      [ -n "${SHARP_VERSION}" ] && \
      BUILD_ARCH="$(uname -m)" && \
      SHARP_CPU="$(case "${BUILD_ARCH}" in \
        amd64|x86_64) echo "x64" ;; \
        arm64|aarch64) echo "arm64" ;; \
        armv7l|armv6l) echo "arm" ;; \
        *) echo "${BUILD_ARCH}" ;; \
      esac)" && \
      npm install --no-save --package-lock=false --include=optional --os=linux --libc=glibc --cpu="${SHARP_CPU}" --safe-chain-skip-minimum-package-age "sharp@${SHARP_VERSION}" && \
      node -e "require('sharp')"; \
    fi

# Release image
FROM node:24.22.1-trixie-slim AS release
ARG APP
ARG PORT
ARG NODE_ENV

ARG OPENSTAD_VERSION
ENV WORKSPACE=apps/${APP}
ENV NODE_ENV=${NODE_ENV:-production}
ENV OPENSTAD_VERSION=$OPENSTAD_VERSION

WORKDIR /opt/openstad-headless

# Install only necessary system dependencies for runtime and clean up unnecessary files
RUN apt-get update && \
    apt-get upgrade -y && \
    apt-get install -y netcat-traditional && \
    apt-get clean && \
    rm -rf /var/lib/apt/lists/*

# Copy the built app from the prepare-production stage
COPY --from=prepare-production --chown=node:node /opt/openstad-headless/apps/${APP} ./apps/${APP}
COPY --from=prepare-production --chown=node:node /opt/openstad-headless/node_modules ./node_modules
COPY --from=prepare-production --chown=node:node /opt/openstad-headless/package.json ./package.json

USER node

EXPOSE ${PORT}

CMD ["npm", "run", "start", "-w", "${WORKSPACE}"]

# Release image with additional packages if needed
FROM release AS release-with-packages

ARG OPENSTAD_VERSION
ENV OPENSTAD_VERSION=$OPENSTAD_VERSION
ENV WORKSPACE=apps/${APP}
ENV NODE_ENV=${NODE_ENV:-production}

WORKDIR /opt/openstad-headless

# Copy the shared packages from the prepare-production stage
COPY --from=prepare-production --chown=node:node /opt/openstad-headless/packages ./packages

USER node

EXPOSE ${PORT}

# Run the application
CMD ["npm", "run", "start", "-w", "${WORKSPACE}"]
