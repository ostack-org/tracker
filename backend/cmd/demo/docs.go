package main

// Documents kept in the demo spaces, in Markdown.

const checkoutSpec = `# Checkout v2

## Why

A third of mobile shoppers drop out at the card form. Wallets remove the form for most of them, and a single page removes two loads.

## Goals

- Checkout finished in under 30 seconds at the median
- Apple Pay and Google Pay wherever the browser supports them
- No double charges, ever

## Not in scope

- Buy now, pay later
- Saved carts across devices

## Design

The page has three parts: the order, the delivery and the payment. Wallet buttons sit above the card form; choosing one fills delivery from the wallet.

Every payment intent carries an idempotency key made from the cart and its version, so a second click returns the first result.

| Step | Owner | Status |
|:--|:--|:--|
| Card vault | Leo | Done |
| Apple Pay | Leo | In review |
| Google Pay | Priya | Next |
| One-page layout | Jon | Done |

## Rollout

Behind the ` + "`checkout_v2`" + ` flag: staff first, then 5%, 25% and everyone over two weeks. We roll back if conversion drops more than 1 point.
`

const providerRunbook = `# Payment provider outage

When the provider's status page shows an incident, or card authorisations fail above 5% for 5 minutes:

1. Post in #incidents and page the payments on-call.
2. Turn on ` + "`checkout_queue_mode`" + `: orders are accepted and charged when the provider recovers.
3. Pause webhook retries. They back off on their own, but a long outage still fills the queue.
4. When the provider recovers, drain the queue at 20 charges a second.

## Check afterwards

- Every queued order was charged exactly once
- The decline-rate alert is back to normal
- The customer emails for delayed orders went out
`

const retro = `# Sprint 1 retro

**Went well**
- The card vault shipped a day early
- Pairing on the double-charge bug found the root cause in an hour

**Didn't go well**
- The webhook bug was bigger than estimated and carried over
- Reviews waited a day on average

**We'll try**
- A review rotation, two slots a day
- Splitting anything over 5 points before the sprint starts
`

const tokensGuide = `# Design tokens

Components never use colour literals. They use theme utilities such as ` + "`bg-surface`" + ` and ` + "`text-subtle`" + `, or ` + "`var(--token)`" + ` in CSS.

## Naming

- **surface**: backgrounds, from ` + "`surface`" + ` to ` + "`surface-raised`" + `
- **text**: ` + "`text`" + `, ` + "`text-subtle`" + `, ` + "`text-muted`" + `
- **accent**: the brand colour and its hover and pressed states
- **status**: success, warning, danger, info

## Adding a theme

Copy the dark theme, change the values and run the contrast tests. Text needs 4.5:1 and control borders 3:1 in every theme.
`

const a11yChecklist = `# Accessibility checklist

We build to WCAG 2.2 AA. Before a screen ships:

- [ ] Everything works with the keyboard alone, in a sensible order
- [ ] Focus is always visible
- [ ] Icon-only buttons have a name
- [ ] Every input has a visible label
- [ ] Colour never carries meaning alone
- [ ] Animations respect reduced motion
- [ ] Tested with VoiceOver and NVDA
`

const offlineDesign = `# Offline sync

## Local store

SQLite, behind a repository with the same interface as the API client. The app reads from the store and refreshes it in the background.

## Edits

Edits while offline go into a queue with the version they were made against. On reconnect they are sent in order:

1. The server accepts the edit: drop it from the queue.
2. The server reports a conflict: keep the server's version and show the person what changed.
3. The server refuses the edit: show why and let the person retry or discard it.

## Limits

The last 50 items and anything starred. Attachments stay online only.
`

const onCall = `# On-call handbook

## Rotation

One week, Monday to Monday, handed over in the platform standup. The secondary takes pages the primary misses within 10 minutes.

## When paged

1. Acknowledge within 5 minutes.
2. Open an incident channel if customers are affected.
3. Fix the symptom first, then the cause.
4. Write the incident review within two working days.

## Severity

| Level | Meaning | Response |
|:--|:--|:--|
| SEV1 | Checkout or sign-in down | All hands, status page |
| SEV2 | A feature down for some customers | On-call and owner |
| SEV3 | Degraded, with a workaround | Next working day |
`

const incident = `# Incident review: checkout outage

**Severity** SEV1 · **Duration** 47 minutes · **Impact** 1,240 checkouts failed

## What happened

The payment provider had a regional outage. Webhook retries had no backoff, so when the provider recovered, 90,000 retries hit the queue at once and delayed confirmations for another 30 minutes.

## What went well

- The decline-rate alert fired within 3 minutes
- Queue mode kept orders from being lost

## What we're changing

- Webhook retries back off exponentially, at most 6 tries
- A runbook for provider outages
- Alerts on queue depth
`
