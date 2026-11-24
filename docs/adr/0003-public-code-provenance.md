# ADR 0003: Public code provenance

Status: Proposed (2026-11-24)

## Context
The reference implementations live in private repositories owned by different organisations and carry no
LICENSE file. This repository is public.

## Decision
1. No code is copied into this repo until its copyright owner has confirmed in writing that it may be published
   under the chosen license.
2. Code is moved as cleaned snapshots (no git history), file by file, with the removal checklist in
   `docs/extraction-plan.md` and a `gitleaks` scan in CI.
3. Private configuration (domains, clients, resources, branding) and all secrets stay in private instance repos.
4. License to be chosen before the first code PR (MIT or Apache-2.0 proposed).
