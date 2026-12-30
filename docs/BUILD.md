# Bill Tracker

The locked first version uses Gmail forwarding. See the project README for how to run it.

Locked decisions:

- Bills arrive when the user forwards mail to a private household address.
- Older bills already in Gmail are forwarded by hand and always go to Needs review.
- The owner can connect Gmail so the app can create the bill filter. Gmail settings access does not read the inbox. There is no bank login.
- Personal Gmail requires the owner to add the household forwarding address in Gmail settings. The Gmail API create call is limited to Workspace service accounts.
- If Google requires a final approval for the forwarding address, the owner confirms it before the filter is created.
- The app says payment is not confirmed until a person or a statement match confirms it.
