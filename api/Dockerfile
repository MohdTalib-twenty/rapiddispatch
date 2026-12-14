FROM node:26-alpine
WORKDIR /app
# Copy the package files first, so Docker reuses the install step when only code changes
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
CMD ["npx", "tsx", "src/server.ts"]
