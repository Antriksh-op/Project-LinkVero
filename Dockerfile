FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json* ./
COPY packages ./packages
COPY apps/signalling-server ./apps/signalling-server
RUN npm install --ignore-scripts
RUN npm run build --workspace=@linkvero/shared \
 && npm run build --workspace=@linkvero/security \
 && npm run build --workspace=@linkvero/signalling-server
EXPOSE 8443
CMD ["node", "apps/signalling-server/dist/server.js"]
