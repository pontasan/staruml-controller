FROM node:24-bookworm-slim
WORKDIR /opt/controller
COPY package.json api-handler.js ddl-generator.js ./
COPY handlers ./handlers
COPY bridge ./bridge
USER node
CMD ["node", "bridge/server.js"]
