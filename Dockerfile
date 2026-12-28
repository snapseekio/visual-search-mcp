FROM node:22-alpine

WORKDIR /app

COPY package.json ./
COPY bin ./bin
COPY server.json ./

RUN chmod +x ./bin/visual-search-mcp.mjs

ENTRYPOINT ["node", "./bin/visual-search-mcp.mjs"]
