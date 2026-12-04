package main

// The demo organization: a small product studio with four spaces. Dates are
// days from today, so the timeline, sprints and targets always look current.

const (
	orgName  = "Fernwood Studio"
	password = "syncroom-demo-2026"
	owner    = "maya"
)

type person struct{ handle, name, email string }

var people = []person{
	{"maya", "Maya Chen", "maya@example.com"},
	{"leo", "Leo Okafor", "leo@example.com"},
	{"priya", "Priya Raman", "priya@example.com"},
	{"sam", "Sam Lindqvist", "sam@example.com"},
	{"ana", "Ana Torres", "ana@example.com"},
	{"jon", "Jon Mbeki", "jon@example.com"},
}

// Sprints of the Payments scrum board.
const (
	backlog = iota
	sprintClosed
	sprintActive
	sprintNext
)

type item struct {
	title, typ, status, priority string
	who                          string // assignee, who also files and moves it; "" leaves it unassigned
	points                       int
	labels                       []string
	sprint                       int
	project, milestone           string // epics only; children follow their parent
	desc                         string
	kids                         []item
}

type board struct {
	name, typ, request string
	criteria           obj
}

type doc struct{ group, title, body string }

type space struct {
	key, name, desc string
	lead            string
	members         []string
	boards          []board
	items           []item
	docs            []doc
}

