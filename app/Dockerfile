# Image for Azure App Service (container) or Azure Container Apps.
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts && npm rebuild esbuild
COPY . .
# The deployable build: Entra only, no demo pages. The image fails to build if any development code is left in it.
RUN npm run build:uat

FROM node:24-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY --from=build /app/dist-uat ./dist
COPY db ./db
COPY server.mjs ./
COPY scripts/migrate.mjs ./scripts/
USER node
EXPOSE 8080
CMD ["node", "server.mjs"]
