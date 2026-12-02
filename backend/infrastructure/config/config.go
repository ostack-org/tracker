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
	DatabaseURL       string // app_tenant
	AuthDatabaseURL   string // app_identity
	JWTSecret         []byte
	AllowRegistration bool
	FilesDir          string // attachments; empty disables uploads
	WebDir            string // the web app; empty serves the API alone
}

func Load() (Config, error) {
	c := Config{
		Addr:            os.Getenv("HTTP_ADDR"),
		DatabaseURL:     os.Getenv("DATABASE_URL"),
		AuthDatabaseURL: os.Getenv("AUTH_DATABASE_URL"),
		JWTSecret:       []byte(os.Getenv("JWT_SECRET")),
		FilesDir:        os.Getenv("FILES_DIR"),
		WebDir:          os.Getenv("WEB_DIR"),
	}
	if c.Addr == "" {
		c.Addr = "127.0.0.1:8080"
	}
	if c.DatabaseURL == "" || c.AuthDatabaseURL == "" {
		return c, errors.New("DATABASE_URL and AUTH_DATABASE_URL are required")
	}
	if len(c.JWTSecret) < 32 {
		return c, errors.New("JWT_SECRET must be at least 32 bytes")
	}
	if v := os.Getenv("ALLOW_REGISTRATION"); v != "" {
		b, err := strconv.ParseBool(v)
		if err != nil {
			return c, fmt.Errorf("ALLOW_REGISTRATION: %w", err)
		}
		c.AllowRegistration = b
	}
	return c, nil
}
