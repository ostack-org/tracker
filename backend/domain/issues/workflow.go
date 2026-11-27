package issues

import (
	"slices"
	"strconv"
	"strings"

	"github.com/google/uuid"

	"app/shared/apperr"
)

type Transition struct {
	ID       uuid.UUID `json:"id"`
	Name     string    `json:"name"`
	ToStatus Status    `json:"to_status"`
}

// PickTransition finds the transition named by id, name or target status name
// among those available from a status.
func PickTransition(available []Transition, ref, from string) (Transition, error) {
	i := slices.IndexFunc(available, func(t Transition) bool {
		return t.ID.String() == ref || strings.EqualFold(t.Name, ref) || strings.EqualFold(t.ToStatus.Name, ref)
	})
	if i >= 0 {
		return available[i], nil
	}
	names := make([]string, len(available))
	for j, t := range available {
		names[j] = strconv.Quote(t.Name)
	}
	return Transition{}, apperr.InvalidError("no such transition from " + strconv.Quote(from) + "; available: " + strings.Join(names, ", "))
}