var spaces = []space{
	{
		key: "PAY", name: "Payments", lead: "leo", members: []string{"priya", "ana", "maya"},
		desc:   "Checkout, wallets, subscriptions and everything that moves money.",
		boards: []board{{name: "Payments sprints", typ: "scrum"}},
		items: []item{
			{title: "Wallet payments", typ: "Epic", status: "In Progress", who: "leo", project: "Checkout v2", milestone: "Beta",
				desc: "Let customers pay with Apple Pay and Google Pay on web checkout.", kids: []item{
					{title: "Apple Pay on the checkout page", typ: "Story", status: "In Progress", who: "leo", points: 5, labels: []string{"checkout", "wallets"}, sprint: sprintActive,
						desc: "As a shopper on Safari I can pay with Apple Pay without typing my card.\n\n**Acceptance**\n- Button shows only where Apple Pay is available\n- Payment sheet shows the order total and shipping\n- Declines show the same message as card declines",
						kids: []item{
							{title: "Register the merchant domain", typ: "Sub-task", status: "Done", who: "leo"},
							{title: "Show the button only on supported browsers", typ: "Sub-task", status: "To Do", who: "priya"},
						}},
					{title: "Google Pay on the checkout page", typ: "Story", status: "To Do", who: "priya", points: 5, labels: []string{"checkout", "wallets"}, sprint: sprintActive},
					{title: "Tokenize cards with the new vault", typ: "Task", status: "Done", who: "leo", points: 8, labels: []string{"pci"}, sprint: sprintClosed},
				}},
			{title: "Checkout reliability", typ: "Epic", status: "In Progress", who: "leo", project: "Checkout v2", milestone: "GA",
				desc: "No double charges, no lost orders, and we hear about trouble before customers do.", kids: []item{
					{title: "Double charge when the customer clicks Pay twice", typ: "Bug", status: "Done", priority: "Highest", who: "leo", points: 3, labels: []string{"checkout"}, sprint: sprintClosed,
						desc: "Seen 14 times last week, all on slow mobile connections. The second click sends a new payment intent."},
					{title: "Idempotent payment intents", typ: "Story", status: "In Progress", who: "leo", points: 5, labels: []string{"api"}, sprint: sprintActive},
					{title: "Webhook retries flood the queue after an outage", typ: "Bug", status: "In Progress", priority: "High", who: "ana", points: 3, labels: []string{"webhooks"}, sprint: sprintClosed},
					{title: "Alert when the card decline rate jumps", typ: "Task", status: "To Do", who: "ana", points: 2, labels: []string{"alerts"}, sprint: sprintNext},
				}},
			{title: "Subscriptions", typ: "Epic", status: "To Do", who: "maya", project: "Subscription billing",
				desc: "Monthly and yearly plans with proration and dunning.", kids: []item{
					{title: "Plans and prices model", typ: "Story", status: "To Do", who: "maya", points: 8, sprint: sprintNext},
					{title: "Proration on plan change", typ: "Story", status: "To Do", who: "leo", points: 5},
					{title: "Spike: choose a provider for dunning emails", typ: "Task", status: "To Do", points: 2},
				}},
			{title: "Refund amount rounds the wrong way for JPY", typ: "Bug", status: "Done", who: "priya", points: 2, labels: []string{"refunds"}, sprint: sprintClosed},
			{title: "Update the PCI self-assessment for 2027", typ: "Task", status: "To Do", priority: "Low", who: "maya", labels: []string{"pci"}},
		},
		docs: []doc{
			{"Specs", "Checkout v2", checkoutSpec},
			{"Runbooks", "Payment provider outage", providerRunbook},
			{"", "Sprint 1 retro", retro},
		},
	},
	{
		key: "WEB", name: "Web App", lead: "priya", members: []string{"jon", "leo", "maya"},
		desc:   "The customer-facing web app and its design system.",
		boards: []board{{name: "Web flow", typ: "kanban"}},
		items: []item{
			{title: "Design system v2", typ: "Epic", status: "In Progress", who: "jon", project: "Design system refresh", kids: []item{
				{title: "New button and field components", typ: "Story", status: "Done", who: "priya", points: 5, labels: []string{"ui"}},
				{title: "Dark theme tokens", typ: "Story", status: "In Progress", who: "jon", points: 3, labels: []string{"ui", "theme"}},
				{title: "Audit contrast for every theme", typ: "Task", status: "In Progress", who: "priya", points: 2, labels: []string{"a11y"}},
				{title: "Focus ring missing on menu items", typ: "Bug", status: "To Do", priority: "High", who: "priya", points: 1, labels: []string{"a11y"},
					desc: "Tabbing through the account menu shows no focus. Fails WCAG 2.4.7."},
			}},
			{title: "Checkout UI", typ: "Epic", status: "In Progress", who: "priya", project: "Checkout v2", milestone: "Beta", kids: []item{
				{title: "One-page checkout layout", typ: "Story", status: "Done", who: "jon", points: 5, labels: []string{"checkout"}},
				{title: "Inline card validation", typ: "Story", status: "In Progress", who: "priya", points: 3, labels: []string{"checkout"}},
				{title: "Wallet buttons on the cart page", typ: "Task", status: "To Do", who: "priya", points: 2, labels: []string{"wallets"}},
			}},
			{title: "Search results flash on slow connections", typ: "Bug", status: "To Do", priority: "Low", who: "leo"},
			{title: "Remove legacy jQuery from settings", typ: "Task", status: "Done", who: "leo", points: 3},
		},
		docs: []doc{
			{"Guides", "Design tokens", tokensGuide},
			{"Guides", "Accessibility checklist", a11yChecklist},
		},
	},
	{
		key: "MOB", name: "Mobile", lead: "sam", members: []string{"jon", "priya", "maya"},
		desc:   "iOS and Android apps.",
		boards: []board{{name: "Mobile board", typ: "kanban"}},
		items: []item{
			{title: "Offline mode", typ: "Epic", status: "To Do", who: "sam", project: "Offline mode", kids: []item{
				{title: "Cache the last 50 items on the device", typ: "Story", status: "To Do", who: "sam", points: 5, labels: []string{"offline"}},
				{title: "Queue edits while offline and sync later", typ: "Story", status: "To Do", who: "sam", points: 8, labels: []string{"offline"}},
				{title: "Spike: SQLite or Realm for the local store", typ: "Task", status: "Done", who: "sam", points: 2, labels: []string{"offline"}},
			}},
			{title: "Release 3.4", typ: "Epic", status: "In Progress", who: "sam", kids: []item{
				{title: "Crash on Android 15 when opening a notification", typ: "Bug", status: "In Progress", priority: "Highest", who: "sam", points: 3, labels: []string{"android"},
					desc: "`NullPointerException` in `NotificationRouter.open` when the app was killed in the background. 2.1% of Android 15 sessions."},
				{title: "Biometric sign-in", typ: "Story", status: "Done", who: "sam", points: 5, labels: []string{"auth"}},
				{title: "Refresh the store screenshots", typ: "Task", status: "To Do", who: "jon", points: 1},
			}},
		},
		docs: []doc{{"Design", "Offline sync", offlineDesign}},
	},
	{
		key: "OPS", name: "Platform", lead: "ana", members: []string{"leo", "maya"},
		desc: "Infrastructure, observability, security and compliance.",
		boards: []board{
			{name: "Platform board", typ: "kanban"},
			{name: "Open bugs everywhere", typ: "list", request: "open bugs in every space, most urgent first",
				criteria: obj{"spaces": []string{"PAY", "WEB", "MOB", "OPS"}, "types": []string{"Bug"}, "status_categories": []string{"todo", "in_progress"}}},
		},
		items: []item{
			{title: "Observability", typ: "Epic", status: "In Progress", who: "ana", project: "Observability", milestone: "Tracing everywhere", kids: []item{
				{title: "Trace every request with OpenTelemetry", typ: "Story", status: "In Progress", who: "ana", points: 8, labels: []string{"tracing"}},
				{title: "Dashboards for checkout latency", typ: "Task", status: "Done", who: "ana", points: 3, labels: []string{"dashboards"}},
				{title: "Alerts on SLO burn rate", typ: "Task", status: "To Do", who: "ana", points: 3, labels: []string{"alerts"}},
				{title: "Log shipping drops lines over 16 KB", typ: "Bug", status: "To Do", priority: "High", who: "leo", points: 2, labels: []string{"logging"}},
			}},
			{title: "SOC 2 controls", typ: "Epic", status: "Done", who: "ana", project: "SOC 2 readiness", kids: []item{
				{title: "Quarterly access review", typ: "Task", status: "Done", who: "ana", labels: []string{"compliance"}},
				{title: "Encrypt backups at rest", typ: "Task", status: "Done", who: "ana", labels: []string{"compliance"}},
				{title: "Vendor risk register", typ: "Task", status: "Done", who: "maya", labels: []string{"compliance"}},
			}},
			{title: "Upgrade Postgres to 17", typ: "Task", status: "To Do", who: "ana", points: 5},
			{title: "Disk alert flaps on the build runner", typ: "Bug", status: "In Progress", priority: "Low", who: "ana", points: 1},
		},
		docs: []doc{
			{"Runbooks", "On-call handbook", onCall},
			{"Incidents", "Incident review: checkout outage", incident},
		},
	},
}

