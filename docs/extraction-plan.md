# Extraction plan

Phase 0 is an **extraction** of an existing, production-proven Better Auth setup, not a rewrite.
The source deployments are private; their detailed comparison lives outside this public repo.
Only cleaned, shared code with a clarified license is moved here (see ADR 0003).

## Phase 0 — extract shared core (no production migration)

1. **Provenance gate.** Owner confirms copyright/license for every source file to be extracted.
   Until then this repo contains docs only.
2. **Inventory.** Classify every source module as *shared core*, *config-driven variant*, or *instance-specific
   (stays in the instance as an escape hatch)*.
3. **Extract core** in small PRs, each with its tests moved along:
   1. resource/scope/audience policy + claims hook
   2. CIMD host guard + DCR settings
   3. plugin assembly (`passkey` → `jwt` → `mcp` → `cimd`) and `authSchemaOptions`
   4. D1 migrations (Better Auth base tables) + templated client/resource seeds
   5. Worker router (health, assets, well-known aliases, CORS, rate limit)
   6. UI pages + branding + i18n
   7. email flows (verification, reset, security notices)
   8. SST v4 `IdentityProvider` component + deploy workflow example
4. **Conformance suite** (`packages/conformance`) runs against a deployed stage.
5. **First new instance** (private repo) deployed to staging from the package; production identities untouched.

Removal checklist for every extracted file: company/product names, domains, client IDs, resource URNs,
issue keys, e-mail addresses, account IDs, comments referencing internal decisions, test fixtures with real data;
`gitleaks` clean; no git history imported.

## Phase 1
- Existing deployments may adopt the package one at a time, each behind its own decision; divergent
  features stay as instance plugins.
- Optional AWS runtime adapter.

## Non-goals
- A generic abstraction over several auth engines.
- Migrating production identities in Phase 0.
