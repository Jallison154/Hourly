# Administrator and user setup

Administrators are normal accounts with `role = ADMIN`.

## Who becomes the first administrator

- **New install:** the first person to create an account.
- **Existing install with one account:** that account, the next time the backend starts.
- **Existing install with several accounts and no admin:** set `ADMIN_EMAIL` to the right
  account and restart. Hourly never guesses; the backend log says when it needs this.

`ADMIN_EMAIL` is ignored once any administrator exists. When the first administrator is set,
open sign-up is turned off. Turn it back on under **Settings → Users** if you want it.

The older `POST /api/auth/bootstrap-admin` endpoint (with `ADMIN_PASSWORD`) still works while
there is no administrator.

## Adding people

**Settings → Users → Add person**, then either:

- **Invite link:** they open it, choose a password and go through setup. Works once, lasts 7 days.
  A new link for the same address replaces the old one.
- **Temporary password:** creates the account now. They must choose their own password at first sign-in.

If Hourly sits behind Cloudflare Access (or similar), also allow the person's email there,
or they never reach the invite page.

## Managing people

The same page changes names, emails, roles and managers, resets forgotten passwords and
deactivates accounts. Deactivating signs the person out and keeps their hours.
The last administrator cannot be demoted or deactivated.

Pay is private: admins and managers see hours, never anyone's rate or earnings.
