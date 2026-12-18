# Build the app first: npm run build
# The server needs no npm packages at run time, so node_modules is not copied.
FROM node:22-slim
WORKDIR /app
COPY dist ./dist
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
