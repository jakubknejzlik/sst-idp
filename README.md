# sst-idp

> **Unofficial community project.** Not affiliated with, endorsed by, or maintained by SST / Anomaly.
> "SST" refers only to the deployment tool this package targets.

`sst-idp` is a deployment package for running your own OAuth 2.1 / OpenID Connect identity provider with **SST v4**.
It is **not a new auth framework**: the protocol engine is [Better Auth](https://www.better-auth.com/)
(`oauth-provider`, `mcp`, `cimd`, `passkey`, `jwt` plugins). This package extracts a production-proven
Better Auth setup into a reusable, typed, configuration-driven form.

Status: **design / scaffold only.** No code has been extracted yet. See [docs/extraction-plan.md](docs/extraction-plan.md).

## What an instance gets

- OIDC provider: discovery, `id_token`, userinfo, JWKS.
- OAuth 2.1 authorization server: authorization code + PKCE (`S256` only), refresh tokens, consent.
- MCP-ready: RFC 9728 protected-resource metadata, RFC 8707 resource indicators (one audience per token),
  RFC 9207 `iss` in authorization responses, Client ID Metadata Documents (CIMD) and Dynamic Client Registration (DCR).
  Compatible with the ChatGPT / Codex MCP OAuth requirements (see [docs/chatgpt-mcp-oauth.md](docs/chatgpt-mcp-oauth.md)).
- M2M: `client_credentials` for your own services, audience-bound, short-lived.
- Email + password, optional Google sign-in, passkeys as an additional credential.
- Branded login, consent and account pages (i18n).

## Design principles

1. **Better Auth stays the engine.** No abstraction over multiple auth engines.
2. **Declarative config for the common case, explicit escape hatches for the rest**
   (extra Better Auth plugins/hooks, providers, routes, claims, UI, storage/runtime).
3. **Identity only.** The IdP asserts *who* (`iss` + `sub`, verified e-mail) and *which audience/scopes*.
   Application workspaces, memberships and roles belong to each application.
4. **No token sharing across resource servers.** Every access token is bound to exactly one `aud`.
5. **Secrets never live in config.** Client secrets / hashes are passed as SST secrets / bindings.

## Deployment targets

| Target | Status |
|---|---|
| Cloudflare Workers + D1 + KV (+ Email Sending) | first target (MVP) |
| AWS Lambda + DynamoDB | planned adapter, not blocking MVP |

## Layout (planned)

```
packages/
  core/        Better Auth configuration builder: protocol plugins, resource/scope/audience policy, claims
  runtime-cf/  Cloudflare Worker entry, D1/KV storage, email binding
  sst/         SST v4 component: new IdentityProvider(...)
  ui/          login / consent / account pages, branding, i18n
  migrations/  versioned D1 schema (Better Auth tables + plugin tables)
  conformance/ tests against the MCP / ChatGPT OAuth requirements
examples/
  minimal/     smallest deployable instance
```

## Docs

- [Architecture](docs/architecture.md)
- [Configuration and escape hatches](docs/config.md)
- [ChatGPT MCP OAuth conformance](docs/chatgpt-mcp-oauth.md)
- [Extraction plan](docs/extraction-plan.md)
- ADRs: [0001 Better Auth engine](docs/adr/0001-better-auth-engine.md),
  [0002 OpenAuth deferred](docs/adr/0002-openauth-deferred.md),
  [0003 Public code provenance](docs/adr/0003-public-code-provenance.md)

## License

To be decided before any code is published (see ADR 0003).
