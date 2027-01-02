# Ruta Cibao

Read [README.md](README.md) for setup and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for how the
parts fit. [REVIEW.md](REVIEW.md) lists what always matters in a review.

When you create or modify tests, follow [TESTS.md](TESTS.md).

- `bun run check`: types, lint, docs, quality gates and the tests that need no services.
- `bun test apps/mobile`: the mobile app's tests.
- `bun run test:db`: every web suite, against a disposable database and bucket on this machine.
- A new `*.integration.test.ts` needs its promise in [docs/QUALITY.md](docs/QUALITY.md).
- Rules about source text (copy style, message keys) belong in `scripts/checks/`, not in a test.
