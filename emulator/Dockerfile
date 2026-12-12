FROM node:24-alpine

WORKDIR /app
COPY package.json sensors.json ./
COPY src ./src

USER node
CMD ["node", "src/index.js"]
