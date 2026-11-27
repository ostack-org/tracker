package boards

import (
	"math/big"
	"testing"
)

func TestBetween(t *testing.T) {
	for _, c := range []struct {
		lo, hi string
		n      int
	}{{"1024", "2048", 1}, {"1", "2", 3}, {"1", "1.0000001", 5}, {"-1024", "0", 2}, {"1000", "3000", 1}} {
		got := Between(c.lo, c.hi, c.n)
		if len(got) != c.n {
			t.Fatalf("%v: %v", c, got)
		}
		prev, _ := new(big.Rat).SetString(c.lo)
		hi, _ := new(big.Rat).SetString(c.hi)
		for _, s := range got {
			r, ok := new(big.Rat).SetString(s)
			if !ok || r.Cmp(prev) <= 0 || r.Cmp(hi) >= 0 {
				t.Fatalf("%v: %v not ordered", c, got)
			}
			prev = r
		}
	}
	if got := Between("1000", "3000", 1); got[0] != "2000" {
		t.Fatalf("midpoint: %v", got)
	}
	if Between("2", "1", 1) != nil || Between("1", "1.000000000000000000000001", 1) != nil {
		t.Fatal("expected nil")
	}
}
