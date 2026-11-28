package memory

import (
	"context"
	"time"

	domain "app/domain/memory"
)

// Consolidator tidies memory in the background, as the domain's
// consolidation policy says.
type Consolidator struct{ keeper domain.Housekeeper }

func NewConsolidator(k domain.Housekeeper) *Consolidator { return &Consolidator{keeper: k} }

// Once consolidates memory one time.
func (c *Consolidator) Once(ctx context.Context) (domain.Consolidated, error) {
	return c.keeper.Consolidate(ctx, domain.CandidateTTL)
}

// Run consolidates every ConsolidationEvery until ctx ends, telling report
// what each round did.
func (c *Consolidator) Run(ctx context.Context, report func(domain.Consolidated, error)) {
	t := time.NewTicker(domain.ConsolidationEvery)
	defer t.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-t.C:
			report(c.Once(ctx))
		}
	}
}
