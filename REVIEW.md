# Review instructions

Failure in this repo means a resident gets staff powers or sees another resident's private data
(phone, location history, reports), a deleted account leaves personal data behind, or moderation
lets unreviewed content onto the public map. That's always Important.

- A claim about behavior needs a file and a line as evidence.
- Staff actions need the staff role and, when `STAFF_STEP_UP_REQUIRED` is on, the step-up code.
- If a bug is part of a pattern, say so, so every case gets fixed.
- When migrations, the jobs queue or account deletion change, check the deletion and offline
  snapshot integration tests still describe the guarantee.
- Skip lockfiles, generated code (`packages/contracts/generated`), and anything CI already checks
  (Biome, types, docs drift, quality gates, tests).
- Style and naming are a Nit. Report five of those at most.
