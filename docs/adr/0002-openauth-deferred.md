# ADR 0002: OpenAuth — deferred, non-binding option

Status: Deferred (2026-11-24)

## Context
SST offers an Auth component built on OpenAuth. As of 2026-11-24 its README describes it as beta and
"adheres mostly to OAuth 2.0"; the latest npm release is 0.4.3 (2025-03). It does not document OIDC
(`id_token`/userinfo), DCR, CIMD, RFC 9728/8707 audience binding or `client_credentials`, all of which are
required for MCP clients such as ChatGPT and for first-party M2M.

## Decision
No spike or rewrite in Phase 0. Revisit only if OpenAuth gains the missing capabilities and there is a concrete
benefit; any move would be a new ADR.
