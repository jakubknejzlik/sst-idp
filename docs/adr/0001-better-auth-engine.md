# ADR 0001: Better Auth is the protocol engine

Status: Accepted (2026-11-24, owner decision)

## Context
Existing private deployments already run Better Auth 1.7.x with `oauth-provider`, `mcp`, `cimd`, `passkey`
and `jwt` plugins on Cloudflare Workers + D1, in production, covering OIDC, MCP OAuth 2.1 (CIMD, DCR,
resource indicators, RFC 9207), M2M `client_credentials` and instance-specific flows.

## Decision
`sst-idp` packages that setup. Better Auth stays the engine; no abstraction over other engines.
Instance-specific behaviour is expressed as Better Auth plugins/hooks through escape hatches.

## Consequences
- Upgrades follow Better Auth releases; patches to Better Auth (if any) are carried in the package with tests.
- AWS support means a storage/runtime adapter for Better Auth, not a different engine.
