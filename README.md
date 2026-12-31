# Bill Tracker

Household bill tracker. Version 2 uses Gmail forwarding to a private address on `bills.myworldwisdom.com`.

## Run locally

1. Use Node.js 24.
2. `npm install`
3. `npm run dev`

Local development can continue as `dev@example.com` from the login page. The published app signs in with Google.

## Checks

- `npm test`
- `npm run db:rls` (needs `DATABASE_URL` and `npm run db:migrate`)
- `npm run typecheck`
- `npm run build`

## Locked behaviour

- New bill mail arrives only through Gmail filters, then Resend.
- After the owner connects Gmail, the app creates the bill filter. If Google needs a final approval for the forwarding address, the owner confirms it.
- The app reads the amount and due date from forwarded bill mail, then places the bill in Needs review until a person confirms it.
- Older bills are forwarded by hand and go to Needs review.
- Payment stays not confirmed until a person marks it paid.
