# Builds the site and packs only what the server needs.
# Update the pinned Node version for every Node security release.
FROM node:26-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e AS build
WORKDIR /site
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG SITE_URL=
ARG SITE_LIVE=
ARG ENQUIRY_RETENTION_DAYS=
ENV SITE_URL=$SITE_URL SITE_LIVE=$SITE_LIVE ENQUIRY_RETENTION_DAYS=$ENQUIRY_RETENTION_DAYS ASTRO_TELEMETRY_DISABLED=1
RUN npm run build
# A live build stops here while any [missing fact] is visible.
RUN if [ "$SITE_LIVE" = "true" ]; then npm run slots; fi
RUN npm prune --omit=dev

FROM node:26-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e
WORKDIR /site
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080 ENQUIRY_DIR=/enquiries
COPY --from=build /site/package.json ./
COPY --from=build /site/node_modules ./node_modules
COPY --from=build /site/dist ./dist
COPY --from=build /site/server ./server
COPY --from=build /site/src/lib/enquiries.ts ./src/lib/enquiries.ts
RUN install -d -o node -g node -m 700 /enquiries
USER node
CMD ["node", "server/index.ts"]
