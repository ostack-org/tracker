package boards

import (
	"math/big"
	"strings"

	"app/shared/apperr"
)

// Ranks are decimals ordered across the organization. Moving an issue gives
// it the midpoint of its new neighbours; when midpoints need more than
// maxScale digits, every rank is spread out again.
const maxScale = 24

type RankRequest struct {
	Issues []string `json:"issues"` // keys, kept in this order
	Before string   `json:"before"` // rank them just above this issue
	After  string   `json:"after"`  // or just below this one
}

func (r RankRequest) Check() error {
	if len(r.Issues) == 0 || len(r.Issues) > 100 {
		return apperr.InvalidError("issues: 1-100 keys")
	}
	if (r.Before == "") == (r.After == "") {
		return apperr.InvalidError("give exactly one of before and after")
	}
	return nil
}

// Between returns n evenly spaced decimals strictly between lo and hi, using
// as few digits as keep them distinct, or nil if that needs over maxScale.
func Between(lo, hi string, n int) []string {
	a, ok1 := new(big.Rat).SetString(lo)
	b, ok2 := new(big.Rat).SetString(hi)
	if !ok1 || !ok2 || a.Cmp(b) >= 0 {
		return nil
	}
	step := new(big.Rat).Quo(new(big.Rat).Sub(b, a), big.NewRat(int64(n+1), 1))
	for scale := max(digits(lo), digits(hi)); scale <= maxScale; scale++ {
		out := make([]string, n)
		prev := a
		ok := true
		for i := range n {
			v := new(big.Rat).Add(a, new(big.Rat).Mul(step, big.NewRat(int64(i+1), 1)))
			s := v.FloatString(scale)
			if strings.Contains(s, ".") {
				s = strings.TrimRight(strings.TrimRight(s, "0"), ".")
			}
			r, _ := new(big.Rat).SetString(s)
			if r.Cmp(prev) <= 0 || r.Cmp(b) >= 0 {
				ok = false
				break
			}
			out[i], prev = s, r
		}
		if ok {
			return out
		}
	}
	return nil
}

func digits(s string) int {
	if i := strings.IndexByte(s, '.'); i >= 0 {
		return len(s) - i - 1
	}
	return 0
}
