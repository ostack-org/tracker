package main

import (
	"bytes"
	"image"
	"image/color"
	"image/png"
	"math"
)

// logo draws the demo organization's mark: three fern leaves on a green
// rounded square, as a PNG.
func logo() []byte {
	const size = 128
	img := image.NewRGBA(image.Rect(0, 0, size, size))
	bg := color.RGBA{0x2f, 0x7d, 0x5b, 0xff}
	leaf := color.RGBA{0xe8, 0xf5, 0xe9, 0xff}
	inRounded := func(x, y float64) bool {
		const r, lo, hi = 28.0, 0.0, size
		cx := math.Max(lo+r, math.Min(x, hi-r))
		cy := math.Max(lo+r, math.Min(y, hi-r))
		return (x-cx)*(x-cx)+(y-cy)*(y-cy) <= r*r
	}
	// A leaf is an ellipse around a centre, turned by an angle.
	inLeaf := func(x, y, cx, cy, a, b, angle float64) bool {
		dx, dy := x-cx, y-cy
		sin, cos := math.Sincos(angle)
		u, v := dx*cos+dy*sin, -dx*sin+dy*cos
		return u*u/(a*a)+v*v/(b*b) <= 1
	}
	for y := range size {
		for x := range size {
			fx, fy := float64(x)+0.5, float64(y)+0.5
			if !inRounded(fx, fy) {
				continue
			}
			c := bg
			if inLeaf(fx, fy, 64, 52, 10, 30, 0) ||
				inLeaf(fx, fy, 42, 78, 8, 24, -0.9) ||
				inLeaf(fx, fy, 86, 78, 8, 24, 0.9) ||
				(math.Abs(fx-64) < 2.5 && fy > 60 && fy < 108) {
				c = leaf
			}
			img.Set(x, y, c)
		}
	}
	var b bytes.Buffer
	if err := png.Encode(&b, img); err != nil {
		fail("logo: %v", err)
	}
	return b.Bytes()
}
