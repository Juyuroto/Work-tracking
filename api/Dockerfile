FROM golang:1.27-alpine AS build
WORKDIR /src
ENV CGO_ENABLED=0
COPY go.mod go.sum ./
RUN --mount=type=cache,target=/go/pkg/mod go mod download
COPY api ./api
COPY scripts ./scripts
RUN --mount=type=cache,target=/go/pkg/mod --mount=type=cache,target=/root/.cache/go-build \
    go build -trimpath -ldflags="-s -w" -o /out/api ./api/cmd/api \
    && go build -trimpath -ldflags="-s -w" -o /out/import-v1 ./scripts

FROM gcr.io/distroless/static:nonroot
COPY --from=build /out/api /out/import-v1 /
EXPOSE 8080
ENTRYPOINT ["/api"]
