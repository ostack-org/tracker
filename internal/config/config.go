// Package config reads settings from the environment (see .env.example).
package config

import (
	"errors"
	"fmt"
	"os"
	"strconv"
)

type Config struct {
	Addr              string
	DatabaseURL       string // syncroom_app
	AuthDatabaseURL   string // syncroom_auth
	JWTSecret         []byte
	AllowRegistration bool
}

func Load() (Config, error) {
	c := Config{
		Addr:            os.Getenv("SYNCROOM_ADDR"),
		DatabaseURL:     os.Getenv("SYNCROOM_DATABASE_URL"),
		AuthDatabaseURL: os.Getenv("SYNCROOM_AUTH_DATABASE_URL"),
		JWTSecret:       []byte(os.Getenv("SYNCROOM_JWT_SECRET")),
	}
	if c.Addr == "" {
		c.Addr = "127.0.0.1:8080"
	}
	if c.DatabaseURL == "" || c.AuthDatabaseURL == "" {
		return c, errors.New("SYNCROOM_DATABASE_URL and SYNCROOM_AUTH_DATABASE_URL are required")
	}
	if len(c.JWTSecret) < 32 {
		return c, errors.New("SYNCROOM_JWT_SECRET must be at least 32 bytes")
	}
	if v := os.Getenv("SYNCROOM_ALLOW_REGISTRATION"); v != "" {
		b, err := strconv.ParseBool(v)
		if err != nil {
			return c, fmt.Errorf("SYNCROOM_ALLOW_REGISTRATION: %w", err)
		}
		c.AllowRegistration = b
	}
	return c, nil
}
