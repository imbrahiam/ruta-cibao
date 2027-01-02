# Quality

"High quality" here is five properties a machine can check, not a claim in a
README. Each one has a gate that runs on every pull request, and each gate
fails loudly when the evidence disappears.

| Property | Gate |
| --- | --- |
| Every critical path tested | `docs/QUALITY.md` matrices + `bun run check:quality` |
| Every failure observable | structured logs + empty-catch audit in `scripts/checks/check-quality.ts` |
| Every document executable | `bun run check:docs` |
| Every external dependency degradable | `docs/QUALITY.md` matrix + `apps/web/tests/degradation.test.ts` |
| Every release reversible | `scripts/ops/release.sh` gates + `infra/backup/restore-rehearsal.sh` |

## 1. Every critical path tested

Each row names a path a resident, moderator or operator can take, the promise
that path makes, and the test that breaks if the promise does. The checker
confirms the file exists and still contains a test with that exact title, so a
rename cannot silently retire the promise.

<!-- quality:critical-paths -->
| Path | Promise | Evidence |
| --- | --- | --- |
| contribute-place | A resident submits a place that starts pending, is recorded in the audit trail, and a retry never creates a second copy. | `apps/web/tests/submit-place.integration.test.ts` :: `a member submits a pending place, and the trail records it` |
| comments | A resident's comment or place experience is published once even if the phone retries, hidden from whoever blocked the author, and removable only by its author. | `apps/web/tests/comments.integration.test.ts` :: `an experience is published at once, once, with a trail` |
| moderate-contribution | A moderator decides once, only inside their municipality, and the author is told. | `apps/web/tests/moderation.integration.test.ts` :: `a place decision moves once, stays in scope, and tells the author` |
| consultation-loop | A resident opens a case, a neighbour supports it, the municipality answers it, and the author is notified. | `apps/web/tests/consultations.integration.test.ts` :: `the municipality answers once, moves the case, and tells the author` |
| map-layer | The map draws the municipal outline and vector tiles, with pending places absent and neighbours clustered when zoomed out. | `apps/web/tests/map-layer.integration.test.ts` :: `a close zoom carries the published place and never the pending one` |
| search-and-browse | Accents do not matter, a near-miss spelling still finds the place, and blocked or unpublished content stays out. | `apps/web/tests/search.integration.test.ts` :: `a near-miss spelling finds the place, and an unpublished one stays hidden` |
| photo-lifecycle | Only the author can attach a pending photo, normalization strips metadata, and a failed finalization cleans its canonical object. | `apps/web/tests/media-storage.integration.test.ts` :: `a failed finalization deletes its canonical object and can be retried` |
| directions-handoff | A destination opens in the map app the phone actually has, without a server key. | `apps/web/tests/directions.test.ts` :: `iOS opens Apple Maps, which cannot be uninstalled` |
| weekly-report | The weekly report is a real PDF that carries its frozen figures and survives a name the font cannot draw. | `apps/web/tests/report-pdf.test.ts` :: `the weekly report is a PDF that carries its figures and survives odd names` |
| weekly-map-total | The weekly report counts the places that were on the map when the week ended, by publication rather than submission. | `apps/web/tests/weekly-map-total.integration.test.ts` :: `the total is the places on the map when the week ended` |
| account-deletion | Deleting an account removes what the person contributed, keeps what the institution answered, and is repeatable. | `apps/web/tests/account-deletion.integration.test.ts` :: `deleting removes what the person contributed, keeps what the institution answered, and is repeatable` |
| offline-snapshot | The offline artifact contains first-party published data only, and a revoked version answers 410. | `apps/web/tests/offline-snapshot.integration.test.ts` :: `revokes affected versions with 410 on abuse/privacy removal and pauses manifest until replacement succeeds` |
| residency-passport | A stamp needs a signed-in member, a close fix and a published place; retries create one encrypted stamp. | `apps/web/tests/passport.integration.test.ts` :: `concurrent retries create one encrypted stamp and one audit` |
| safety-and-blocking | A report is scoped to the content's municipality, and blocking hides raw contributions from the blocker only. | `apps/web/tests/safety.integration.test.ts` :: `blocking hides raw contributions from the blocker only and is reversible` |
| identity-and-staff | Staff procedures need a verified, session-bound second factor and stay inside the staff member's municipality. | `apps/web/tests/staff-totp.integration.test.ts` :: `denies staff procedures without a verified staff session and grants session-bound access after TOTP or recovery code step-up` |
| notifications | Traffic fan-out needs explicit municipal and category consent and never copies unreviewed text. | `apps/web/tests/native-notifications.integration.test.ts` :: `traffic fan-out requires explicit municipal/category consent and never copies unreviewed text` |
| platform-edges | Liveness, readiness, the crash sink and the artifact routes answer without hanging, and the crash sink redacts personal data. | `apps/web/tests/platform.integration.test.ts` :: `a client error is accepted as one JSON line with personal data redacted` |
| production-invariants | A failed audit rolls back its mutation, and concurrent retries commit once. | `apps/web/tests/production.integration.test.ts` :: `a failed audit rolls back its domain mutation and outbox` |
| province-data | The three municipalities match their official ONE codes and areas. | `apps/web/tests/boundaries-data.test.ts` :: `carry exactly the three municipalities, by ONE P-code` |
| observability | Every log event is one parseable line, and personal data is redacted by field name and by shape. | `apps/web/tests/log.test.ts` :: `fields that name personal data are redacted at any depth` |
| realtime-cap | The connection limiter caps one client and the process, and a released slot is reusable. | `apps/web/tests/connection-limit.test.ts` :: `caps one client without affecting another` |

