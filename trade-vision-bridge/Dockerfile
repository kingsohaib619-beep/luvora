# Build the upstream Rust/N-API candle client from a pinned source revision.
FROM rust:1-bookworm AS build
RUN apt-get update && apt-get install -y --no-install-recommends git pkg-config libssl-dev \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /src
RUN git clone https://github.com/ChipaDevTeam/BinaryOptionsTools-v2.git . \
  && git checkout c28206fda9910848b357e750efed1b4990892da9
RUN cargo build -p binary_options_tools_napi --release

FROM node:22-bookworm-slim
ENV NODE_ENV=production
ENV PORT=8080
WORKDIR /app
RUN mkdir -p /app/node_modules/binary-options-tools
COPY --from=build /src/target/release/libbinary_options_tools_napi.so /app/node_modules/binary-options-tools/binary-options-tools.node
COPY --from=build /src/nodejs/index.js /app/node_modules/binary-options-tools/index.js
COPY --from=build /src/LICENSE /app/node_modules/binary-options-tools/LICENSE
COPY server.js /app/server.js
USER node
EXPOSE 8080
CMD ["node", "/app/server.js"]
