# Frontend Take-Home

This repository contains the task description, data fixtures, and a small mock API server for a frontend take-home exercise.

It intentionally does **not** include a frontend framework. **We recommend Angular**, since that's the stack our team uses — choosing it makes the follow-up walkthrough more productive. React, Vue, Svelte, plain TypeScript, or another reasonable stack are also acceptable if you have a strong reason to use them.

## Contents

```txt
.
├── API.md                 # Mock API documentation
├── TASK.md                # Your exercise brief
├── data/                  # JSON fixtures
├── mock-api/server.js     # Local mock API server
├── schemas/               # JSON schema examples
└── wireframes/            # Suggested layouts (not requirements)
```

## Start the mock API

```bash
npm install
npm start
```

The API will run at:

```txt
http://localhost:5179
```

See `API.md` for available endpoints.

## Suggested flow

1. Create a frontend app — Angular preferred, but any reasonable stack is acceptable.
2. Use the mock API as the data source.
3. Implement the routes and UI described in `TASK.md`.
4. Document your decisions, tradeoffs, and AI usage.

## Evaluation focus

We are primarily interested in:

- responsive UI implementation
- form implementation (validation, async submit, error states)
- data visualization (the performance chart and its tradeoffs)
- design-system choice and theming
- state management choices
- async/loading/error handling
- component architecture
- accessibility awareness
- ability to explain and extend the solution

We are not evaluating framework-specific trivia.
