# ══════════════════════════════════════════════
# STAGE 1 · Build Frontend
# ══════════════════════════════════════════════
FROM node:20-alpine AS frontend-builder

WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm install

COPY frontend/ ./
RUN npm run build

# ══════════════════════════════════════════════
# STAGE 2 · Install Backend Dependencies
# ══════════════════════════════════════════════
FROM node:20-alpine AS backend-builder

WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm install --omit=dev

# ══════════════════════════════════════════════
# STAGE 3 · Final Production Image
# ══════════════════════════════════════════════
FROM node:20-alpine AS production

LABEL maintainer="NexusOS Team"
LABEL description="NexusOS Docker Control Center - Futuristic Dashboard Demo"
LABEL version="2.1.0"

# Security: create non-root user
RUN addgroup -S nexus && adduser -S nexus -G nexus

WORKDIR /app

# Copy backend
COPY --from=backend-builder /app/backend/node_modules ./backend/node_modules
COPY backend/ ./backend/

# Copy built frontend into backend static folder
COPY --from=frontend-builder /app/frontend/dist ./frontend/dist

# Set permissions
RUN chown -R nexus:nexus /app

USER nexus

ENV NODE_ENV=production
ENV PORT=3001
ENV DOCKER=true

EXPOSE 3001

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3001/api/health || exit 1

WORKDIR /app/backend
CMD ["node", "src/server.js"]
