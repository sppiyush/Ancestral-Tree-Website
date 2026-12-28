# Learn to build software with Bihar Family Tree

This guide is for you if you are new to coding. It uses one real website, Bihar Family Tree, to teach how software is built, what every file is for, and how developers think.

You do not need to understand everything the first time. Nobody does. Read a part, open the real files beside it, change something small, and see what happens.

## Contents

1. [How to use this guide](#1-how-to-use-this-guide)
2. [What the website does](#2-what-the-website-does)
3. [The big picture](#3-the-big-picture)
4. [Start the website on your computer](#4-start-the-website-on-your-computer)
5. [The languages, in small bites](#5-the-languages-in-small-bites)
6. [Your first complete feature: the list of districts](#6-your-first-complete-feature-the-list-of-districts)
7. [A bigger journey: adding a person](#7-a-bigger-journey-adding-a-person)
8. [The database](#8-the-database)
9. [Safety and privacy](#9-safety-and-privacy)
10. [Tests](#10-tests)
11. [Git: saving your work](#11-git-saving-your-work)
12. [When something breaks](#12-when-something-breaks)
13. [How a developer thinks](#13-how-a-developer-thinks)
14. [Practice tasks](#14-practice-tasks)
15. [Your first real feature: a nickname](#15-your-first-real-feature-a-nickname)
16. [Every file and what it is for](#16-every-file-and-what-it-is-for)
17. [Word list](#17-word-list)
18. [What to learn next](#18-what-to-learn-next)

---

## 1. How to use this guide

A suggested pace, at one or two hours a day:

| Week | Read | Do |
|---|---|---|
| 1 | Parts 2 to 4 | Start the site. Use it as a normal person would: register, make a tree, add ten relatives |
| 2 | Part 5 | Practice tasks 1 to 3 |
| 3 | Parts 6 and 7 | Follow the code with the files open. Practice tasks 4 and 5 |
| 4 | Parts 8 to 11 | Run the tests, break one on purpose, fix it. Practice tasks 6 and 7 |
| 5 | Parts 12 and 13 | Build the nickname feature in part 15 |

Three habits to start today:

- **Keep a notebook.** Write down each new word and each error message you solve. You will meet them again.
- **Guess before you look.** Before you run something, say what you expect. When you are wrong, you have found the exact thing to learn.
- **Ask good questions.** Say what you wanted, what you did, what happened, and what you have already tried.

Part 16 lists every file. Use it like a dictionary: look things up there, do not read it from top to bottom.

## 2. What the website does

People from Bihar's 38 districts record their family tree.

- Someone **registers** and confirms their email with a 6-digit code.
- They **start a tree**: district, block, village and family name.
- They **add people** and say how they are related. The site draws the tree.
- They **add photos**, from birth to death.
- They can **send the tree for review**. A moderator for that district checks it.
- They choose **who can see it**. Living people's details stay hidden from others.

There are four kinds of visitor, and most of the code cares which one you are:

| Who | Can do |
|---|---|
| Owner | Everything in their own tree |
| Moderator | See and review trees in their districts, once the owner asks. Cannot edit |
| Admin | Choose moderators and answer requests to remove details. Cannot open private trees |
| Everyone else | See shared trees, with living people shown only as "Living" |

> **Think like a developer.** Before any code, know who uses the thing and what they want. If you cannot explain a feature in one plain sentence, you are not ready to build it.

## 3. The big picture

Almost every website has three parts. Think of a restaurant.

| Part | Restaurant | In this project | Folder |
|---|---|---|---|
| **Frontend** | The dining room and menu: what guests see and touch | Angular, written in TypeScript, HTML and CSS | [`frontend/`](../frontend) |
| **Backend** | The kitchen: takes orders, follows the rules, decides what may leave | Spring Boot, written in Java | [`backend/`](../backend) |
| **Database** | The store room: keeps everything safe when the lights go off | MySQL, spoken to in SQL | [`db/migration/`](../backend/src/main/resources/db/migration) |

```mermaid
flowchart LR
  P[Person] --> F["Frontend<br/>in the browser"]
  F -- "request: please save this" --> B["Backend<br/>on the server"]
  B -- "answer, as JSON" --> F
  B --> D[("Database")]
  B --> S["Photo files"]
  B --> E["Email"]
```

The frontend runs on the **visitor's own device**. The backend and database run on **our server**. This one fact explains many decisions:

- A visitor can change anything in their own browser. So the frontend can be helpful, but only the backend can be **trusted** to enforce a rule.
- The two sides talk by sending messages over the internet. That is slow and can fail, so the frontend must always handle "still loading" and "it did not work".

### Requests and answers

The frontend asks for things using **HTTP**. Each request has a method (what to do) and an address (to what):

| Method | Means | Example here |
|---|---|---|
| `GET` | Show me | `GET /api/districts` |
| `POST` | Make a new one | `POST /api/trees/7/people` |
| `PUT` | Change this one | `PUT /api/people/12` |
| `DELETE` | Remove it | `DELETE /api/people/12` |

The answer has a **status number**. You will see these every day:

| Number | Means | Whose problem |
|---|---|---|
| 200, 201, 202, 204 | It worked | Nobody's |
| 400, 422 | What you sent is not right | The sender |
| 401 | Log in first | The sender |
| 403 | You may not do that | The sender |
| 404 | Not found, or not yours to know about | The sender |
| 409 | It clashes with something, such as someone else's change | The sender |
| 429 | Too many tries, slow down | The sender |
| 500 | Our code broke | **Us** |

The set of addresses a backend answers is called its **API**. The full list is in [PLAN.md](PLAN.md), under "API".

### Try it

With the site running, open http://localhost:4200/api/districts in your browser. That is the backend's answer with no frontend on top: plain text in a format called **JSON**. The frontend's whole job is to turn text like this into something pleasant.

## 4. Start the website on your computer

The project runs inside **WSL**, which is Linux living inside Windows. Real servers mostly run Linux, so this keeps your computer close to the real thing.

Open PowerShell, then enter Linux:

```powershell
wsl -d Ubuntu-22.04 --cd "C:\Users\Piyush-PC\Documents\Coding\Ancestral-Tree-Website"
```

You are now in the project folder, inside Linux. Start everything:

```bash
bash scripts/start.sh
```

Leave that window open. `Ctrl+C` stops the site. Then open:

- http://localhost:4200 for the website
- http://localhost:8025 for the test inbox, where emails land while `GMAIL=off` in `.env`

`localhost` means "this computer". The number after the colon is a **port**, like a flat number in a building: one computer, many programs, each behind its own door.

| Port | Who lives there |
|---|---|
| 4200 | Frontend |
| 8080 | Backend |
| 3307 | Database |
| 8025 | Test inbox |

**What did `start.sh` just do?** Open [`scripts/start.sh`](../scripts/start.sh) and read it. It is short:

1. Checks that the settings file `.env` exists.
2. `docker compose up` starts the database and the test inbox. **Docker** runs programs in sealed boxes called **containers**, so you do not install MySQL by hand. The boxes are described in [`compose.yaml`](../compose.yaml).
3. `./mvnw spring-boot:run` starts the backend. **Maven** downloads the Java libraries and builds the code.
4. `npx ng serve` starts the frontend. **npm** and **npx** do the same job for JavaScript.

**On a new computer** you also need Ubuntu in WSL with Docker Engine, Java 25 and Node 24, and a `.env` file: copy `.env.example` to `.env` and replace each `change-me`.

### Commands you will use every day

Run these inside WSL.

| Command | What it does |
|---|---|
| `pwd` | Which folder am I in? |
| `ls` | What is in this folder? |
| `cd backend` | Go into a folder. `cd ..` goes back up |
| `cat compose.yaml` | Show a file |
| `git grep -n "occupation"` | Find a word in every project file. **You will use this constantly** |
| `Ctrl+C` | Stop the program that is running |

### Secrets

[`.env.example`](../.env.example) lists the settings and is saved in Git. Your own `.env` holds the real passwords and is **never** saved in Git. [`.gitignore`](../.gitignore) makes sure of that. If a password ever reaches Git, treat it as stolen and change it, even if you delete it a minute later: Git remembers.

## 5. The languages, in small bites

You will meet seven kinds of file. You do not need to master any of them before you start. Learn to **read** them first.

### HTML: what is on the page

HTML is made of **tags** that wrap content. This is from the footer in [`app.ts`](../frontend/src/app/app.ts):

```html
<nav [attr.aria-label]="'footer.links' | transloco">
  <a routerLink="/families">{{ 'nav.find' | transloco }}</a>
</nav>
```

- `<nav>` is a group of links, and `<a>` is one link.
- `{{ ... }}` is Angular, not HTML. It means "work this out and put the answer here".
- `'nav.find' | transloco` looks up the text called `nav.find` in the reader's language.

Choose a tag for what it **means**, not how it looks. A `<button>` works with a keyboard and is announced by a screen reader. A clickable `<div>` does neither.

### CSS: how it looks

```css
.rights { padding-top: var(--space-4); border-top: 1.5px solid var(--rule); color: var(--kajal-soft); }
```

Read it as: "everything with the class `rights` gets space above, a thin line on top, and softer text".

`var(--kajal-soft)` is a named colour. All of them are in [`styles.scss`](../frontend/src/styles.scss). We never write a raw colour in a component, because then changing the design would mean hunting through eighty files.

`@media (min-width: 48rem)` means "only on wider screens". We design for the phone first, then add rules for bigger screens.

### TypeScript: how the page behaves

TypeScript is JavaScript with **types**: you say what kind of thing each value is, and mistakes are caught before anyone runs the code. From [`family.ts`](../frontend/src/app/features/family/family.ts):

```ts
/** A name in the reader's language if there is one, otherwise in the other. Null when no name is known. */
export function nameOf(details: PersonDetails, language: Language): string | null {
  return language === 'hi' ? (details.nameHi ?? details.nameEn) : (details.nameEn ?? details.nameHi);
}
```

- `function nameOf(...)` is a **function**: give it things, get an answer back.
- `details: PersonDetails` means "`details` must be a `PersonDetails`".
- `: string | null` means the answer is text, or nothing at all.
- `a ? b : c` means "if `a`, then `b`, otherwise `c`".
- `x ?? y` means "`x`, but if there is no `x`, then `y`".

So: in Hindi, give the Hindi name, or the English one if there is no Hindi name. In English, the other way round.

### Angular: building pages from pieces

A **component** is one piece of a page with its own HTML, CSS and TypeScript, all in one file here. [`notice.ts`](../frontend/src/app/shared/notice.ts) is a whole component in about 20 lines. Its important parts:

```ts
@Component({
  selector: 'app-notice',      // use it anywhere by writing <app-notice>
  template: `...`,             // its HTML
  styles: `...`,               // its CSS, which affects nothing else
})
export class Notice {
  readonly text = input<string | null>(null);              // given by whoever uses it
  readonly kind = input<'problem' | 'success'>('problem');
}
```

Four Angular ideas cover most of this project:

| Idea | What it is | Example |
|---|---|---|
| **Signal** | A box holding a value. When the value changes, the page updates itself | `busy = signal(false)`, read with `busy()`, change with `busy.set(true)` |
| **Computed** | A value worked out from other signals, always up to date | `mine` in [`family-store.ts`](../frontend/src/app/features/family/family-store.ts) |
| **Service** | Shared code without a page of its own. You ask for it with `inject(...)` | [`auth.ts`](../frontend/src/app/core/auth.ts) knows who is logged in |
| **Route** | Which component to show for which address | [`app.routes.ts`](../frontend/src/app/app.routes.ts) |

### Java: the rules on the server

Java also has types. Code lives in **classes**. From [`FamilyRules.java`](../backend/src/main/java/in/bihartree/person/FamilyRules.java):

```java
if (person.death().certainlyBefore(person.birth())) {
	add(Kind.DEATH_BEFORE_BIRTH, member.id());
}
```

You can almost read it aloud: "if the person's death is certainly before their birth, note that problem". That is not luck. Someone chose the names carefully.

- A **class** describes a kind of thing and what it can do. An **object** is one such thing.
- A **record** is a small class that only holds values, like a filled-in form.
- `private` means "only this class may use it". Hide as much as you can: what nobody else uses, you can change safely.
- Words starting with `@` are **annotations**. They tell Spring to do work for you: `@GetMapping("/api/districts")` means "run this when someone asks for that address".

### SQL: talking to the database

```sql
SELECT name_en, birth_year FROM person WHERE tree_id = 1 ORDER BY birth_year;
```

"Give me the English name and birth year of everyone in tree 1, oldest first."

### JSON and YAML: plain data

JSON carries data between frontend and backend, and holds our translations in [`en.json`](../frontend/src/app/i18n/en.json) and [`hi.json`](../frontend/src/app/i18n/hi.json). YAML holds settings, such as [`application.yaml`](../backend/src/main/resources/application.yaml). In YAML, **the spaces at the start of a line matter**. In JSON, a missing or extra comma breaks the whole file.

## 6. Your first complete feature: the list of districts

This is the smallest feature that passes through every layer. Open each file as you go. When you can explain this path, you understand the shape of the whole project.

```mermaid
sequenceDiagram
  participant Page as district-picker.ts
  participant Service as districts.ts
  participant Controller as DistrictController
  participant Repo as DistrictRepository
  participant DB as MySQL
  Page->>Service: which districts are there?
  Service->>Controller: GET /api/districts
  Controller->>Repo: findAllByOrderByNameEn()
  Repo->>DB: SELECT ... ORDER BY name_en
  DB-->>Repo: 38 rows
  Repo-->>Controller: 38 District objects
  Controller-->>Service: JSON
  Service-->>Page: the page draws the list
```

**1. The table.** [`V3__districts.sql`](../backend/src/main/resources/db/migration/V3__districts.sql) creates the `district` table and fills in all 38.

**2. The entity.** [`District.java`](../backend/src/main/java/in/bihartree/district/District.java) is the Java shape of one row. `@Entity` connects the class to the table. The column `name_en` becomes the field `nameEn` by itself.

**3. The repository.** [`DistrictRepository.java`](../backend/src/main/java/in/bihartree/district/DistrictRepository.java) fetches rows:

```java
List<District> findAllByOrderByNameEn();
```

There is no code inside. Spring reads the **name** of the method and writes the SQL for you.

**4. The controller.** [`DistrictController.java`](../backend/src/main/java/in/bihartree/district/DistrictController.java) answers the web address:

```java
@GetMapping("/api/districts")
List<DistrictResponse> list() {
	return districts.findAllByOrderByNameEn().stream()
			.map(d -> new DistrictResponse(d.getId(), d.getSlug(), d.getNameEn(), d.getNameHi()))
			.toList();
}
```

It turns each `District` into a `DistrictResponse` before sending it. Why not send `District` itself? Because one day someone may add a private field to it, and it would leak to the whole world without anyone noticing. **We always choose what leaves the kitchen.**

**5. The frontend service.** [`districts.ts`](../frontend/src/app/features/trees/districts.ts) asks for the list once and shares it:

```ts
readonly all = httpResource<District[]>(() => '/api/districts');
```

**6. The page.** [`district-picker.ts`](../frontend/src/app/features/trees/district-picker.ts) loops over the districts with `@for`, and shows a message with a "try again" button if loading fails.

**7. The test.** [`DistrictTests.java`](../backend/src/test/java/in/bihartree/district/DistrictTests.java) checks that anyone gets 38 districts, in both languages.

> **Think like a developer.** Database, entity, repository, controller, service, page, test. Almost every feature here is this same path. When you are lost, ask: "which of these seven am I in?"

## 7. A bigger journey: adding a person

Now a feature with real rules. You fill in a form to add a child and press **Add to tree**. Follow it.

**1. The page: [`add-person.ts`](../frontend/src/app/features/family/add-person.ts).** `save()` reads the form and asks the store to add the person. The fields are in [`person-fields.ts`](../frontend/src/app/features/family/person-fields.ts), because the "edit person" page needs the same ones. Two pages, one set of fields.

**2. The store: [`family-store.ts`](../frontend/src/app/features/family/family-store.ts).** It sends the request, then loads the family again, so that every part of the page shows the same thing:

```ts
private async save<T>(request: Observable<T>): Promise<T> {
  const result = await firstValueFrom(request);
  await this.refresh();
  return result;
}
```

**3. The interceptor: [`session-interceptor.ts`](../frontend/src/app/core/session-interceptor.ts).** Every request passes through here. It adds a security header, and sends you to log in if your session has ended. It is written once, so no page can forget it.

**4. The security check: [`SecurityConfig.java`](../backend/src/main/java/in/bihartree/common/SecurityConfig.java).** This is the first thing the request meets in the backend. Not logged in? It stops here with a 401.

**5. The controller: [`FamilyController.java`](../backend/src/main/java/in/bihartree/person/FamilyController.java).** It checks the shape of the request (`@Valid`), hands the work over, and shapes the answer. There are no family rules here. Controllers should be thin.

**6. The service: [`FamilyService.java`](../backend/src/main/java/in/bihartree/person/FamilyService.java).** This is the heart of it. Read the method called `change`. In plain words:

1. Lock the tree, so that two changes cannot happen at the same moment. This also checks that you own it.
2. List every problem the family has **before** the change.
3. Make the change.
4. List every problem **after** it.
5. Anything new was caused by you. If it is impossible, refuse. If it is only unlikely, ask you to confirm.
6. If it was refused, **undo everything**.

Step 6 costs us no code. The work happens inside a **transaction**: a group of database changes that all happen or none do. If something throws an error half way, the database goes back to how it was.

**7. The rules: [`FamilyRules.java`](../backend/src/main/java/in/bihartree/person/FamilyRules.java).** "A child cannot be born before their parent" lives here. This class knows nothing about the web or the database. You give it a family and a date, and it gives back a list of problems. That makes it easy to test.

**8. The answer: [`PersonView.java`](../backend/src/main/java/in/bihartree/person/PersonView.java).** Everything about a person leaves through here. It hides living people from anyone who should not see them.

**9. Back in the browser: [`save-flow.ts`](../frontend/src/app/shared/save-flow.ts).** If the backend said `NEEDS_CONFIRMATION`, it shows the warning and a "save anyway" choice. If all went well, you go back to the tree and [`tree-canvas.ts`](../frontend/src/app/features/tree/tree-canvas.ts) draws the new person.

### Watch it happen

This is the best exercise in the whole guide:

1. In your browser press `F12` and open the **Network** tab.
2. Add a person to a tree.
3. Click the request called `people`. Look at **Payload** (what you sent), **Response** (what came back) and the status number.
4. Now add a child born in 1900 to a parent born in 1950. Look at the response again. Find that `code` in the Java files with `git grep -n "IMPOSSIBLE"`.

> **Think like a developer.** Each file has one job, and you can say it in one sentence. When you cannot, the file is probably doing two jobs.

## 8. The database

Data lives in **tables**. Each row is one thing, and each column is one fact about it.

```mermaid
erDiagram
  app_user ||--o{ family_tree : owns
  district ||--o{ family_tree : "is the place of"
  family_tree ||--o{ person : contains
  person ||--o{ partnership : "is a partner in"
  person ||--o{ parent_child : "is a parent or child in"
  person ||--o{ photo : has
```

- Every row has an **id**, a number that never changes.
- A **foreign key** is a column holding another row's id. `person.tree_id` says which tree a person belongs to.
- A **constraint** is a rule the database itself enforces. In [`V4__families.sql`](../backend/src/main/resources/db/migration/V4__families.sql), `CHECK (parent_id <> child_id)` means nobody can be their own parent, even if our Java code has a bug.

### Why relationships have their own tables

A beginner might put `father_id` and `mother_id` on `person`. It works, until a child is adopted and has four parents, or someone marries twice. So "is a parent of" is its own table, `parent_child`, with one row per link. **Real life is messier than your first idea.** Ask about the odd cases before you design a table: they are expensive to change later.

Dates are the same. We store year, month and day in separate columns, because a grandmother may be "born about 1920". Forcing a full date would make people invent one.

### Migrations: changing the database safely

You never change a table by hand. You write a numbered file in [`db/migration/`](../backend/src/main/resources/db/migration), such as `V8__something.sql`. When the backend starts, a tool called **Flyway** runs any files it has not run before, in order. Every copy of the site ends up with the same tables.

**Never edit a migration that has already been merged.** Other computers have already run it and will not run it again. Write a new one.

### Look inside

With the site running, inside WSL:

```bash
docker compose exec mysql sh -c 'mysql -u$MYSQL_USER -p$MYSQL_PASSWORD $MYSQL_DATABASE'
```

Try `SHOW TABLES;` and then `SELECT id, family_name, village FROM family_tree LIMIT 10;`. Leave with `exit`. Use only `SELECT` here. An `UPDATE` or `DELETE` without a `WHERE` changes every row, and there is no undo button.

## 9. Safety and privacy

This site holds facts about real families, some of them living, some of them children. A mistake here can hurt someone. These ideas matter in every project you will ever work on.

**Never trust what arrives from the browser.** Anyone can send any request, without using our pages. The frontend checks forms to be kind. The backend checks them to be safe.

**"Logged in" is not "allowed".** Suppose you open `/trees/7` and change the address to `/trees/8`. The backend must ask whether tree 8 is yours. Forgetting this is one of the most common serious mistakes on the web. Here, one class answers the question for everything: [`TreeAccess.java`](../backend/src/main/java/in/bihartree/tree/TreeAccess.java).

**Do not reveal that something exists.** If tree 8 is private, we answer "not found", the same as for a tree that was never made. "Not allowed" would already tell a stranger something.

**Passwords are never stored.** We store a **hash**: a scramble that can be checked but not turned back. If the database is stolen, the passwords are not in it.

**When unsure, choose the private answer.** If nobody said whether a person is alive, we treat them as living and hide them.

**Keep private things out of logs.** Logs are copied, shared and forgotten. Our audit log records that "a birth date changed", never what it changed to.

> **Think like a developer.** For everything you build, ask: "how would I misuse this, if I were someone else?"

## 10. Tests

A test is a small program that checks another program. Tests let you change code without fear.

| Kind | Checks | Speed | Where |
|---|---|---|---|
| **Unit** | One piece on its own | Very fast | [`FamilyRulesTests.java`](../backend/src/test/java/in/bihartree/person/FamilyRulesTests.java), files ending `.spec.ts` in `frontend` |
| **API** | The backend with a real database | A minute or so | [`FamilyApiTests.java`](../backend/src/test/java/in/bihartree/person/FamilyApiTests.java) |
| **End to end** | The whole site, clicked by a robot browser | A few minutes | [`e2e/tests/`](../e2e/tests) |

Read this one, from `FamilyRulesTests.java`:

```java
@Test
void deathBeforeBirthIsImpossibleOnlyWhenCertain() {
	person(1, "A", Gender.MALE, year(1950), year(1949));
	assertThat(kinds()).containsExactly(Kind.DEATH_BEFORE_BIRTH);
```

Every test has the same three steps: **set up** a situation, **do** something, **check** the result. The name is a full sentence, so when it fails you know what broke before you read any code.

### Running them

Inside WSL, from the project folder:

```bash
cd backend && ./mvnw test
```

```bash
cd frontend && npx ng test --watch=false
```

```bash
cd e2e && npx playwright test
```

To run only one while you work:

```bash
cd backend && ./mvnw test -Dtest=FamilyRulesTests
```

```bash
cd e2e && npx playwright test family
```

The end-to-end tests need the site running, and they read codes from the test inbox. Set `GMAIL=off` in `.env` and restart the site first, or they will refuse to run.

### Break one on purpose

In `FamilyRules.java`, change `YOUNGEST = 13` to `YOUNGEST = 3`. Run the rules tests. Read the red message slowly: it says what it expected and what it got. Change it back and watch the tests pass. You have just seen why tests exist.

**What deserves a test?** Rules, money, privacy, and every bug you fix: write a test that fails because of the bug, then fix it. We do not test that Java can add numbers.

## 11. Git: saving your work

**Git** remembers every version of every file. A **commit** is one saved step with a message. A **branch** is a separate line of work, so half-finished things do not disturb the main one, called `main`.

The daily routine:

```bash
git switch -c add-nickname        # start a new branch
git status                        # what have I changed?
git diff                          # show me the changes
git add backend frontend          # choose what goes in the commit
git commit -m "Record a nickname for each person"
```

When it is finished, tested and reviewed, it goes into `main`:

```bash
git switch main
git merge add-nickname
```

Good habits:

- **Read your own `git diff` before every commit.** You will find something silly about half the time. Everyone does.
- **One idea per commit.** "Fix login and add footer and change colours" should be three.
- **Say what it achieves, not which files you touched.** "Stop pages jumping while they load" is good. "Update app.ts" says nothing.

`git log --oneline` tells the story of this project from the first day. When a line of code puzzles you, `git log -p -- path/to/file` shows when and why it changed.

## 12. When something breaks

Things break all day long. Being good at this job is mostly being calm and systematic when they do.

### The method

1. **Read the whole error message.** Really read it. The answer is often in it. In a long Java error, look for the last `Caused by`, and for lines that mention `in.bihartree`: those are ours.
2. **Make it happen again.** Find the exact steps. If you cannot repeat it, you cannot know you fixed it.
3. **Find which layer it is in.** Open the Network tab.
   - No request was sent: the frontend.
   - The request looks wrong: the frontend.
   - The request is right but the answer is wrong, or 500: the backend. Look at the window running `start.sh`.
   - The answer is right but the page is wrong: the frontend again.
4. **Guess one cause, and test that guess.** Change **one** thing at a time. If you change three and it works, you have learned nothing.
5. **Fix the cause, not the sign of it.** Then add a test, so it stays fixed.

Stuck for 30 minutes? Explain the problem out loud, step by step, to anyone or anything. You will often hear the mistake yourself. Then ask for help, and show what you tried.

### Common problems here

| You see | Usually means |
|---|---|
| `Copy .env.example to .env` | The settings file is missing |
| `Port 8080 was already in use` | The backend is already running in another window |
| The page does not load straight after a restart | Windows is holding the old connection. Stop the site, wait two minutes, start again |
| A key such as `person.nickname` is shown instead of words | That text is missing from `en.json` or `hi.json` |
| `Validate failed: Migrations have failed validation` | Someone edited a migration that had already run |
| `Schema validation: missing column` | The Java class has a field that the table does not. Write a migration |
| 401 on everything | You are not logged in, or your session ended |
| "Real emails are on" | Set `GMAIL=off` in `.env` and restart before running browser tests |

### Four true stories from this project

**The PDF that never finished.** Saving a 500-person tree as a PDF worked in development and hung in the real build. Instead of guessing, we timed each step. The browser was waiting a full second per page in one function. With many pages, that looked like a freeze. *Lesson: measure, do not guess. And test what you will really ship.*

**The test that failed one time in many.** A browser test clicked a button in the split second before the page updated. The site was fine. *Lesson: "it passed when I ran it again" is not an answer. Find out why. Then you know whether the page or the test is wrong.*

**The label that was too long.** A test could not find the "District" filter, because its label had swallowed the whole list of options. We could have changed the test. But blind visitors using a screen reader might have met the same muddle, so we fixed the page. *Lesson: a failing test is information. Ask what it is telling you before you silence it.*

**The clean-up that crashed.** When one part of the site stopped, `start.sh` told everything to stop, including itself, which told everything to stop, and so on for ever. The fix was a few characters. *Lesson: small scripts have bugs too, and "what happens when it stops?" is as important as "does it start?".*

## 13. How a developer thinks

Typing code is a small part of the job. This is the larger part.

**Understand first.** What does the person really need? The owner of this site once asked for a "sub-district" filter. In Bihar the official sub-district is the block, which trees already recorded. So the answer was to use what we had and name it clearly, not to add another question to the form.

**Cut the work into slices you can finish.** Not "build all the database, then all the backend, then all the pages". Take one thin slice through every layer, get it working, and add the next. You always have something that runs.

**Copy the pattern that is already there.** Before writing something new, find the most similar thing in the project and see how it is done. A project where everything is done the same way is easy to learn. Yours is not the place for a second style.

**Choose the simple thing.** The best code is short, plain and a little boring. Do not build for a future nobody has asked for.

**Name things carefully.** If you cannot find a good name, you may not understand the thing yet. `certainlyBefore` is better than `check2`.

**Ask what happens when it goes wrong.** For every step: what if it is empty? What if there are 500? What if the internet drops? What if they press the button twice? What if two people do it at once? Look at `Submission` in [`submission.ts`](../frontend/src/app/shared/submission.ts): most of its few lines answer exactly these questions.

**Write comments about why, not what.** The code already says what it does. From `TreeAccess.java`:

```java
/** Read every time, so that a moderator who is removed loses access at once. */
```

Without that line, someone would "improve" it by remembering the answer, and create a security hole.

**Think of every visitor.** Old phones, slow connections, Hindi readers, people who use only a keyboard, people who cannot see the screen. They are not special cases. They are the audience.

**Finished means finished.** Before you say "done":

- [ ] It does what was asked, and I tried it myself, by hand
- [ ] It works on a phone (360 pixels wide) and with only the keyboard
- [ ] It is in English and Hindi
- [ ] Empty, loading and error states all look right
- [ ] Other people cannot use it to see what is not theirs
- [ ] There is a test for the important part, and all tests pass
- [ ] I read my own diff, and removed what I do not need
- [ ] The documents still tell the truth

**Be honest.** "I do not know yet", "I broke it" and "I have not tested that part" are professional sentences. Hiding a problem always costs more than the problem.

**About AI helpers.** They are useful, and much of this project was written with one. But you are responsible for every line you commit. If you cannot explain a line, do not commit it. Ask what it does, or write it yourself. That is also how you learn.

## 14. Practice tasks

Make a branch first: `git switch -c practice`. While `start.sh` is running, changes to the frontend appear in the browser as soon as you save. After changing Java, stop and start the site.

| # | Task | Hint |
|---|---|---|
| 1 | Change the sentence in the footer, in both languages | `footer.about` in `en.json` and `hi.json` |
| 2 | Make the corners of every field and list row rounder | `--radius` in `styles.scss`. Notice that one line changes the whole site |
| 3 | Make the name "Bihar Family Tree" in the header a little larger | `.brand` in `app.ts` |
| 4 | Add a link to "Find families" on the "Page not found" page | Compare [`not-found.ts`](../frontend/src/app/features/not-found.ts) with how `app.ts` makes links |
| 5 | On the "Find families" page, show 10 families at a time instead of 30 | The number lives in **two** files. Find both. Why is that a risk? |
| 6 | Write a unit test: a person born in 1950 who died in 1951 has no problems | Copy a test in `FamilyRulesTests.java` |
| 7 | Change the age at which a long life is questioned from 110 to 115. Which tests notice? Which other file has the same number, and should it change too? | `git grep -n "LONGEST_LIFE"` |

When you finish, throw the practice away, or keep it as a souvenir. `git switch main` takes you back once your changes are committed on the practice branch.

## 15. Your first real feature: a nickname

Many people in a village are known by a nickname. Let us add one. This touches every layer, and it is just like real work.

**First, think.** Answer these before you read on:

- Who may see it? *(A living person's nickname is as private as their name.)*
- Is it required? *(No. Nothing about a person is.)*
- Does changing it need a new review by a moderator? *(Your decision. Today reviews cover names, dates and parents. We will leave it out, and say so.)*

**Then find the pattern.** `occupation` is also an optional piece of text about a person. Ask Git where it lives:

```bash
git grep -n "occupation"
```

That list **is** your plan. Go through it one file at a time.

**Step 1. The database.** Create `V8__person_nickname.sql` in `backend/src/main/resources/db/migration/`. First check that 8 is really the next free number.

```sql
-- What people in the family or village called them
ALTER TABLE person ADD COLUMN nickname VARCHAR(120) NULL;
```

**Step 2. The Java shape.** In [`PersonDetails.java`](../backend/src/main/java/in/bihartree/person/PersonDetails.java):

- Add a line to the record, after `gotra`. Take care with the comma and the closing bracket:
  ```java
  @Size(max = 80, message = "That is too long.") String gotra,
  @Size(max = 120, message = "That is too long.") String nickname) {
  ```
- Add `nickname = clean(nickname);` beside the others, so that spaces are trimmed.
- The project no longer compiles, and **that is good**. The compiler now lists every place that builds a `PersonDetails` and must decide about nicknames. There are three: `NOTHING_KNOWN` and `withoutGotra()` in this file, and `ONLY_LIVING` in `PersonView.java`. In two of them the answer is `null`. In `withoutGotra()` it is `nickname`. Think about why `ONLY_LIVING` must be `null`.
- The tests build a `PersonDetails` too. Find them with `git grep -n "new PersonDetails("` and add a `null` at the end of both.

**Step 3. The frontend.** `git grep` already told you where:

- [`family.ts`](../frontend/src/app/features/family/family.ts): add it to the `PersonDetails` type. TypeScript now shows you the other places, just as Java did.
- [`person-fields.ts`](../frontend/src/app/features/family/person-fields.ts): four small changes, the same as for `occupation`.
- [`person-page.ts`](../frontend/src/app/features/family/person-page.ts): show it on the person's page.
- [`delete-person.ts`](../frontend/src/app/features/family/delete-person.ts): when someone's details are removed, the nickname must go too. **This is the one people forget**, and it is a privacy bug if you do.
- `family.spec.ts`: the test's sample person needs one.

**Step 4. The words.** Add `"nickname": "Nickname"` next to `"occupation"` in `en.json`, and `"nickname": "पुकार का नाम"` in `hi.json`. A test fails if you forget one of them.

**Step 5. Prove it is private.** In [`TrustApiTests.java`](../backend/src/test/java/in/bihartree/review/TrustApiTests.java), the living wife has values such as `"SECRET-name"`. Add `"nickname", "SECRET-nickname"` to her details. (That makes ten pairs, the most that Java's `Map.of` can take. For more, look up `Map.ofEntries`.) The existing test already checks that the word `SECRET` never reaches a stranger.

**Step 6. Try it.** Restart the site and add a person with a nickname. Edit them. Open the page on a phone-sized screen. Switch to Hindi. Look at a shared tree while logged out.

**Step 7. Finish.** Run all the tests, read your diff, go through the checklist in part 13, and commit.

If you can do this without help, you have worked as a full-stack developer.

## 16. Every file and what it is for

Paths in each table start from the folder in its heading.

### The project folder

| File | What it is for |
|---|---|
| [`README.md`](../README.md) | The front page on GitHub: what this is and how to start it. Its pictures are in `docs/images/` |
| [`PROMPT.md`](../PROMPT.md) | The original brief: what the site must do |
| [`CLAUDE.md`](../CLAUDE.md) | The project's rules and commands, short. Read it before your first change |
| [`docs/PLAN.md`](PLAN.md) | How it is designed and why |
| [`docs/DEPLOYMENT.md`](DEPLOYMENT.md) | Putting it on a real server, backups, updates |
| [`docs/GMAIL.md`](GMAIL.md) | Sending real emails from your own computer |
| `docs/LEARN.md` | This guide |
| [`.env.example`](../.env.example) | The settings you need, without real values |
| `.env` | Your real settings. Secret, never in Git |
| [`.env.production.example`](../.env.production.example) | The same, for the real server |
| [`compose.yaml`](../compose.yaml) | The database and test inbox for development |
| [`compose.prod.yaml`](../compose.prod.yaml) | Everything the real server runs |
| [`deploy/Caddyfile`](../deploy/Caddyfile) | The web server: HTTPS, security headers, passes `/api` to the backend |
| [`.gitignore`](../.gitignore) | What Git must not save: secrets, photos, built files |
| `.gitattributes`, `.dockerignore`, `.editorconfig`, `.prettierrc` | Small settings for Git, Docker and editors |

### `scripts/`

| File | What it is for |
|---|---|
| [`start.sh`](../scripts/start.sh) | Starts everything for development |
| [`seed.mjs`](../scripts/seed.mjs) | Adds the invented sample families and accounts |
| `dev-client.mjs` | Helps `seed.mjs` and the browser tests talk to the backend |
| `portraits.mjs` | Draws the invented faces |
| `build-district-map.mjs` | Makes the map of Bihar's districts from open data |
| `prod.sh`, `backup.sh`, `restore.sh` | For the real server only |

### `backend/`

| File | What it is for |
|---|---|
| [`pom.xml`](../backend/pom.xml) | The Java libraries we use |
| `mvnw`, `mvnw.cmd`, `.mvn/` | Maven, the build tool, without installing it |
| `Dockerfile` | How to pack the backend for the real server |
| `src/main/resources/application.yaml` | Settings for every situation |
| `application-dev.yaml`, `-gmail.yaml`, `-prod.yaml` | Extra settings: your computer, real emails, real server |
| `src/main/resources/db/migration/` | Every change to the database, in order |

### `backend/src/main/java/in/bihartree/`

One folder per feature. You will see the same endings again and again:

| Ending | Its job |
|---|---|
| `...Controller` | Answers web addresses |
| `...Service` | Does the work and keeps the rules |
| `...Repository` | Reads and writes a table |
| No ending (`Person`, `Photo`) | One row, as a Java object |

| File | What it is for |
|---|---|
| `BackendApplication` | Where the backend starts |
| **`common/`** | **Shared by every feature** |
| `SecurityConfig` | Which addresses need a login |
| `ApiException`, `ApiExceptionHandler`, `Problems` | Turn any failure into a clear answer |
| `RateLimiter` | Stops someone trying thousands of passwords |
| `AppProperties` | Our own settings, checked when the site starts |
| **`auth/`** | **Accounts** |
| `AuthController`, `AuthService` | Register, log in, log out, forgotten password |
| `AppUser`, `AppUserRepository`, `Role`, `Accounts` | Accounts and their roles |
| `CurrentUser` | Who is logged in |
| `VerificationCodes`, `CodePurpose` | The 6-digit codes |
| `CodeSender`, `EmailCodeSender`, `AccountMessages` | Sending the emails |
| **`district/`** | **The 38 districts. The simplest feature: start here** |
| **`tree/`** | **Trees and who may open them** |
| `FamilyTree`, `FamilyTreeRepository`, `TreeController` | One family's tree |
| `TreeAccess` | **Who may see or change a tree. The most important file for safety** |
| `SharedTreeController` | "Find families" |
| `AuditLog`, `ReviewLog` | What happened, when, and by whom |
| `TreeDeletion`, `TreeDeleted` | Removing a tree completely |
| **`person/`** | **People and relationships. The largest feature** |
| `FamilyController`, `FamilyService` | Every change to people |
| `FamilyRules`, `Family`, `Issue` | What is impossible or unlikely |
| `Person`, `PersonDetails`, `PartialDate` | A person, and dates that may be half known |
| `Partnership`, `PartnershipDetails`, `ParentChild` | Marriages, and parent links |
| `PersonView` | **What each visitor is shown. Hides living people** |
| `NameMatch` | Notices that Seeta and Sita may be the same person |
| `ReviewFacts`, `PersonReview` | What a moderator checks |
| `PersonLookup`, `PersonChanged`, `PersonCleared` | How other features ask about people and hear of changes |
| `PersonRepository`, `PartnershipRepository`, `ParentChildRepository` | Their tables |
| **`photo/`** | **Photos** |
| `PhotoController`, `PhotoService`, `Photo`, `PhotoRepository` | Add, change and show photos |
| `PhotoProcessor` | Checks each upload and removes hidden details, such as where it was taken |
| `PhotoStorage`, `DiskPhotoStorage`, `PhotoCleanup`, `PhotoExport` | Where the files live, and how they are removed |
| **`review/`** | `ReviewController`, `ReviewService`: moderators check trees |
| **`privacy/`** | `AccountController`: download or delete everything about yourself |
| **`admin/`** | `UserAdminController`, `RemovalRequestController`, `AdminAccess`: the admin's tools |

### `frontend/`

| File | What it is for |
|---|---|
| [`package.json`](../frontend/package.json) | The JavaScript libraries we use |
| `package-lock.json` | Their exact versions. Never edit it by hand |
| `angular.json`, `tsconfig*.json` | Settings for Angular and TypeScript |
| `proxy.conf.json` | During development, sends `/api` requests to the backend |
| `Dockerfile` | How to pack the frontend for the real server |
| `public/favicon.svg` | The small picture in the browser tab |
| `src/index.html` | The one HTML page. Angular fills it in |
| `src/main.ts` | Where the frontend starts |
| [`src/styles.scss`](../frontend/src/styles.scss) | Colours, spacing and styles for the whole site |

### `frontend/src/app/`

| File | What it is for |
|---|---|
| [`app.ts`](../frontend/src/app/app.ts) | The frame around every page: header and footer |
| [`app.routes.ts`](../frontend/src/app/app.routes.ts) | Which page belongs to which address. **Start here to find a page** |
| `app.config.ts` | What is prepared before the first page shows |
| `i18n/en.json`, `i18n/hi.json` | Every word on the site, in both languages |
| **`core/`** | **Needed everywhere** |
| `auth.ts` | Who is logged in |
| `session-interceptor.ts` | Every request passes through it |
| `language.ts`, `page-title.ts` | English or Hindi, and the browser tab's title |
| `problem.ts` | Turns a failure into a code with a translated message |
| **`shared/`** | **Pieces used by many pages** |
| `field.ts`, `choice.ts`, `picker.ts` | A text box, a few options, a drop-down |
| `notice.ts`, `save-problems.ts` | Messages |
| `submission.ts`, `save-flow.ts` | What happens when you press save |
| `motif.ts`, `save-file.ts` | The lotus, fish and bird drawings; saving a file |
| **`features/`** | **The pages, one folder per feature** |
| `landing/` | The first page, with its example tree |
| `auth/` | Register, confirm email, log in, reset password |
| `trees/` | My trees, start a tree, the district map, find families |
| `family/family-store.ts` | **Holds the open tree and sends every change** |
| `family/family.ts` | The shapes of a person, tree and relationship |
| `family/tree-shell.ts` | Loads a tree for all the pages inside it |
| `family/` (the rest) | Add, edit, connect and delete people; dates; the list |
| `tree/layout/` | Works out where each card goes. Pure maths, no screen |
| `tree/tree-canvas.ts` | Draws the tree, and handles zoom and keys |
| `tree/tree-page.ts` | The page around the drawing |
| `tree/export/` | Saves the tree as a PDF or picture |
| `photos/` | Adding photos, and a life in photos |
| `review/` | Sharing, and the moderator's pages |
| `account/`, `admin/` | Your account, removal requests, the admin's page |
| `not-found.ts` | "Page not found" |

`tree/layout/` is the hardest code in the project. Leave it until you are comfortable with everything else.

### Tests

| File | What it is for |
|---|---|
| `backend/src/test/java/` | Backend tests, in the same folders as the code |
| `Browser`, `Inbox`, `IntegrationTest`, `TestSupport`, `Pictures` | Helpers: a pretend browser, a pretend inbox, a real test database, test pictures |
| `*.spec.ts` in `frontend` | Frontend unit tests, next to the code they test |
| [`e2e/tests/`](../e2e/tests) | The robot browser. `every-page.spec.ts` opens every page in both languages |
| `e2e/playwright.config.ts`, `e2e/setup.ts` | Its settings: a computer and a phone |

## 17. Word list

| Word | Plain meaning |
|---|---|
| **API** | The set of requests a backend answers |
| **Authentication** | Proving who you are |
| **Authorisation** | Deciding what you may do |
| **Backend** | The part that runs on the server |
| **Branch** | A separate line of work in Git |
| **Bug** | When software does something it should not |
| **Build** | Turning source code into something that runs |
| **Commit** | One saved step in Git |
| **Compiler** | Checks and translates code before it runs. Your strictest and most patient friend |
| **Component** | One reusable piece of a page |
| **Container** | A sealed box with a program and everything it needs |
| **Cookie** | A small note the browser keeps and sends back. Ours says which session is yours |
| **CSRF** | An attack where another site sends requests as you. Our security header blocks it |
| **Dependency** | Someone else's code that ours needs |
| **Deploy** | Put a new version on the real server |
| **Endpoint** | One address in an API |
| **Entity** | A Java class that matches a table |
| **Framework** | A ready-made structure you fill in, such as Angular or Spring |
| **Frontend** | The part that runs in the browser |
| **Hash** | A scramble that cannot be turned back |
| **JSON** | A text format for data |
| **Library** | Ready-made code you call when you need it |
| **Log** | A running diary written by a program |
| **Migration** | A numbered change to the database |
| **Null** | "Nothing here". Not zero, and not empty text |
| **Port** | A numbered door on a computer |
| **Refactor** | Improve the code without changing what it does |
| **Repository** | In Git, the whole project with its history. In our Java, a class that reads a table |
| **Session** | The server's memory that you are logged in |
| **Transaction** | Database changes that all happen, or none do |
| **Type** | What kind of thing a value is |

## 18. What to learn next

Take one at a time, and always come back and use it here.

1. **HTML and CSS**: [MDN: Learn web development](https://developer.mozilla.org/en-US/docs/Learn_web_development)
2. **JavaScript**: [javascript.info](https://javascript.info), the first part only
3. **TypeScript**: [the official handbook](https://www.typescriptlang.org/docs/handbook/intro.html)
4. **Git**: [Pro Git](https://git-scm.com/book/en/v2), chapters 1 to 3
5. **Angular**: [the official tutorial](https://angular.dev/tutorials)
6. **SQL**: [SQLBolt](https://sqlbolt.com), short lessons in the browser
7. **Java**: [dev.java](https://dev.java/learn/)
8. **Spring Boot**: [the official guides](https://spring.io/guides)

You will feel lost at times. That feeling does not mean you are bad at this. It is what learning feels like from the inside. Every developer you admire looked up something basic this week.

Open a file. Change one thing. See what happens. Welcome.
