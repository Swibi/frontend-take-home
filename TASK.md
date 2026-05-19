# Take-Home Exercise — Responsive Portfolio Dashboard

## Context

You are building a lightweight financial dashboard used internally by portfolio managers.

The application should work across desktop and mobile devices and support responsive layouts, asynchronous data fetching, filtering/sorting, forms, and theme support.

The focus is not pixel perfection. We want to understand how you structure frontend applications, reason about component architecture, manage state, handle responsive UI, and work with AI tools.

AI assistants are encouraged. In the follow-up session, we will ask you to explain and modify your code, so be ready to defend the decisions visible in your solution.

## What to build

Build a frontend application. We recommend Angular (see the README), but any reasonable stack is acceptable if you have a strong reason.

It should include at least three routes/pages:

1. Dashboard with account list and top holdings
2. Account details
3. Settings

Low-fidelity layout suggestions for each route — including the create-transaction form — live in `wireframes/`. Treat them as starting points, not requirements: reorder sections, change components, or take a different approach if you can explain why.

Users should be able to navigate via the UI and by typing URLs directly.

## Requirements

### Dashboard

Include:

- an accounts table or mobile-friendly list
- a top holdings section (e.g. top 5 by value)
- a portfolio performance chart (area or line) backed by `GET /performance`

The layout should adapt across mobile, tablet, and desktop. On larger screens, use available space thoughtfully and consider reordering or grouping sections differently from mobile.

### Account details

For a selected account, show:

- account metadata
- holdings
- recent transactions
- a simple performance/statistics section

You may use the provided endpoint data as-is or derive additional display data client-side.

### Create a transaction

On the account details page, provide a way to add a new transaction. Modal, inline form, or a separate route — your call.

Fields:

- date
- description
- amount
- type (one of `trade`, `dividend`, `fee`, `interest`, `cash`)

Currency is implied by the account, so the form does not need a currency input. Submit to `POST /accounts/:id/transactions`; see `API.md` for the contract.

Please handle:

- client-side validation before submit
- a loading state while the request is in flight
- server-side validation errors surfaced per field
- success feedback
- the transactions list updating to include the new entry without a full page reload

Apply the same accessibility lens as the rest of the UI: real labels, keyboard navigation, focus management on open/close, and errors associated with their inputs.

Note: writes are in-memory only on the mock API and reset when the server restarts.

### Settings

Allow users to modify at least:

- theme: light, dark, or system
- density/layout preference
- preferred currency or account display preference

Persisting preferences across browser refreshes is nice to have but not required — if you implement it, pick an approach you can explain.

### Optional: portfolio-wide views

The mock API also exposes aggregated endpoints (`GET /transactions`, `GET /holdings`) covering all accounts. You may use these to build richer views if time allows, for example:

- a paginated "Transactions" page with filtering
- a "Holdings" page that groups across accounts

These are suggestions, not requirements — prioritise the three core routes first.

### Async states

Handle:

- loading states
- empty states
- API failures
- slow network behaviour

The mock API supports delay and failure simulation; see `API.md`.

## Design and styling

We encourage using an established design system, component library, or utility-CSS framework rather than building UI primitives from scratch — it reflects real-world work and frees you up to spend time on architecture and behaviour. For Angular, sensible options include **ng-bootstrap**, **Tailwind CSS**, or **Spartan UI**; on another stack, pick that ecosystem's equivalent. Be ready to explain your choice.

## Accessibility and UX

Please consider semantic HTML, keyboard navigation, focus states, contrast, and touch-friendly interactions.

You do not need perfect WCAG compliance.

## Deliverables

Submit a repository or zip containing:

1. Your working frontend application.
2. A README with one-command run instructions.
3. A short explanation of your architecture and tradeoffs.
4. A short note on how you used AI tools.
5. Any tests you think are useful.

## Time budget

Plan for roughly 4 hours. A focused partial solution with honest framing is better than an overbuilt solution that is hard to explain.
