FROM golang:1.26.11 AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY cmd cmd
COPY internal internal
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /syncroomd ./cmd/syncroomd

FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=build /syncroomd /syncroomd
ENTRYPOINT ["/syncroomd"]