type milestone struct {
	name   string
	target int
}

type project struct {
	name, summary, lead, status, icon, color string
	priority                                 int
	start, target                            int
	milestones                               []milestone
	updates                                  []update
}

type update struct{ who, health, body string }

var projects = []project{
	{name: "Checkout v2", summary: "A faster checkout with wallets and no double charges.", lead: "leo", status: "in_progress",
		icon: "rocket", color: "#3b7be0", priority: 1, start: -35, target: 40,
		milestones: []milestone{{"Beta", 10}, {"GA", 40}},
		updates: []update{
			{"leo", "on_track", "Card vault is live and the double-charge fix shipped. Apple Pay is in review; Google Pay starts this sprint."},
		}},
	{name: "Design system refresh", summary: "New components and a dark theme that passes contrast everywhere.", lead: "jon", status: "in_progress",
		icon: "layers", color: "#8b5cf6", priority: 2, start: -21, target: 30,
		updates: []update{
			{"jon", "at_risk", "Dark theme tokens are behind: three surfaces miss 4.5:1. Moving the contrast audit ahead of the menu work."},
		}},
	{name: "Offline mode", summary: "The mobile apps keep working without a connection.", lead: "sam", status: "planned",
		icon: "globe", color: "#14b8a6", priority: 3, start: 14, target: 90},
	{name: "Observability", summary: "Traces, dashboards and SLO alerts for every service.", lead: "ana", status: "in_progress",
		icon: "zap", color: "#f59e0b", priority: 2, start: -50, target: 12,
		milestones: []milestone{{"Tracing everywhere", 5}},
		updates: []update{
			{"ana", "on_track", "Checkout latency dashboards are up. Tracing covers 7 of 9 services."},
			{"ana", "off_track", "Log shipping drops long lines, so two services are missing from traces. Target slips a week unless we fix it now."},
		}},
	{name: "Subscription billing", summary: "Plans, proration and dunning.", lead: "maya", status: "backlog",
		icon: "star", color: "#ec4899", priority: 3, start: 60, target: 150},
	{name: "SOC 2 readiness", summary: "Controls and evidence for the type I audit.", lead: "ana", status: "completed",
		icon: "shield", color: "#22c55e", priority: 1, start: -120, target: -8,
		updates: []update{{"ana", "on_track", "The auditor signed off on all controls. Evidence is in the compliance folder."}}},
}

type initiative struct {
	name, summary, owner, status, icon, color string
	target                                    int
	projects                                  []string
	update                                    *update
}

var initiatives = []initiative{
	{name: "Grow revenue", summary: "More checkouts finished, and recurring revenue from plans.", owner: "maya", status: "active",
		icon: "target", color: "#3b7be0", target: 150, projects: []string{"Checkout v2", "Subscription billing"},
		update: &update{"maya", "on_track", "Checkout v2 beta is on track for next week. Billing starts after GA."}},
	{name: "Delight on every device", summary: "One design language on web and mobile, online or not.", owner: "jon", status: "active",
		icon: "sparkles", color: "#8b5cf6", target: 90, projects: []string{"Design system refresh", "Offline mode"},
		update: &update{"jon", "at_risk", "Design system tokens are late, and that holds up the mobile screens."}},
	{name: "Enterprise ready", summary: "What larger customers ask for before they sign.", owner: "ana", status: "active",
		icon: "shield", color: "#22c55e", target: 45, projects: []string{"Observability", "SOC 2 readiness"}},
}

type link struct{ from, kind, to string }

var links = []link{
	{"Idempotent payment intents", "blocks", "Google Pay on the checkout page"},
	{"Apple Pay on the checkout page", "blocks", "Wallet buttons on the cart page"},
	{"Inline card validation", "relates to", "Tokenize cards with the new vault"},
	{"Webhook retries flood the queue after an outage", "relates to", "Log shipping drops lines over 16 KB"},
	{"Focus ring missing on menu items", "relates to", "Audit contrast for every theme"},
}