## 2. Every failure observable

The server writes JSON lines, one object per event, with a request ID that also
travels in the response header. The logger redacts sensitive field names and
sensitive shapes (email addresses and phone numbers), so a copied log line does
not become a second copy of personal data.

The rule that keeps it honest is mechanical. A `catch` block whose body is only
comments is a lost error unless it carries `// expected: <reason>`. The same
applies to `.catch(() => undefined)` and `.catch(() => {})`. The checker fails
the build on anything unmarked, so "we handled it" has to say why. The marker is
not a waiver for logging every expected condition; it is a prompt to decide
whether the reader should see it.

The Expo app reports handled client errors to `/api/client-errors`, which
validates an 8 KB body, rate-limits it, and writes one sanitized log line with
no identity, coordinates or screen content. A field failure therefore reaches
the same log stream as a server failure.

The gate's own rules are tested in `apps/web/tests/quality-gate.test.ts`: a title in a
comment or under `test.skip` is not evidence, and an empty catch is reported
unless it carries a reason.

## 3. Every document executable

`bun run check:docs` reads every Markdown file, including the historical
archives, and checks:

- every `bun run <name>` names an existing file or a package script. The checker
  uses the mobile package after `cd apps/mobile` in a code block and the root
  package otherwise.
- every fenced `bash`/`sh` block is valid shell after placeholders are written
  as shell values rather than angle-bracket redirections;
- every relative link resolves;
- every backticked repo path and migration number exists;
- every server env var the schema reads is documented in `.env.example`, and
  every documented var is read outside that file.

The result is that a handover guide cannot name a deleted script, a removed
variable or a shell snippet that fails before it does anything.

## 4. Every external dependency degradable

Each row is a provider the product can lose without losing the product. The
test runs the real module in a process configured to fail, not a mock.

<!-- quality:degradation -->
| Dependency | When | Behaviour | Evidence |
| --- | --- | --- | --- |
| Google Routes | No server key | Directions answer `SERVICE_UNAVAILABLE` with `reason: unavailable`; the app offers the map handoff instead. | `apps/web/tests/degradation.test.ts` :: `routing without a key refuses the request and names the reason` |
| APNs push | No APNs key | Delivery is skipped and the in-app notification remains. | `apps/web/tests/degradation.test.ts` :: `push without a provider token is skipped, not failed` |
| Resend | No API key, log delivery off | Email fails safely instead of writing a sign-in link to the log. | `apps/web/tests/degradation.test.ts` :: `email without a provider fails safely instead of logging a link` |
| S3 / SeaweedFS | Endpoint unreachable | Readiness reports `degraded` with `storage: false`; the process stays up. | `apps/web/tests/degradation.test.ts` :: `readiness turns a dead object store into a degraded answer` |
| PostgreSQL | Unreachable | Readiness reports `degraded` with `database: false`; the process stays up. | `apps/web/tests/degradation.test.ts` :: `readiness turns an unreachable database into a degraded answer` |
| Nominatim | `GEOCODER=none` | Address search returns no external results and says geocoding is off; place search still works. | `apps/web/tests/degradation.test.ts` :: `a disabled geocoder returns no addresses and says so to the client` |
| Google Places photos | No server key | The thumbnail route answers 404 and the interface falls back to its own image. | `apps/web/tests/degradation.test.ts` :: `a missing image-provider key leaves the thumbnail route at 404` |
| Realtime clients | Connection budget exhausted | The limiter refuses the new stream before it opens; existing streams keep their slots. | `apps/web/tests/connection-limit.test.ts` :: `caps the process even when every client is within its own allowance` |

## 5. Every release reversible

