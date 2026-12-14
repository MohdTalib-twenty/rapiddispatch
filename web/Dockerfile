FROM node:26-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Next.js fixes the rewrite target at build time
ARG API_URL=http://api:4000
ENV API_URL=$API_URL
RUN npm run build
CMD ["npm", "start"]
