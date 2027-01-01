# Hourly API
FROM node:20-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app/backend
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
# Build, then keep only runtime packages plus the Prisma CLI (needed to migrate at start).
RUN PRISMA=$(node -p "require('prisma/package.json').version") \
 && npx prisma generate && npm run build \
 && npm prune --omit=dev --no-audit --no-fund \
 && npm install --no-save --no-audit --no-fund prisma@$PRISMA \
 && npx prisma generate && npm cache clean --force
# The app looks for backups in ../backups; keep them with the data.
RUN mkdir -p /data && chown node:node /data && ln -s /data/backups /app/backups
ENV NODE_ENV=production HOST=0.0.0.0 PORT=5000 DATABASE_URL=file:/data/prod.db
USER node
EXPOSE 5000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s CMD ["node", "-e", "fetch('http://127.0.0.1:5000/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
ENTRYPOINT ["sh", "docker-entrypoint.sh"]
CMD ["node", "dist/index.js"]
