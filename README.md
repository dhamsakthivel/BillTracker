# Bill Tracker

Household bill tracker. Version 2 uses Gmail forwarding to a private address.

## Run locally

1. Use Node.js 24.
2. `npm install`
3. `npm run dev`

Local development uses a simulated viewer, `dev@example.com`. The published app uses Grok Build sign-in.

## Checks

- `npm test`
- `npm run db:rls` (needs `DATABASE_URL` and `npm run db:migrate`)
- `npm run typecheck`
- `npm run build`

## Locked behaviour

- New bill mail arrives only through Gmail filters.
- Older bills are forwarded by hand and go to Needs review.
- Payment stays not confirmed until a person marks it paid.
