# Bihar Family Tree (बिहार वंशवृक्ष)

A website where families from Bihar's 38 districts record their ancestors, add photos from birth to death, and see it all as an interactive family tree. It works in English and Hindi, on phones and computers.

![The home page, with a sample family tree](docs/images/home.png)

## What it does

- **Interactive family tree:** drag, zoom, search, and open anyone to see their details. It handles remarriages, adoption, step-parents and marriages between cousins.
- **A life in photos:** each person's pictures in date order, from birth to death.
- **Honest about what is unknown:** "about 1920" is a good answer, and so is leaving a date blank. Impossible facts, such as a child born before their parent, are blocked.
- **Private by default:** only the owner can open a new tree. If it is shared, living people appear to others only as "Living".
- **Reviewed by people:** moderators check trees from their own districts before they can be made public.
- **Find families:** filter shared trees by district, sub-district (block) and village.
- **Save or print:** download a tree as a PDF or a picture.
- **Your data stays yours:** download everything, or delete your account and all your trees.

![A sample family tree with one person's details open](docs/images/tree.png)

All the families and faces shown here are invented.

## Built with

| Part | Technology |
|---|---|
| Frontend | Angular 22, TypeScript |
| Backend | Java 25, Spring Boot 4.2 |
| Database | MySQL 9.7, with Flyway for changes |
| Tests | JUnit, Vitest, Playwright |
| Running it | Docker, and Caddy on the real website |

## Run it on your computer

You need Linux, or Ubuntu inside WSL on Windows, with **Docker Engine**, **Java 25** and **Node 24**. Run every command there, from the project folder.

1. Create your settings file, then open `.env` and replace each `change-me` with a value of your own. To use the sample families or browser tests, also set `ADMIN_EMAIL=admin@example.test`:

   ```bash
   cp .env.example .env
   ```

2. Start everything. The first start takes longer, because it downloads what it needs:

   ```bash
   bash scripts/start.sh
   ```

3. Open <http://localhost:4200>. Emails, including the code you need to register, arrive in a test inbox at <http://localhost:8025>.

4. If you want sample families to look at, run this in a second terminal while the site is running. The logins are in [scripts/dev-client.mjs](scripts/dev-client.mjs):

   ```bash
   node scripts/seed.mjs
   ```

To send real emails while developing, see [docs/GMAIL.md](docs/GMAIL.md).

## Run the tests

| Tests | Command |
|---|---|
| Backend | `cd backend && ./mvnw test` |
| Frontend | `cd frontend && npx ng test --watch=false` |
| In a real browser | `cd e2e && npm install && npx playwright install chromium && npx playwright test` |

The browser tests need the site to be running with `GMAIL=off` and the `ADMIN_EMAIL` from step 1.

## Find your way around

```
backend/    the API, one folder per feature
frontend/   the website
e2e/        browser tests
scripts/    start, sample data, backup and restore
deploy/     web server settings for the real website
docs/       guides
```

| Guide | What it covers |
|---|---|
| [docs/LEARN.md](docs/LEARN.md) | New to coding? Start here |
| [docs/PLAN.md](docs/PLAN.md) | Design decisions, database and API |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Putting it online, backups and restore |
| [PROMPT.md](PROMPT.md) | The original brief |

## Before using it with real families

The Hindi text has not yet been checked by a native speaker, and the site does not have a privacy notice yet. It stores personal details and photos, so get legal advice on privacy and consent first.

Never commit `.env`: it holds passwords.

## Credits and rights

The district map uses [geoBoundaries](https://www.geoboundaries.org) India data from 2021, cut down to Bihar, under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/). [district-map.json](frontend/src/app/features/trees/district-map.json) stays under that licence.

© 2026 Bihar Family Tree. All rights reserved.
