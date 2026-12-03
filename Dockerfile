# SPDX-FileCopyrightText: 2026 Junctura Contributors
# SPDX-License-Identifier: Apache-2.0
FROM node:24.23.0-bookworm-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f

ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080
WORKDIR /app
COPY --chown=node:node src/ ./src/
COPY --chown=node:node infra/flowable/capability-single.bpmn20.xml ./infra/flowable/capability-single.bpmn20.xml
COPY --chown=node:node scripts/check-health.mjs ./scripts/check-health.mjs
COPY --chown=node:node scripts/init-workflows.mjs ./scripts/init-workflows.mjs
COPY --chown=node:node LICENSE NOTICE THIRD-PARTY.md ./
USER node
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --start-period=3s --retries=3 CMD ["node", "scripts/check-health.mjs"]
CMD ["node", "src/server.mjs"]
