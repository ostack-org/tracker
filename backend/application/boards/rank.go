package boards

import (
	"context"
	"slices"

	"github.com/google/uuid"

	domain "app/domain/boards"
	identity "app/domain/identity"
	spaces "app/domain/spaces"
	"app/shared/apperr"
)

// Rank places issues just above or below another one.
func (s *Service) Rank(ctx context.Context, m identity.Member, in domain.RankRequest) error {
	if err := in.Check(); err != nil {
		return err
	}
	return s.tx(ctx, m, func(t Tx) error {
		repo := t.Boards()
		ids := make([]uuid.UUID, 0, len(in.Issues))
		for _, k := range in.Issues {
			r, err := openIssue(ctx, t, m, k, spaces.Edit, true)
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
		pivot, err := openIssue(ctx, t, m, ref, spaces.View, false)
		if err != nil {
			return err
		}
		if slices.Contains(ids, pivot.ID) {
			return apperr.InvalidError("an issue cannot be ranked relative to itself")
		}
		for attempt := 0; ; attempt++ {
			ranks, err := place(ctx, repo, pivot.ID, in.Before != "", ids)
			if err != nil {
				return err
			}
			if ranks != nil {
				for i, id := range ids {
					if err := repo.SetRank(ctx, id, ranks[i]); err != nil {
						return err
					}
				}
				return nil
			}
			if attempt > 0 {
				return apperr.ConflictError("could not rank; try again")
			}
			if err := repo.Rebalance(ctx); err != nil {
				return err
			}
		}
	})
}

// place finds a rank for each moving issue strictly between the pivot and its
// neighbour, or nil when they would need too many digits.
func place(ctx context.Context, repo domain.Repository, pivot uuid.UUID, before bool, moving []uuid.UUID) ([]string, error) {
	at, err := repo.Rank(ctx, pivot)
	if err != nil {
		return nil, err
	}
	lo, hi := at, at
	if before {
		lo, err = repo.RankBefore(ctx, at, moving)
	} else {
		hi, err = repo.RankAfter(ctx, at, moving)
	}
	if err != nil {
		return nil, err
	}
	return domain.Between(lo, hi, len(moving)), nil
}
