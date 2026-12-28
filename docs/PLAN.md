# Plan: Bihar Family Tree

Written in Phase 0 on 27 December 2026 and approved by the owner, including the recommendations in section 9. Updated in Phase 1. The product brief is [PROMPT.md](../PROMPT.md); this file records how we will build it. Questions for the owner are in [section 9](#9-questions-for-the-owner-answered-recommendations-accepted).

## 1. Stack

Versions were read from npm, Maven Central and Docker Hub on the date above.

| Part | Version | Notes |
|---|---|---|
| Angular | 22.3 | Needs Node 22.22.3+, 24.15+ or 26+, and TypeScript 6.0 |
| Vitest | 5.1 | Within the range Angular's build package accepts |
| Playwright | 1.66 | End-to-end tests |
| Java | 25 | Spring Boot 4.2 supports Java 17 to 27 |
| Spring Boot | 4.2.1 | Manages Spring Security 7.2, Hibernate 7.4, Flyway 12.11, Testcontainers 2.0.5, JUnit 6.1 |
| MySQL | 9.7 LTS | See the check below |
| Mailpit | 1.35 | Local mail catcher |
| Transloco | 8.4 | English/Hindi switch without reloading. Angular's built-in i18n makes a separate build per language. |

Two points to know:

- **JUnit:** the brief says JUnit 5. Spring Boot 4.2 manages JUnit 6, which uses the same Jupiter API. We follow Spring Boot.
- **Flyway and MySQL 9.7:** tested in Phase 1. Migrations run correctly. Flyway logs a warning because it has only been verified up to MySQL 9.4.

### This computer

Development runs inside WSL (Ubuntu 22.04) with Docker Engine, Node 24 and Temurin JDK 25. Docker Desktop cannot start because a damaged Windows component record makes its feature check fail. The Windows versions of Node, Java and MySQL are untouched. Project MySQL uses port **3307**.

## 2. Architecture

```mermaid
flowchart LR
  B[Browser: Angular] -->|same origin, session cookie| A[Spring Boot]
  A --> D[(MySQL)]
  A --> F[PhotoStorage: disk now, S3 later]
  A --> M[CodeSender: email now, SMS later]
```

- **Same origin.** In development the Angular server proxies `/api` to Spring Boot. In production one reverse proxy serves both. This keeps cookies and CSRF simple and avoids CORS.
- **Sessions** are stored in MySQL with Spring Session, so a restart does not log people out. The CSRF token uses Spring Security's cookie pattern, which Angular's HTTP client supports.
- **Passwords** use Argon2id.
- **Codes** are 6 digits, stored hashed, valid for 10 minutes and 5 attempts. Register, login and reset give the same answer whether or not an email exists.
- **Confirming an email needs the password too.** Otherwise a stranger could register someone else's address, let them enter the code, and share the account.
- **Rate limits** are held in memory (Bucket4j), which is enough for one server. A second server would need shared storage.

Backend packages: `auth`, `district`, `tree`, `person`, `photo`, `review`, `privacy`, `admin`, `common`.

### One gate for access and privacy

This is the most important backend rule. Controllers never load a tree, person or photo directly.

1. `TreeAccess` works out the viewer's role for a tree: `OWNER`, `MODERATOR` (assigned to that district, and only once the owner has submitted the tree), `MEMBER`, `VISITOR` or `NONE`. `NONE` returns 404, so a guessed ID does not confirm that a tree exists.
2. `PersonView` builds the response for that role. Entities are never returned as JSON.

Search, duplicate warnings, exports, photos and error messages all go through the same gate.

Decisions made in Phase 5:

- Roles and districts are read from the database on every request, so a removed moderator loses access at once. An admin gets no access to family trees by being an admin.
- Someone whose life status is unknown counts as living, unless they were born more than 110 years ago.
- `family_tree.revision` goes up with every change to the family. A moderator sends the revision they read, so they cannot approve something they have not seen.
- In a verified tree, a person goes back for review when their name, dates or parents differ from `verified_facts`. Changing the district, family name, village or block sends the whole tree back.
- Only a verified tree can be public. If it stops being verified, it is open only to people who are logged in until it is reviewed again.
- Closing a removal request erases its message and email address.
- The first admin is the confirmed account whose address is in `ADMIN_EMAIL`.

### Production

One server runs three containers from `compose.prod.yaml`: Caddy (website files, HTTPS, security headers, passes `/api` on), the backend with the `prod` profile, and MySQL with no public port. Caddy replaces any forwarded address a visitor sends, so limits on attempts cannot be dodged that way. See `docs/DEPLOYMENT.md`.

## 3. Schema

```mermaid
erDiagram
  USER ||--o{ FAMILY_TREE : owns
  USER ||--o{ VERIFICATION_CODE : receives
  USER ||--o{ MODERATOR_DISTRICT : "assigned"
  DISTRICT ||--o{ MODERATOR_DISTRICT : "covered by"
  DISTRICT ||--o{ FAMILY_TREE : contains
  FAMILY_TREE ||--o{ PERSON : has
  FAMILY_TREE ||--o{ PARTNERSHIP : has
  FAMILY_TREE ||--o{ PARENT_CHILD : has
  PERSON ||--o{ PARTNERSHIP : "partner 1"
  PERSON |o--o{ PARTNERSHIP : "partner 2, may be unknown"
  PERSON ||--o{ PARENT_CHILD : "is parent"
  PERSON ||--o{ PARENT_CHILD : "is child"
  PARTNERSHIP |o--o{ PARENT_CHILD : "children of"
  PERSON ||--o{ PHOTO : has
  FAMILY_TREE ||--o{ REVIEW_EVENT : has
  FAMILY_TREE ||--o{ AUDIT_LOG : has
  FAMILY_TREE |o--o{ REMOVAL_REQUEST : about

  USER {
    bigint id PK
    string name
    string email UK
    string password_hash
    enum role "USER, MODERATOR, ADMIN"
    datetime email_verified_at
  }
  VERIFICATION_CODE {
    bigint id PK
    bigint user_id FK
    enum purpose "VERIFY_EMAIL, RESET_PASSWORD"
    string code_hash
    datetime expires_at
    int attempts
  }
  DISTRICT {
    int id PK
    string slug UK
    string name_en
    string name_hi
  }
  MODERATOR_DISTRICT {
    bigint user_id PK
    int district_id PK
  }
  FAMILY_TREE {
    bigint id PK
    bigint owner_id FK
    int district_id FK
    string block
    string village
    string family_name
    string owner_relationship
    enum visibility "PRIVATE, MEMBERS, PUBLIC"
    enum status "DRAFT, SUBMITTED, VERIFIED, CHANGES_REQUESTED"
    datetime declared_at
    int version
  }
  PERSON {
    bigint id PK
    bigint tree_id FK
    string name_en "null means name not known"
    string name_hi
    enum gender "MALE, FEMALE, OTHER, UNKNOWN"
    smallint birth_year
    tinyint birth_month
    tinyint birth_day
    enum birth_precision "EXACT, YEAR, APPROXIMATE, UNKNOWN"
    string birth_place
    string death_fields "same shape as birth"
    enum life_status "LIVING, DECEASED, UNKNOWN"
    string occupation
    text biography
    string gotra
    enum review_state "NOT_REVIEWED, VERIFIED, NEEDS_REVIEW (added in Phase 5)"
    json verified_facts "key facts as last verified (added in Phase 5)"
    int version
  }
  PARTNERSHIP {
    bigint id PK
    bigint tree_id FK
    bigint partner1_id FK
    bigint partner2_id FK "nullable"
    string start_date_fields "same shape as birth"
    string end_date_fields "same shape as birth"
    enum end_reason "DEATH, DIVORCE, SEPARATION, UNKNOWN"
  }
  PARENT_CHILD {
    bigint id PK
    bigint tree_id FK
    bigint parent_id FK
    bigint child_id FK
    enum type "BIOLOGICAL, ADOPTED, STEP"
    bigint partnership_id FK "nullable"
  }
  PHOTO {
    bigint id PK
    bigint tree_id FK
    bigint person_id FK
    varchar storage_key UK
    int width
    int height
    varchar caption
    int taken_year "month, day and precision as for birth"
    varchar life_stage "INFANCY, CHILDHOOD, YOUTH, ADULTHOOD, LATER_LIFE"
    boolean is_profile "at most one per person"
    int version
  }
  REVIEW_EVENT {
    bigint id PK
    bigint tree_id FK
    bigint person_id FK "nullable"
    bigint actor_id FK
    string from_status
    string to_status
    text reason
    datetime created_at
  }
  AUDIT_LOG {
    bigint id PK
    bigint actor_id "null after account deletion"
    bigint tree_id FK
    string entity_type
    bigint entity_id
    string action
    json changed_fields "field names only"
    datetime created_at
  }
  REMOVAL_REQUEST {
    bigint id PK
    bigint tree_id FK "nullable"
    string contact_email
    text details
    enum status "OPEN, DONE, DECLINED"
    bigint handled_by FK
  }
```

Decisions behind it:

- **`UNION` is a reserved SQL word**, so the brief's Union is called `partnership`.
- **Dates are stored as separate year, month and day.** "1921" is stored as a year with no month or day, so nothing is invented.
- **Comparing dates:** each date becomes an earliest-to-latest range. We block only when the ranges cannot fit together. If approximate dates merely look wrong, we warn.
- **Same-tree links:** foreign keys on `(tree_id, id)` stop a relationship from joining people in different trees, even if application code has a bug.
- **Cycle check:** adding a parent locks the tree row, then walks up the ancestors. The lock stops two simultaneous edits from creating a loop.
- **Unknown life status is treated as living** unless the birth year is over 110 years ago. Mistakes then hide too much rather than too little.
- **Unknown parents:** adding a sibling to someone with no recorded parents creates a parent marked "Name not known", which can be filled in later.
- **The audit log keeps field names, not values**, so deleted personal details do not survive in it.

### Validation

| Blocked | Warning only |
|---|---|
| Death certainly before birth | Parent under 13, mother over 55, or father over 80 at the child's birth |
| Being your own ancestor | Child born over 10 months after a father's death |
| Third biological parent | Life span over 110 years |
| Child certainly born before a biological parent | Marriage under age 13 |
| Same relationship entered twice | Name and birth year close to someone already in the tree |
| Month or day given without a year | Partners who are close relatives |
| Child certainly born after the birth mother's death | |
| Marriage before a partner's birth, or ending before it starts | |
| Any date in the future | |

Warnings return with the unsaved change. The user can change the details or confirm they are correct, which resends them with `acceptedWarnings` listing the warnings that were shown. Only problems a change introduces are reported, so an old one never blocks an unrelated edit.

**Photos.** `PhotoProcessor` decides the type from the file's content, turns the picture the right way up, and writes two new JPEGs (2048 px and 480 px) from the pixels alone, so GPS and other hidden details are left behind. Files over 5 MB or 120 million pixels are refused. `PhotoStorage` keeps files under a random key in `PHOTO_DIR`, outside any published folder. `photo_file_cleanup` lists files to delete, so a crash cannot leave a deleted photo on disk. Browsers must ask again before reusing a photo, so losing access takes effect at once. A photo dated before the person's birth is refused, but one from after their death is allowed. Undated photos form their own group.

**Deleting a person** is two steps. The first returns the affected relationships and photos. The second requires confirmation. If the person connects two parts of the family, we recommend changing them to "Name not known" so the branches stay joined.

## 4. API

All paths start with `/api`. Errors use the standard problem format (RFC 9457) with a `code`, a plain-language `detail`, and `fieldErrors` or `issues` where relevant. Edits send the record's `version`; a stale one returns 409 instead of overwriting newer work.

| Area | Endpoints | Phase |
|---|---|---|
| Auth | `POST /auth/register`, `/auth/verify-email`, `/auth/resend-code`, `/auth/login`, `/auth/logout`, `/auth/forgot-password`, `/auth/reset-password`; `GET /auth/me`, `/auth/csrf` | 1 |
| Districts | `GET /districts` | 1 |
| Trees | `GET, POST /trees`; `GET, PUT, DELETE /trees/{id}`; `GET /trees/{id}/graph` | 2 |
| People | `POST /trees/{id}/people` (optionally with a relationship, saved together); `GET, PUT, DELETE /people/{id}`; `GET /people/{id}/deletion-impact` | 2 |
| Relationships | `POST /trees/{id}/partnerships`; `PUT, DELETE /partnerships/{id}`; `POST /trees/{id}/parent-links`; `PUT, DELETE /parent-links/{id}` | 2 |
| Photos | `GET, POST /people/{id}/photos`; `PUT, DELETE /photos/{id}`; `GET /photos/{id}/file?size=thumb\|full` | 4 |
| Review | `POST /trees/{id}/submit`; `PUT /trees/{id}/visibility`; `GET /moderation/queue`; `GET /moderation/trees/{id}`; `POST /moderation/trees/{id}/verify`, `/request-changes`; `POST /moderation/trees/{id}/people/{personId}/verify`; `GET /trees/{id}/review-events` | 5 |
| Admin | `GET /admin/users`; `PUT /admin/users/{id}` (role and districts); `GET /admin/removal-requests`; `PUT /admin/removal-requests/{id}` | 5 |
| Find families | `GET /shared-trees?districtId=&block=&village=&page=` (no login needed; also returns the choices for each filter) | after 6 |
| Privacy | `GET /account/export`; `POST /account/delete` (needs the password); `POST /removal-requests` (no login needed) | 5 |

`/trees/{id}/graph` returns all people and links in one response, already filtered for the viewer. The app searches this response for names, so there is no separate search endpoint.

`/shared-trees` lists only trees that are public and verified. Trees shared with members are left out, because their owners were told that people need the link. The filters offer the block and village names that owners typed, so different spellings appear as separate choices.

## 5. Pages

| Page | Route | Who | Phase |
|---|---|---|---|
| Landing | `/` | Everyone | 1 |
| Register, verify email, log in, reset password | `/register`, `/verify-email`, `/login`, `/reset-password` | Signed out | 1 |
| Find families by district, sub-district (block) and village | `/families` | Everyone | after 6 |
| My trees | `/trees` | Signed in | 2 |
| District picker and new tree | `/trees/new` | Signed in | 2 |
| Tree, with list view | `/trees/:id`, `?view=list`, `?person=` | By visibility | list in 2, drawing in 3 |
| Tree details, and deleting a tree | `/trees/:id/edit` | Owner | 2 |
| Add or edit person | `/trees/:id/people/new`, `/trees/:id/people/:personId/edit` | Owner | 2 |
| Connect two people already in the tree; delete a person | `/trees/:id/people/:personId/connect`, `/delete` | Owner | 2 |
| Person profile | `/trees/:id/people/:personId` | By visibility | page in 2, panel or bottom sheet over the tree in 3, photos in 4 |
| Sharing and review | `/trees/:id/share` | Owner | 5 |
| Moderator queue and review | `/moderation`, `/trees/:id/review` | Moderator | 5 |
| Admin | `/admin` | Admin | 5 |
| Account and privacy | `/account` | Signed in | 5 |
| Ask for my details to be removed | `/removal-request` | Everyone | 5 |

The add-person form asks for name, gender and living or deceased first. Everything else sits under "Add more details" and can be left blank.

## 6. Tree layout

**Recommendation: write our own layout, and use D3 only for pan and zoom (`d3-zoom`).**

| Option | For | Against |
|---|---|---|
| **Our own layout** | Full control of partners, remarriage, cousin marriages and the double-line drawing. Pure functions that are easy to test. | Most work, and the largest technical risk |
| `relatives-tree` (MIT) | Small, built for families, separate from rendering | Last changed March 2025. Little control over difficult cases |
| `family-chart` (ISC) | Interactive features ready-made | Renders its own cards, so our design and accessibility would fight it. Pre-1.0 |
| `d3-hierarchy` | Mature | One parent per node, which does not fit families |
| `elkjs`, `d3-dag` | Strong general graph layout | No idea of a couple. We would add workarounds. ELK is also a large download |

This comparison is from documentation and package details. We have not tested the libraries.

How ours works, each step a pure function:

1. **Families** (`families.ts`). A child hangs from a couple only if both partners are recorded as its parents.
2. **Generations** (`rows.ts`). Partners share a row, and children sit below both parents.
3. **Order and position** (`arrange.ts`). Partners stand side by side, with someone who married twice between both. Rows are sorted to reduce crossings, keeping siblings in birth order where possible, then children are centred under parents.
4. **Lines** (`route.ts`). Each family gets its own horizontal lane, so lines from different families may cross but never merge.
5. **Collapsing** (`collapse.ts`) removes descendants, and relatives connected only through them, before the layout runs.

Difficult cases:

- **Cousins who marry:** both keep their own parents, and their marriage line runs in its own lane if they are not adjacent.
- **Partners from different generations** (such as an uncle and niece): they cannot share a row honestly, so each stays in their own generation and the line passes through a gap left between cards.
- **Adopted and step children:** a dashed line plus a text label, not colour alone.

Tests check that no cards overlap, every relationship has exactly one line, the same input always gives the same picture, and 500 people are laid out in under 100 ms on a development machine (measured: about 25 ms). A browser test also checks that moving a 500-person tree stays smooth.

**Drawing.** Cards and lines are all SVG. Only cards in view are drawn. Names are left out when zoomed too far out to read them. The chosen person is in the address (`?person=`), so the back button closes the panel. 

**Export.** The full tree, without hidden branches, is redrawn on a canvas in `features/tree/export`, so the browser shapes Hindi text. The PNG is one picture, made smaller if needed to stay under 16 million pixels. The PDF is written by our own small code: one JPEG for each A4 page, with cards kept readable and an overlap between pages so that a large tree can be joined.

**Safeguard:** Phase 3 starts with the layout and its tests, using the seed family and a generated 500-person tree, before any visual work.

## 7. Design notes

Measured contrast on rice white `#F7F8F4` (AA needs 4.5 for text, 3 for icons and control borders):

| Colour | Contrast | Use |
|---|---|---|
| Kajal `#1B1A1F` | 16.2 | Text, lines |
| Sindoor `#B3202C` | 6.2 | Main buttons, links |
| Leaf `#2F6B45` | 6.0 | Living branches, verified |
| Haldi `#E3A81B` | 2.0 | **Fails for text and icons.** Decoration only, or as a fill behind kajal text (8.1) |

- **Fonts:** Mukta and Tiro Devanagari Hindi, both under the Open Font License, served from our own site.
- **District map:** geoBoundaries India ADM2, 2021 data, under the Open Database License. We checked the file and all 38 Bihar districts are present. It must be credited, and our cut-down Bihar version must stay under the same licence. The records do not name their state, so we will select the 38 by name, then check the map by eye. Boundaries are for choosing a district, not a legal reference.
- **Hindi:** the switch and translation keys are set up in Phase 1, so no text is hard-coded. Hindi for the Phase 1 pages is already written, because a language switch without Hindi would look broken. Later pages add theirs as they are built, and all of it needs native review. District names in Hindi arrive with the Phase 1 seed and need the same review.

## 8. Risks

| Risk | Response |
|---|---|
| Complex families break the tree layout | Build and test layout first in Phase 3. Fall back to `relatives-tree` if it cannot meet the tests |
| Living people's details leak by a side route | One access gate. Tests check every endpoint as each kind of viewer |
| A deceased person's biography, caption or group photo reveals living relatives | Software cannot detect this reliably. Remind owners when sharing, let moderators check, and offer removal requests |
| "Verified" is read as official proof | The badge says who checked, what and when. It never says "certified" |
| Moderators approve without evidence | See question 3 |
| Indian data protection law (DPDP Act and Rules) | Sources report that most duties start in **mid-May 2027**, including children's consent. Get legal advice before public launch, especially about photos of living children |
| Harmful image uploads | Limit file size and pixel count, check content, re-encode, and store outside the web folder |
| Losing irreplaceable photos | `docs/DEPLOYMENT.md` covers database and photo backups. `scripts/backup.sh` and `scripts/restore.sh` were tested by wiping a test site and restoring it |

## 9. Questions for the owner (answered: recommendations accepted)

Each has a recommendation, so "go with your recommendations" is a complete answer.

1. **Can an unverified tree be made public?** Recommended: no. Unverified trees can be shared with logged-in users, clearly marked, but only verified trees can be public. This limits false claims about real families.
2. **Can people without accounts see a deceased person's full details?** Recommended: yes in public trees, except gotra.
3. **What does a moderator check?** The brief does not say what counts as evidence, and we will not collect ID. Recommended: consistency, plausibility and contact with the submitter, with the badge reading "Reviewed by a district moderator".
4. **After an edit to a verified tree, what happens to the badge?** Recommended: the tree stays verified and shows "2 people awaiting review", rather than losing its status over one correction.
5. **Can one user own several trees?** Recommended: yes, for example for each parent's side. The trees are not linked.

The brief's four assumptions (one owner per tree, appointed moderators, private optional gotra with no caste question, email codes first) are built into this plan. Please confirm them too.

## 10. Phase 1 order

1. `git init`, Docker Compose, and a trial migration on MySQL 9.7
2. Backend skeleton, error format, district migration
3. Frontend skeleton, colours, fonts, base components, translation setup
4. Register, verify email, log in, log out and reset password, each end to end with tests
5. Browser check at 360 px and desktop widths, then stop for approval
