# ADR 0003: Public code provenance

Status: Accepted (2027-01-01)

## Context
The reference implementations live in private repositories owned by different organisations and carry no
LICENSE file. This repository is public.

## Decision
1. The license is MIT.
2. Code comes only from the maintainer's own implementation or is written for this repository. Nothing is copied
   from implementations that belong to other organisations. The pages, texts, styles and browser script here were
   written from scratch for that reason.
3. Code is moved as cleaned files without git history. Before it is committed, company and product names, domains,
   client IDs, e-mail addresses, account IDs, issue keys and internal comments are removed.
4. Configuration and secrets of real instances stay in their own repositories. Examples here are fictional.
5. CI scans the whole history with gitleaks.