A tag is the deployable unit. `scripts/ops/release.sh` refuses to create one unless
the working tree is clean, the version is free, typecheck, lint, the aggregate
integration suite, the production build, the documentation gate and the quality
gate all pass. It then restores the newest backup into a throwaway database
before it tags. A release therefore costs a disposable database and object
store, and it proves the rollback path on the way in.

The integration suite refuses to run against a database whose name does not
contain `test`, so a release cannot quietly test development data. Point the
checkout at the disposable stack, or pass the two overrides on the command
line.

Migrations are forward-only. Rolling back therefore means restoring the backup
taken before the update, then checking out the previous tag. That path is
rehearsed against a real dump, not assumed:

```bash
BACKUP_DIR=/var/backups/ruta-cibao infra/backup/backup.sh
infra/backup/restore-rehearsal.sh
```

The rehearsal creates a throwaway database on the running Postgres, restores
the dump into it, checks that the schema and core tables are present, and drops
it. It never touches the configured database.

Rehearsal record:

| Date | Dump | Result |
| --- | --- | --- |
| 2026-10-29 | 1.3 MB `pg_dump -Fc` of the local stack, 9 member profiles | passed; schema and core tables present, throwaway database dropped |

Cut a release with:

```bash
DATABASE_URL=postgresql://ruta:ruta@localhost:5432/ruta_cibao_tests \
S3_BUCKET=ruta-cibao-tests \
BACKUP_DIR=/var/backups/ruta-cibao \
scripts/ops/release.sh 0.1.0
```

`BACKUP_DIR` is where the newest `db-*.dump` lives. Take one with
`infra/backup/backup.sh` if it is stale or absent. There is no flag to skip the
rehearsal: a tag that has not just restored a backup is a promise the project
cannot keep.

## Suite inventory

Every integration suite, and what it protects. A new suite that is not listed
here fails the quality gate.

| Suite | What it proves |
| --- | --- |
| `apps/web/tests/account-deletion.integration.test.ts` | Erasure, ledger replay, last-admin guard |
| `apps/web/tests/consultations.integration.test.ts` | Case opening, support, publication, answers, notifications |
| `apps/web/tests/degradation.test.ts` | Provider loss, in isolated processes |
| `apps/web/tests/map-layer.integration.test.ts` | Boundaries, tiles, clustering, tile validation |
| `apps/web/tests/media-storage.integration.test.ts` | Photo reservation, normalization, publish, cleanup |
| `apps/web/tests/moderation.integration.test.ts` | Decisions, scope, idempotency, notifications |
| `apps/web/tests/native-notifications.integration.test.ts` | Devices, preferences, fan-out, ownership |
| `apps/web/tests/offline-snapshot.integration.test.ts` | Artifact contents, revocation, manifest pause |
| `apps/web/tests/passport.integration.test.ts` | Stamps, proximity, concurrency, archive |
| `apps/web/tests/platform.integration.test.ts` | Health, readiness, crash sink, artifact routes |
| `apps/web/tests/production.integration.test.ts` | Audit atomicity, concurrent retries, staff scope |
| `apps/web/tests/safety.integration.test.ts` | Reports, blocking, visibility |
| `apps/web/tests/search.integration.test.ts` | Fuzzy search, accents, categories, blocks |
| `apps/web/tests/staff-totp.integration.test.ts` | Second factor, staff session, municipality scope |
| `apps/web/tests/submit-place.integration.test.ts` | Submission, duplicates, idempotency, business details |

Administrative navigation boundary regressions live in
`apps/web/tests/admin-navigation.test.ts`: empty municipality filters, locked and
multi-municipality scopes, section aliases and segment-aware record navigation.

## Mobile device checks

The shared API guarantees are covered by the integration matrix above.
[Mobile](MOBILE.md#maestro) documents the Maestro flows for phone sign-in
and submitting a place with a photo.

## Running the gates

```bash
bun run typecheck
bun run lint
bun run test
bun run check:docs
bun run check:quality
```

Content coverage is reported, not gated. `bun run report:place-images [origin]`
warns about each published place with no image and always exits 0.

The integration suites need a disposable local database and object store:

```bash
docker compose --env-file .env -f infra/docker-compose.yml up -d postgres storage
DATABASE_URL=postgresql://ruta:ruta@localhost:5432/ruta_cibao_tests \
  S3_BUCKET=ruta-cibao-tests \
  bun run test:db
```

The storage suites also need the test bucket created once:

```bash
AWS_ACCESS_KEY_ID=minioadmin AWS_SECRET_ACCESS_KEY=minioadmin \
  AWS_ENDPOINT_URL=http://localhost:9000 S3_BUCKET=ruta-cibao-tests \
  CORS_ORIGIN='*' bun run scripts/ops/init-storage.ts
```
