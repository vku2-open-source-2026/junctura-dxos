# SPDX-FileCopyrightText: 2026 Junctura Contributors
# SPDX-License-Identifier: Apache-2.0
FROM node:24.23.0-bookworm-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f AS builder

WORKDIR /console
COPY console/package.json console/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY console/ ./
COPY scripts/console-notices.mjs /scripts/console-notices.mjs
RUN npm run build
RUN chmod -R a+rX dist

FROM nginx:stable-bookworm@sha256:552e7481ca93ffccd046aa658dbbed22caefbc09c66fa7cd247cbb90b8a5c609 AS runtime

COPY console/nginx/nginx.conf /etc/nginx/nginx.conf
COPY console/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY console/nginx/proxy.conf /etc/nginx/snippets/console-proxy.conf
COPY --from=builder /console/dist/ /usr/share/nginx/html/
COPY LICENSE NOTICE THIRD-PARTY.md /usr/share/licenses/junctura/

USER nginx
EXPOSE 3000
CMD ["nginx", "-g", "daemon off;"]
