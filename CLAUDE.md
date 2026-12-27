# Bihar Family Tree

A website where families from Bihar's 38 districts record their ancestral tree and view it as an interactive drawing.

- `PROMPT.md`: product brief. It decides what we build.
- `docs/PLAN.md`: schema, API, pages, layout approach, risks. Update it when a decision changes.

**Status: Phase 1 built, waiting for the owner's approval.** Work one phase at a time and stop for approval after each. Update this line when a phase is approved.

## Stack

Angular 22 (standalone, signals, strict TypeScript), Java 25, Spring Boot 4.2, Maven wrapper, MySQL 9.7 LTS, Flyway. Everything runs inside WSL (`Ubuntu-22.04`), which has Node 24, JDK 25 and Docker Engine. Docker Desktop is not used: its start-up check fails on this computer. Windows itself has older Node and Java, so do not run builds there.

## Structure

```
backend/    Spring Boot, packaged by feature: auth, district, tree, person, photo, review, privacy, admin, common
frontend/   Angular: src/app/{core,shared,features}; tree layout in features/tree/layout
e2e/        Playwright tests
docs/       Plan and guides
scripts/    start.sh runs everything for development
compose.yaml, .env.example
```

## Commands

Run these inside WSL from the project folder (`wsl -d Ubuntu-22.04` opens it there).

| Task | Command |
|---|---|
| Start everything | `bash scripts/start.sh` |
| Backend tests (starts its own MySQL) | `cd backend && ./mvnw test` |
| Frontend unit tests | `cd frontend && npx ng test --watch=false` |
| Frontend production build | `cd frontend && npx ng build` |
| End-to-end tests (site must be running) | `cd e2e && npx playwright test` |

From Windows tools, use `wsl.exe -d Ubuntu-22.04 -e bash -lc '...'`. With `--` instead of `-e`, `$?` and `$VAR` are expanded too early and failures can look like successes. WSL stops when nothing is using it, and the containers stop with it.

Project MySQL uses port **3307**. A separate MySQL 8.0 service runs on this computer: do not touch it. Mailpit's inbox is at http://localhost:8025.

## Rules that must not be broken

- Every read or change of a tree, person or photo goes through `TreeAccess`, and every response through `PersonView`. Never return an entity as JSON.
- Outside the owner and assigned moderators, a living person is only "Living". Unknown life status counts as living.
- Never invent a date part. Store year, month, day and precision separately.
- Block impossible facts; only warn about unlikely ones. Unknown information never blocks saving.
- Never collect Aadhaar numbers, ID documents or caste.
- Never put personal data in logs or audit entries. Record field names, not values.
- Every new endpoint gets a test that user A cannot reach user B's data.

## Conventions

- Flyway owns the schema (`V<number>__<description>.sql`); Hibernate only validates. Never edit a migration that has been merged.
- `UNION` is reserved in SQL: the table and class are `partnership` / `Partnership`.
- Errors use `ProblemDetail` with a stable `code` and a message an ordinary person can understand.
- Tree layout is pure TypeScript with no DOM or Angular imports.
- All visible text goes through Transloco keys, in English and Hindi. Mark Hindi `needs review` until a native speaker checks it.
- Use design tokens, not raw colours. Haldi yellow is never used for text or icons on a light background.
- Secrets come from environment variables. Commit `.env.example`, never `.env`.
- Make small commits with clear messages. Leave no stubs that look finished.
- Do not add features beyond the brief; suggest them at the end of a phase.
