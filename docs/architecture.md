# Architecture

One package with three entry points. Nothing in it is specific to one instance.

| Entry | Files | Role |
|---|---|---|
| `sst-idp` | `config.ts` | Configuration type, validation and defaults |
| `sst-idp/worker` | `worker.ts`, `auth.ts`, `cimd.ts`, `google.ts`, `mail.ts`, `log.ts`, `ui/` | The running provider |
| `sst-idp/sst` | `sst.ts` | D1, Worker, domain, secrets and mail binding |

- **Better Auth does the protocol.** `auth.ts` turns the configuration into its options. The plugin order
  (`passkey`, `jwt`, `mcp`, `cimd`, then the instance's) is fixed, because hooks run in it.
- **One auth instance per request.** Workers cannot share its promises between requests. Only the `cimd`
  plugin is shared, because it holds the fetch limits and the document cache.
- **The origin is configured, never read from the request.** A request for another host gets 421.
- **One e-mail decision.** `emailPolicy` is asked at sign-up, when Google joins an account and whenever a
  session, code or refresh token is used (`access.ts`). The first use after an address was removed ends all
  of them. Access tokens already issued run out by themselves, after 10 minutes by default.
- **The mailbox and the password verify an address together.** A verification link works only with the
  password chosen at sign-up, so nobody can confirm the password of a stranger who used the address first.
- **A new password ends the old access.** Setting one through a mailed link also ends sessions, refresh
  tokens and consents. Passkeys stay; the account page lists them.
- **Pages** are rendered on the server. They allow no inline script or style; the only script is static and
  reads its texts from a JSON block.
- **Logs** never contain query strings, bodies, addresses, tokens or mail links.

## Boundaries

The provider says who somebody is (`iss` and `sub`) and what a client may do with one resource.
Workspaces, memberships and roles belong to the applications. Each resource server verifies tokens itself:
signature, `iss`, `exp`, its own `aud` and the scopes it needs.

## Migrations

Files in `migrations/` are generated from the Better Auth options and never change once released. A schema
change gets a new file and a new step in `scripts/generate-migrations.ts`.

Other platforms than Cloudflare are not planned now.
