# Bill Tracker

Household bill tracker. Bills arrive as email forwarded to a private address on `bills.myworldwisdom.com`.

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

- Bills arrive only from email sent to the household address, then Resend.
- The owner creates a mailbox filter that forwards bill mail to that address.
- For older mail, the owner picks a start date, finds bill mail from that date, and forwards it once to the household address.
- The app reads the amount and due date from that mail, then places the bill in Needs review until a person confirms it.
- Payment stays not confirmed until a person marks it paid.
