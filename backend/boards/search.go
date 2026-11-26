package boards

import (
	"context"
	"strconv"

	"app/identity"
	"app/platform/apperr"
	"app/platform/db/store"
)

// SearchInput finds issues across the organization with the same criteria
// boards use. Agents translate a natural-language request into Criteria.
type SearchInput struct {
	Criteria Criteria `json:"criteria"`
	Order    string   `json:"order"`  // "updated" (default) or "rank"
	Limit    int      `json:"limit"`  // 1-100, default 25
	Cursor   string   `json:"cursor"` // from a previous page
}

type SearchResult struct {
	Issues []Card  `json:"issues"`
	Next   *string `json:"next"` // cursor for the next page, nil on the last
}

func (s *Service) Search(ctx context.Context, m identity.Member, in SearchInput) (SearchResult, error) {
	out := SearchResult{Issues: []Card{}}
	if in.Limit == 0 {
		in.Limit = 25
	}
	if in.Limit < 1 || in.Limit > 100 {
		return out, apperr.InvalidError("limit: 1-100")
	}
	off := 0
	if in.Cursor != "" {
		n, err := strconv.Atoi(in.Cursor)
		if err != nil || n < 0 || n > 10000 {
			return out, apperr.InvalidError("invalid cursor")
		}
		off = n
	}
	switch in.Order {
	case "", "updated", "rank":
	default:
		return out, apperr.InvalidError(`order must be "updated" or "rank"`)
	}
	err := s.tx(ctx, m, func(q *store.Queries) error {
		c, err := normalize(ctx, q, in.Criteria)
		if err != nil {
			return err
		}
		p := c.params(m)
		p.MaxLevel = 10
		p.Recent = in.Order != "rank"
		p.Lim, p.Off = int32(in.Limit+1), int32(off)
		cs, _, err := cards(ctx, q, p, nil)
		if err != nil {
			return err
		}
		if len(cs) > in.Limit {
			cs = cs[:in.Limit]
			next := strconv.Itoa(off + in.Limit)
			out.Next = &next
		}
		out.Issues = cs
		return nil
	})
	return out, err
}
