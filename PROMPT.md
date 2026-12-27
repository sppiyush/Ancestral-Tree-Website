# Build: Bihar Family Tree website

Act as the senior full-stack developer on this project. I own the product and will review your work at the end of each phase. This folder is empty, so you are starting from scratch. I am on Windows.

## What we are building

A website where families from any district of Bihar can record their ancestral tree and see it drawn as a beautiful, interactive family tree.

The main journey:

1. A visitor registers, verifies their email, and logs in.
2. They choose one of Bihar's 38 districts, then enter their block, village and family name.
3. They add family members one at a time: details, relationships and photos.
4. The site draws the tree and updates it as they add people.
5. They open any member to see that person's life from birth to death, told through dated photos.
6. They submit the tree for review, and a moderator marks it verified or asks for changes.

Many users will be on phones, and many will be entering details for elderly relatives. Adding a person must be quick, and unknown information must never block them.

## Tech stack

- **Frontend:** Angular 22, standalone components, signals, strict TypeScript, reactive forms
- **Backend:** Java 25, Spring Boot 4.x (latest stable), Spring Security, Spring Data JPA, Maven
- **Database:** MySQL, current LTS release (8.4 or newer), `utf8mb4` throughout so Hindi names work
- **Migrations:** Flyway. Hibernate only validates the schema; it never creates or alters it.
- **Tests:** JUnit 5 and Testcontainers (backend), Angular's default test runner (frontend), Playwright (end to end)
- **Local setup:** Docker Compose for MySQL and a local mail catcher such as Mailpit

Before you scaffold, check the official docs for the latest stable versions and confirm they work together. Check which tools are installed on my machine, and tell me what I need to install.

Use two folders, `frontend/` and `backend/`. Organise the backend by feature (auth, tree, person, photo, review), not by technical layer. It is one application, not microservices.

## Data model

Get this right first, because everything depends on it. A single `parent_id` column is not enough: people have two parents, some remarry, and some children are adopted.

- **User:** name, email, password hash, role (`USER`, `MODERATOR`, `ADMIN`), email verified, relationship to the family
- **District:** the 38 districts, seeded by migration, with English and Hindi names
- **FamilyTree:** owner, district, block, village, family name, visibility, review status
- **Person:** tree, name in English and optionally Hindi, gender, birth date and place, death date and place, living or deceased, occupation, short biography, optional gotra
- **Union:** two partners, marriage date, end date and reason. A person can have several, and one partner can be unknown.
- **ParentChild:** parent, child, type (biological, adopted, step), and the union it belongs to if known
- **Photo:** person, file reference, caption, year or date taken, life stage, and whether it is the profile photo
- **ReviewEvent:** who changed a review status, when, and why
- **AuditLog:** who changed what, and when

Rules the backend must enforce:

- Dates can be exact, year only, approximate ("about 1920") or unknown. Store the precision with the date, and never invent a day or month.
- Nobody can be their own ancestor.
- Block impossible facts, such as death before birth or a third biological parent. Only warn about unlikely ones, such as a parent under 13 at a child's birth, because old records are often imprecise.
- Deleting a person must not silently delete or disconnect relatives. Show what will be affected first.
- Warn about a likely duplicate when a name and birth year closely match someone already in the tree.

Districts to seed: Araria, Arwal, Aurangabad, Banka, Begusarai, Bhagalpur, Bhojpur, Buxar, Darbhanga, East Champaran, Gaya, Gopalganj, Jamui, Jehanabad, Kaimur, Katihar, Khagaria, Kishanganj, Lakhisarai, Madhepura, Madhubani, Munger, Muzaffarpur, Nalanda, Nawada, Patna, Purnia, Rohtas, Saharsa, Samastipur, Saran, Sheikhpura, Sheohar, Sitamarhi, Siwan, Supaul, Vaishali, West Champaran.

## Login, identity and trust

Logging in shows who submitted the details. It does not show that the details are true. Handle these separately.

**Who the person is**

- Register with name, email and password, and verify the email with a one-time code. Include password reset.
- Use a server-side session in an `HttpOnly`, `Secure`, `SameSite` cookie, with CSRF protection. Do not store tokens in `localStorage`.
- Hash passwords with Argon2id or BCrypt. Rate-limit login, registration and code requests.
- Put code delivery behind an interface so SMS can be added later.
- Do not collect Aadhaar numbers or copies of ID documents. Storing them creates serious legal and security risk that this site does not need.

**Whether the details are right**

- Tree status moves through `DRAFT`, `SUBMITTED`, then `VERIFIED` or `CHANGES_REQUESTED`.
- Moderators are assigned to districts and review only the trees in those districts. They must give a reason when they request changes.
- The submitter ticks a declaration that the details are true to the best of their knowledge.
- Editing a key fact in a verified tree (name, dates, parents) sends that person back for review, and the tree shows it.
- Show verification as a clear badge that says what was checked and when.

## Privacy

The trees contain personal details of living people who never signed up.

- New trees are private. The owner can choose to make a tree visible to logged-in users or public.
- Outside the owner and assigned moderators, a living person appears only as "Living" with their place in the tree. Hide their name, dates, photos and biography. Apply this in the API, not just the UI.
- Never show photos of living children under 18 to anyone but the owner and assigned moderators.
- Let owners export and permanently delete their data. Let anyone ask for their own details to be removed.
- Check ownership on every request that reads or changes a tree, person or photo. Changing an ID in a URL must never reveal another family's data.

