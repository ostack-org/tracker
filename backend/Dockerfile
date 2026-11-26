FROM golang:1.26.11 AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /server ./cmd/server && mkdir -p /out/data/files

FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=build /server /server
# A fresh named volume mounted here inherits this ownership.
COPY --from=build --chown=65532:65532 /out/data /data
ENTRYPOINT ["/server"]
