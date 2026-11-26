package boards

import (
	"context"
	"math/big"
	"slices"
	"strings"

	"github.com/google/uuid"

	"app/identity"
	"app/issues"
	"app/platform/apperr"
	"app/platform/db/store"
	"app/spaces"
)

// Ranks are decimals ordered across the organization. Moving an issue gives
// it the midpoint of its new neighbours; when midpoints need more than
// maxScale digits, every rank is spread out again.
const maxScale = 24

type RankInput struct {
	Issues []string `json:"issues"` // keys, kept in this order
	Before string   `json:"before"` // rank them just above this issue
	After  string   `json:"after"`  // or just below this one
}

func (s *Service) Rank(ctx context.Context, m identity.Member, in RankInput) error {
	if len(in.Issues) == 0 || len(in.Issues) > 100 {
		return apperr.InvalidError("issues: 1-100 keys")
	}
	if (in.Before == "") == (in.After == "") {
		return apperr.InvalidError("give exactly one of before and after")
	}
	return s.tx(ctx, m, func(q *store.Queries) error {
		ids := make([]uuid.UUID, 0, len(in.Issues))
		for _, k := range in.Issues {
			r, _, err := issues.Open(ctx, q, m, k, spaces.Edit, true)
			if err != nil {
				return err
			}
			if !slices.Contains(ids, r.ID) {
				ids = append(ids, r.ID)
			}
		}
		ref := in.Before
		if ref == "" {
			ref = in.After
		}
		pivot, _, err := issues.Open(ctx, q, m, ref, spaces.View, false)
		if err != nil {
			return err
		}
		if slices.Contains(ids, pivot.ID) {
			return apperr.InvalidError("an issue cannot be ranked relative to itself")
		}
		for attempt := 0; ; attempt++ {
			ranks, err := place(ctx, q, pivot.ID, in.Before != "", ids, len(ids))
			if err != nil {
				return err
			}
			if ranks != nil {
				for i, id := range ids {
					if err := q.SetRank(ctx, store.SetRankParams{ID: id, Rank: ranks[i]}); err != nil {
						return err
					}
				}
				return nil
			}
			if attempt > 0 {
				return apperr.ConflictError("could not rank; try again")
			}
			if err := q.RebalanceRanks(ctx); err != nil {
				return err
			}
		}
	})
}

// place finds n ranks strictly between the pivot and its neighbour, or nil
// when they would need too many digits.
func place(ctx context.Context, q *store.Queries, pivot uuid.UUID, before bool, moving []uuid.UUID, n int) ([]string, error) {
	rows, err := q.IssueRanks(ctx, []uuid.UUID{pivot})
	if err != nil {
		return nil, err
	}
	if len(rows) == 0 {
		return nil, apperr.ErrNotFound
	}
	p := rows[0].Rank
	var lo, hi string
	if before {
		hi = p
		if lo, err = q.RankBefore(ctx, store.RankBeforeParams{Rank: p, Exclude: moving}); err != nil {
			return nil, err
		}
	} else {
		lo = p
		if hi, err = q.RankAfter(ctx, store.RankAfterParams{Rank: p, Exclude: moving}); err != nil {
			return nil, err
		}
	}
	return between(lo, hi, n), nil
}

// between returns n evenly spaced decimals strictly between lo and hi, using
// as few digits as keep them distinct, or nil if that needs over maxScale.
func between(lo, hi string, n int) []string {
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
