# Bill Tracker

Household bill tracker. Version 2 uses Gmail forwarding to a private address.

## Run locally

1. Use Node.js 24.
2. Start Postgres and create database `billtracker`.
3. Copy `.env.example` to `.env.local`.
4. `npm install`
5. `npm run db:migrate`
6. `npm run dev`

Sign in with any email. In local development the code is shown on the sign-in screen.

## Checks

- `npm test`
- `npm run db:rls`
- `npm run typecheck`
- `npm run build`

## Locked behaviour

- New bill mail arrives only through Gmail filters.
- Older bills are forwarded by hand and go to Needs review.
- Payment stays not confirmed until a person marks it paid.
