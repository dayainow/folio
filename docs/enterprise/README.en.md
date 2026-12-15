# Folio Projects | Enterprise evaluation brief

[한국어](README.md) · [Data boundaries](TRUST.md) · [Recovery exercise](RECOVERY.md) · [Release criteria](ROADMAP.md)

**Decision as of 15 December 2026** — Evaluate one project with synthetic tasks. Keep the existing system of record. This review covers the public repository's `/projects` route. A separately hosted team service needs its own assessment.

The [production handler](../../src/app/api/openproject/route.ts) serves sample data. A configured local development server can read OpenProject. Edits remain in the browser. A contributor cannot assume that a colleague sees a saved draft. Optional public GitHub metadata and local link mappings have separate lifecycles.

## Pilot exercise

1. Use a dedicated browser profile. Pick an unassigned task in the WBS, record its parent and change its schedule. Compare the same task across the board, Gantt and calendar.
2. Open **초안 백업 및 복원** (draft backup and restore). Download the saved drafts to approved encrypted storage. The JSON itself is plaintext and may contain names, descriptions and a project URL.
3. In a fresh profile with the same workspace and source, select the file, review the preview and choose **이 브라우저에 복원** (restore in this browser). Compare task IDs, dates and parents after reload. Keep both copies on mismatch.
4. Record the build, environment, elapsed time, failures and redacted evidence. Remove test files and profiles according to policy.

## Before production approval

Require evidence of server-side authorization, identity revocation, concurrent edit handling, protected audit history, tested restoration and accessible localized workflows. Obtain license terms, data processing terms, hosting regions, support coverage and service objectives in writing. This review makes no certification, residency or availability commitment.
