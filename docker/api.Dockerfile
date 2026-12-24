FROM oven/bun:1.4.5
WORKDIR /app
COPY . .
RUN bun install --frozen-lockfile
USER bun
EXPOSE 4000
CMD ["bun","apps/api/src/index.ts"]
