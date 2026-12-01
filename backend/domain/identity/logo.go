package identity

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"

	"app/shared/apperr"
)

// MaxLogoBytes bounds a logo; it is shown small and kept in the database.
const MaxLogoBytes = 1 << 20

// Logo is an organization's logo image.
type Logo struct {
	SHA256      string
	ContentType string
	Data        []byte
}

// logoTypes are recognised by their signature, never by what the uploader
// claims. SVG is left out: it can carry script.
var logoTypes = []struct {
	contentType string
	match       func([]byte) bool
}{
	{"image/png", prefix("\x89PNG\r\n\x1a\n")},
	{"image/jpeg", prefix("\xff\xd8\xff")},
	{"image/gif", func(b []byte) bool { return prefix("GIF87a")(b) || prefix("GIF89a")(b) }},
	{"image/webp", func(b []byte) bool { return len(b) >= 12 && string(b[:4]) == "RIFF" && string(b[8:12]) == "WEBP" }},
}

func prefix(p string) func([]byte) bool {
	return func(b []byte) bool { return bytes.HasPrefix(b, []byte(p)) }
}

// NewLogo checks an uploaded image and names it by its content.
func NewLogo(data []byte) (Logo, error) {
	if len(data) == 0 || len(data) > MaxLogoBytes {
		return Logo{}, apperr.InvalidError("the logo must be an image of at most 1 MB")
	}
	for _, t := range logoTypes {
		if t.match(data) {
			sum := sha256.Sum256(data)
			return Logo{SHA256: hex.EncodeToString(sum[:]), ContentType: t.contentType, Data: data}, nil
		}
	}
	return Logo{}, apperr.InvalidError("the logo must be a PNG, JPEG, WebP or GIF image")
}