## Family tree view

This is the heart of the product, so give it the most care.

- Show each person as a card with photo, name and life span ("1921 – 1994", "b. about 1950"), with partners side by side and generations in clear rows.
- Handle several marriages, adopted children, unknown parents and cousins who marry without overlapping cards or misleading lines.
- Support pan, zoom, pinch, fit to screen, search and jump to person, and collapsing or expanding branches.
- Add relatives from the tree itself: select a person, then add a parent, partner, child or sibling.
- Open a side panel (a bottom sheet on phones) with the person's full details and their life in photos, in date order from birth to death. Undated photos go in their own group.
- Keep the layout calculation in pure, tested TypeScript, separate from rendering. In your plan, compare writing it on top of D3 with using an existing layout library, and recommend one.
- It must stay smooth with 500 people.
- Offer an accessible list view of the same family, and export the tree as a PNG and PDF for printing.

## Photos

- Accept JPEG and PNG up to 5 MB. Check the actual file content, not just the extension.
- Re-encode every upload, strip its metadata (phone photos contain GPS location), and create a thumbnail.
- Store files on disk behind a storage interface, so we can move to S3 later. Keep only references in MySQL.
- Serve photos through an endpoint that applies the privacy rules above.

## Visual design

It should feel like a treasured family record from Bihar, not a generic dashboard. Take inspiration from Mithila (Madhubani) painting: its double outlines, fine hatching, and fish, bird, lotus and bamboo motifs. Draw original motifs as SVG and do not copy existing artworks.

- **Signature idea:** the lines joining family members are drawn as the double outlines of Mithila painting, so the family tree looks like a hand-drawn living branch. Keep the rest of the interface quiet so this stands out.
- **Colour:** kajal black `#1B1A1F` for text and lines, rice white `#F7F8F4` for the background, sindoor red `#B3202C` for main actions, leaf green `#2F6B45` for living branches and verified status, haldi yellow `#E3A81B` for small highlights only. Adjust shades where contrast needs it.
- **Type:** Tiro Devanagari Hindi for headings and Mukta for everything else. Both cover English and Hindi. Host the fonts ourselves.
- **District picker:** a clickable map of Bihar with a searchable list beside it. On phones, show the list first. Use openly licensed boundary data and credit it. If you cannot find a reliable source, ship the list and tell me; do not draw approximate boundaries.
- **Motion:** new family members grow in from their branch. Respect the reduced-motion setting.
- **States:** design the empty, loading, error and first-time screens properly. An empty tree should invite the user to start with themselves.
- **Languages:** English and Hindi with a switch in the header. Mark the Hindi text for a native speaker to review.
- **Quality:** works from 360 px wide, fully usable by keyboard, meets WCAG 2.2 AA.

Pages: landing, register, verify email, log in, reset password, my trees, district picker, tree view, add or edit person, person profile, submit for review, moderator queue, admin (users and moderator districts), account and privacy.

## How to work

Work in phases. At the end of each one, run the tests, start the app and check the result in a browser at phone and desktop sizes. Then tell me what works, what does not, and how to try it myself. **Stop and wait for my approval before the next phase.**

- **Phase 0, plan only:** write `CLAUDE.md` (commands, structure, conventions) and `docs/PLAN.md` (schema diagram, API endpoints, page map, tree layout recommendation, risks). Ask me any questions that would change the design. Write no application code yet.
- **Phase 1, foundation:** both projects running, Docker Compose, migrations, district data, design tokens and base components, and the complete registration and login flow.
- **Phase 2, family data:** trees, people, relationships and all validation rules, with working forms.
- **Phase 3, tree view:** layout, interaction, and adding relatives from the tree.
- **Phase 4, photos:** upload, processing, and the birth-to-death life view.
- **Phase 5, trust and privacy:** review workflow, moderator and admin pages, visibility rules, export and deletion.
- **Phase 6, finish:** Hindi, accessibility, performance, PNG and PDF export, deployment guide.

Working rules:

- Build each feature end to end (database, API, UI) before starting the next.
- Write tests for behaviour that matters: relationship rules, access control, privacy filtering and tree layout. For access control, test that user A cannot reach user B's data.
- Provide seed data: one fictional family across five generations, with a remarriage, an adoption, unknown dates and a childless couple. Use invented names and generated placeholder portraits, not photos of real people.
- Keep secrets in environment variables, with a `.env.example`. Never commit real ones.
- Return errors in one consistent format, with messages an ordinary person can understand.
- Commit in small steps with clear messages.
- If something fails or you skip it, say so plainly. Do not leave stubs or fake data that look finished.
- Do not add features beyond this brief. Suggest them at the end of a phase.

## Assumptions to confirm in Phase 0

1. Each tree has one owner who can edit it. Inviting relatives to edit comes later.
2. Verification is done by moderators we appoint, not automatically.
3. Gotra is optional and visible only to the owner and assigned moderators. We do not ask for caste.
4. Email codes come first. SMS comes later.

Start with Phase 0.
