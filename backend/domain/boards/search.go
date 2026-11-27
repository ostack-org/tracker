package boards

import (
	"strconv"

	"app/shared/apperr"
)

// SearchRequest finds issues across the organization with the same criteria
// boards use. Agents translate a natural-language request into Criteria.
type SearchRequest struct {
	Criteria Criteria `json:"criteria"`
	Order    string   `json:"order"`  // "updated" (default) or "rank"
	Limit    int      `json:"limit"`  // 1-100, default 25
	Cursor   string   `json:"cursor"` // from a previous page
}

type SearchResult struct {
	Issues []Card  `json:"issues"`
	Next   *string `json:"next"` // cursor for the next page, nil on the last
}

// Page checks the paging and ordering of a search.
func (r SearchRequest) Page() (limit, offset int, err error) {
	limit = r.Limit
	if limit == 0 {
		limit = 25
	}
	if limit < 1 || limit > 100 {
		return 0, 0, apperr.InvalidError("limit: 1-100")
	}
	if r.Cursor != "" {
		n, err := strconv.Atoi(r.Cursor)
		if err != nil || n < 0 || n > 10000 {
			return 0, 0, apperr.InvalidError("invalid cursor")
		}
		offset = n
	}
	switch r.Order {
	case "", "updated", "rank":
	default:
		return 0, 0, apperr.InvalidError(`order must be "updated" or "rank"`)
	}
	return limit, offset, nil
}
