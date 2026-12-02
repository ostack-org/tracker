# Built from the repository root: the web app in web/ ships in the image.
FROM golang:1.26.11 AS build
WORKDIR /src
COPY backend/go.mod backend/go.sum ./
RUN go mod download
COPY backend/ .
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /server ./cmd/server && mkdir -p /out/data/files

FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=build /server /server
COPY web /web
ENV WEB_DIR=/web
# A fresh named volume mounted here inherits ownership.
COPY --from=build --chown=65532:65532 /out/data /data
ENTRYPOINT ["/server"]
