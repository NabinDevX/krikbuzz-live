FROM oven/bun:1.4.5
WORKDIR /app
COPY . .
RUN bun install --frozen-lockfile
USER bun
CMD ["bun","apps/worker/src/index.ts"]
