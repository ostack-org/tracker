package api_test

import (
	"testing"
)

// TestRecall is the fixed question set for team memory: questions an agent
// asks in its own words, each with the memory or document that answers it.
// Recall at 5 must stay at or above the agreed target before retrieval
// changes (such as embeddings) are kept.
func TestRecall(t *testing.T) {
	const target = 0.9
	c, _ := setup(t, true)
	owner := c.user("o@example.com")
	c.do(201, "POST", "/v1/orgs", owner, obj{"subdomain": "acme", "name": "Acme"})
	const base = "/v1/orgs/acme"
	c.do(201, "POST", base+"/spaces", owner, obj{"key": "PAY", "name": "Payments"})
	c.do(201, "POST", base+"/spaces", owner, obj{"key": "WEB", "name": "Web"})

	ids := map[string]string{}
	for name, m := range map[string]obj{
		"retries":   {"kind": "decision", "space": "PAY", "title": "Webhook deliveries retry with exponential backoff", "body": "Six attempts, doubling from 30 seconds, with jitter so bursts do not hit the provider together."},
		"idem":      {"kind": "convention", "space": "PAY", "title": "Payment endpoints take an Idempotency-Key", "body": "Clients send a key per charge; the server replays the first answer so a retried request never charges twice."},
		"cents":     {"kind": "convention", "space": "PAY", "title": "Store money as integer minor units", "body": "Amounts are bigint cents with an ISO currency code, never floats, to avoid rounding errors."},
		"refunds":   {"kind": "decision", "space": "PAY", "title": "Large refunds need a second approver", "body": "Refunds over 500 EUR wait for a finance lead to approve them."},
		"testclock": {"kind": "lesson", "space": "PAY", "title": "Stripe test clocks need a fresh customer", "body": "Reusing a customer across test clocks fails with a 400; create one per test."},
		"tz":        {"kind": "lesson", "space": "PAY", "title": "Settlement reports use UTC dates", "body": "The provider cuts days at midnight UTC, so local dates shift totals near midnight."},
		"tailwind":  {"kind": "convention", "space": "WEB", "title": "Use theme tokens instead of colour literals", "body": "Components use bg-surface and text-subtle so every theme works."},
		"vitest":    {"kind": "convention", "space": "WEB", "title": "Component tests run with Vitest and Testing Library", "body": "Query by role and label, not by class names."},
		"router":    {"kind": "decision", "space": "WEB", "title": "Pages are loaded lazily per context", "body": "Each context's routes.ts imports its pages dynamically to keep the first bundle small."},
		"csp":       {"kind": "fact", "space": "WEB", "title": "The content security policy blocks inline scripts", "body": "Analytics snippets must be served from our own domain."},
		"deploy":    {"kind": "convention", "title": "Deploys go out on weekdays before 3pm", "body": "Nobody deploys on Fridays after lunch, so someone is around if it breaks."},
		"migrate":   {"kind": "convention", "title": "Never edit an applied migration", "body": "Add a new forward-only migration instead; applied ones are checksummed in production."},
	} {
		ids[name] = c.do(201, "POST", base+"/memory", owner, m)["memory"].(obj)["id"].(string)
	}
	for name, d := range map[string]obj{
		"chargebacks": {"space": "PAY", "title": "Chargeback handling", "body": "# Disputes\n\nWhen a cardholder disputes a charge we have seven days to upload evidence: the receipt, delivery proof and messages."},
		"oncall":      {"space": "WEB", "title": "On-call runbook", "body": "# Paging\n\nIf the site is down, page the on-call engineer through the incident channel and open a status page entry."},
	} {
		ids[name] = c.do(201, "POST", base+"/spaces/"+d["space"].(string)+"/documents", owner, obj{"title": d["title"], "body": d["body"]})["id"].(string)
	}

	questions := []struct{ q, want string }{
		{"how do we retry failed webhooks", "retries"},
		{"avoid charging a customer twice", "idem"},
		{"float or integer for amounts", "cents"},
		{"who approves big refunds", "refunds"},
		{"stripe test clock error 400", "testclock"},
		{"settlement totals wrong around midnight", "tz"},
		{"colors in components", "tailwind"},
		{"how to write component tests", "vitest"},
		{"can I deploy on friday", "deploy"},
		{"change an old migration", "migrate"},
		{"customer disputed a charge, what evidence", "chargebacks"},
		{"site down who to page", "oncall"},
	}
	found := 0
	for _, q := range questions {
		hits := c.do(200, "POST", base+"/memory/search", owner, obj{"query": q.q, "limit": 5})["hits"].([]any)
		ok := false
		for _, h := range hits {
			h := h.(obj)
			id, _ := h["id"].(string)
			if d, _ := h["document"].(obj); d != nil {
				id, _ = d["id"].(string)
			}
			ok = ok || id == ids[q.want]
		}
		if ok {
			found++
		} else {
			t.Logf("missed %q (want %s): %d hits", q.q, q.want, len(hits))
		}
	}
	recall := float64(found) / float64(len(questions))
	t.Logf("recall@5 = %.2f (%d/%d)", recall, found, len(questions))
	if recall < target {
		t.Fatalf("recall@5 %.2f is below the target %.2f", recall, target)
	}
}