type comment struct{ on, who, body string }

var comments = []comment{
	{"Apple Pay on the checkout page", "priya", "The sheet looks great on iOS 18. On macOS Safari the shipping options load after the sheet opens. Can we fetch them first?"},
	{"Apple Pay on the checkout page", "leo", "Good catch. I'll prefetch them when the cart loads."},
	{"Double charge when the customer clicks Pay twice", "maya", "Confirmed fixed in production: no duplicates for 7 days. Thanks @leo!"},
	{"Dark theme tokens", "priya", "Surface-raised on dark is 3.9:1 against subtle text. Could we lift it two steps?"},
	{"Crash on Android 15 when opening a notification", "jon", "Repro video attached in the release channel. It only happens after a cold start."},
	{"Log shipping drops lines over 16 KB", "ana", "The collector's default `max_line_size` is 16 KB. Raising it is easy, but we should split stack traces instead."},
	{"Trace every request with OpenTelemetry", "leo", "Payments is instrumented. The webhook worker still needs context propagation from the queue headers."},
}

type agentRun struct{ on, status, note, comment string }

// What Leo's Claude Code is doing right now.
var agentRuns = []agentRun{
	{"Idempotent payment intents", "working", "Writing tests for the idempotency middleware",
		"Added an `Idempotency-Key` check to `POST /payment-intents`. Replays return the first response; a different body with the same key returns 409. 12 new tests pass."},
	{"Inline card validation", "waiting", "Should errors show on blur or on submit?",
		"The Luhn check and expiry validation are done. Before I wire the messages in: should they show when the field loses focus, or only on submit?"},
	{"Log shipping drops lines over 16 KB", "blocked", "The staging log collector is down",
		"I can't verify the fix: the staging collector returns 503. I opened a ticket with the platform team."},
}

type memory struct {
	who                       string // a person, or "agent" for Leo's Claude Code
	scope, space, issue, tier string
	kind, title, body         string
	sources                   []string // issue titles, or "doc:<title>"
	propose                   bool     // a candidate waiting for review
}

var memories = []memory{
	{who: "maya", scope: "organization", tier: "core", kind: "convention", title: "Every change ships behind a feature flag",
		body: "New behaviour goes out dark behind a flag and is turned on per organization. Remove the flag within two sprints of full rollout."},
	{who: "maya", space: "PAY", tier: "core", kind: "decision", title: "Money is stored in minor units",
		body:    "Amounts are integers in the currency's minor unit with an ISO 4217 code beside them. Never floats. JPY has no minor unit.",
		sources: []string{"Refund amount rounds the wrong way for JPY"}},
	{who: "leo", space: "PAY", kind: "decision", title: "Webhook retries back off exponentially",
		body:    "At most 6 tries over an hour, with jitter. The provider resends anyway, so we don't need to retry forever.",
		sources: []string{"Webhook retries flood the queue after an outage", "doc:Payment provider outage"}},
	{who: "priya", space: "WEB", tier: "core", kind: "convention", title: "Colours come from theme tokens",
		body: "Use the theme utilities or var(--token). Never a colour literal: every theme has to pass the contrast tests."},
	{who: "ana", space: "OPS", kind: "lesson", title: "Disk alerts need a 10-minute window",
		body:    "A 1-minute window flaps whenever the build cache is pruned. Alert on 10 minutes above 90%.",
		sources: []string{"Disk alert flaps on the build runner"}},
	{who: "sam", space: "MOB", kind: "decision", title: "The offline cache uses SQLite",
		body:    "SQLite with a thin repository layer. Realm's sync would lock us in, and we only need a local cache plus an edit queue.",
		sources: []string{"Spike: SQLite or Realm for the local store", "doc:Offline sync"}},
	{who: "maya", scope: "user", kind: "preference", title: "Short status updates",
		body: "Status updates in three lines or fewer, with the one risk that matters most called out."},
	{who: "agent", space: "PAY", kind: "lesson", title: "Apple Pay needs the domain file on every subdomain",
		body:    "Apple checks /.well-known/apple-developer-merchantid-domain-association on each subdomain that shows the button, including staging.",
		sources: []string{"Register the merchant domain"}},
	{who: "agent", issue: "Idempotent payment intents", kind: "handoff", title: "Handoff: idempotency middleware",
		body: "The middleware and its tests are done. Left: store keys for 24h in Redis instead of memory, and document the 409 in the API reference."},
	{who: "agent", space: "PAY", kind: "convention", title: "Run the contract tests before merging payment changes",
		body: "make contract-test runs against the provider's sandbox. It caught two breaking changes this month.", propose: true},
}
