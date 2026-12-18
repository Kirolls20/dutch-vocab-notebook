# Builds the app and runs it with server.mjs.
# The server needs no npm packages at run time, so node_modules is not in the final image.
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html tsconfig*.json vite.config.ts vite-plugin-*.ts ./
COPY public ./public
COPY server ./server
COPY src ./src
RUN npm run build

FROM node:22-slim
WORKDIR /app
COPY --from=build /app/dist ./dist
COPY server ./server
COPY server.mjs ./
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3000
ENV DATA_DIR=/data
RUN mkdir -p /data
VOLUME /data
EXPOSE 3000
CMD ["node", "server.mjs"]
