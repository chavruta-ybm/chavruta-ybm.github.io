# Chavruta Tree: handoff for whoever works on this next

Written for any developer or AI model, from any provider. Nothing here depends on a particular
assistant. Start here, then read the file you are about to change.

## What it is

A web app for one yeshiva that records who learned with whom, and in which Hebrew years. You can
walk the tree from person to person, filter it by year, and ask how any two people are connected.
The interface is Hebrew only, right to left. That was the owner's decision; do not add a
language switch. It takes its purpose from
https://github.com/yonischwartz/FamilyTree-code (an Android family tree) but shares no code with it.
What was kept, changed and dropped, and why: [docs/DESIGN.md](docs/DESIGN.md).

## Run it

    npm install
    npm run dev        # http://localhost:5173
    npm test           # domain logic, database rules, shared-mode adapter
    npm run build      # type check + static site in dist/, for the shared site

To show it to someone, `VITE_DEMO=1 npm run build` makes a version that opens on invented people and
saves nothing. A build without the database's address stops with an error, because publishing it would
give every visitor a separate, empty tree. `VITE_DEVICE=1` builds that on purpose.

With no configuration it runs in **device mode**: data stays in the browser. With the two variables
in `.env.example` set, it runs in **shared mode** on Supabase: [docs/SETUP-SHARED.md](docs/SETUP-SHARED.md).

## Map

| Path | What it holds |
|---|---|
| `src/domain/` | Plain TypeScript, no browser or React. `types.ts` data model, `graph.ts` tree, shortest path and validation, `layout.ts` radial layout, `kinship.ts` the family names on the badges (אבא, דוד…), relative to whoever is in the middle, `hebrew.ts` years and gematria, `search.ts` names, also those that are spelled in another way, `statistics.ts` the numbers of the statistics page, `generations.ts` its dynasties and machzorim, `theory.ts` the graph theory of the page about mathematics, `sample.ts` ten people linked just as the small graph of that page, so that its drawings are of real people (owner's decision), `network.ts` its social network analysis, `cliques.ts` the largest groups in which everyone learned with everyone, and which chavruta would make a larger one, `timing.ts` how long each algorithm takes, for the page about mathematics, `suggest.ts` ideas for a chavruta, `game.ts` the questions of the game |
| `src/data/store.ts` | The interface between the app and its storage. `deviceStore.ts` and `supabaseStore.ts` implement it; `index.ts` picks one |
| `src/ui/` | React. `App.tsx` loading and shell, `TreeView.tsx`, `PersonPanel.tsx`, `PeopleView.tsx`, `PathView.tsx`, `StatsView.tsx`, `GameView.tsx` "נחש את החברותא", `MathView.tsx` graph theory by the tree itself, from the menu only, with `drawings.ts` the small graph and the steps of the algorithms, and `formula.tsx` formulas in MathML, `Moved.tsx` where the tree is now: the banner and the page of the way there, `SearchButton.tsx`, `AddedBy.tsx` who added a row, `HistoryView.tsx`, `MembersView.tsx` and `SuggestionsView.tsx` (admins), `forms.tsx`, `preference.ts` what is kept on the device, `Icon.tsx` the symbols on action buttons, `text.ts` every visible string |
| `supabase/migrations/` | The whole backend: tables, constraints, permissions, history |
| `tests/` | `postgres.ts` runs the real migrations in an in-process Postgres, for `database.test.ts`, `admin.test.ts`, `members.test.ts`, `corrections.test.ts` and others |
| `.github/workflows/publish.yml` | Every push to `main`: tests, build, GitHub Pages |
| `old-address/` | What the first address, on Netlify, serves: a redirect that keeps invite links working |

## Rules that are easy to break

1. **A chavruta is one row, stored once**, with `personA < personB`. Use `orderedPair`. Never store
   it on both people. The original did, and needed conflict handling because of it.
2. **It is a web, not a tree.** `treeFrom` places everyone once at their shortest distance and returns
   the other links as `crossLinks`. Do not drop them.
3. **The data is never complete.** Say "no chain yet", not "not connected". Never infer a chavruta.
4. **Years are Hebrew years as numbers** (5784). Either both are set or both are null (unknown).
5. **A machzor is stored as a number** and shown in letters. The form takes either (`parseNumeral`).
   **חברותא בוגרת / צעירה is never stored.** `ageText` works it out: the lower machzor is the older.
   Nothing is shown for the same machzor, a missing one, or a pair marked `sameShiur`, which means
   "equals" whether or not they were in the same shiur. The form keeps that mark equal on all of a pair's rows. Two sedarim in the same years are two rows; the form takes several at once and saves a row for each (`rowsFor`). So it does with years that have a break between them.
6. **Permissions live in the database.** `canDelete` only decides whether to show a button. Change a
   rule in SQL first, with a test in `database.test.ts`.
7. **Validation exists twice**, in `chavrutaProblem` and as SQL constraints. Change both.
8. **Every visible string goes in `text.ts`, in Hebrew.** Code, comments and these docs are in English.
9. In CSS use logical properties (`inset-inline-start`), except inside `.tree-viewport`, which is
   forced left-to-right because pan and zoom work in physical coordinates.
10. **Saving an existing row carries its `version`** (`updated_at` as loaded). The update only lands if
    nobody changed the row since; otherwise `ConflictError`. Rows without one, new or from a backup,
    replace whatever is there.
11. **`unverified` marks a chavruta copied from an old list of planned pairs**, which may never have happened, and since 27 December 2026 also one that somebody adds of two others (owner's decision; also an admin, and whoever did not say who they are). The form sets it, since who you are is kept in the browser. It is
    shown wherever the chavruta is. Either one of the two can confirm it (וי) or deny it, which deletes it (איקס), and one is enough (owner's decision). So may an admin (owner's decision). Nobody else gets the button.
    `0007_deny_unverified.sql` lets any member delete an unverified row, and only an admin mark one as unverified. Loading the old list again would bring back what was denied.
    The database cannot check that, because who you are is kept in the browser. It is an ordinary edit, kept in the history.
12. **A person's name and machzor** are changed at once only by that person or an admin; anyone else's change waits in
    `suggestions` for an admin (owner's decision). A trigger in `0006_corrections.sql` enforces it. Chavrutas are still open to all.
    For this the database knows who an account is (`members.person_id`): set once, on the first save of one's own details, and
    cleared only by an admin, under חברים והרשאות. "זה אני" by itself is still only in the browser.
13. **Family names** (`kinship.ts`, owner's decisions): a brother is an equal, so two sons of one father are brothers only in the same machzor;
    otherwise "בן אחר של אבא". A name is only for a chain that goes up, then along, then down: an uncle learned with the father himself, and a father with him himself, so a brother's father is "אבא אחר של אח" and has no badge. A rabbi is a father to a student unless the machzorim
    or the mark on the pair say otherwise. A badge is by all the years, also when one year is chosen, and by every chain that is as short; of several names, `kinRank` picks one, the same from both sides (when one chain says father and another son, the older is the father). The person's page lists the family by name (`byKin`). A link with a missing machzor is "חברותא". A test runs every chain of up to five and checks that both directions agree.
14. **Every member sees who added a row** (owner's decision), from `created_by`, by the button of `AddedBy.tsx`. `contributors()` in
    `0008_who_added.sql` gives names only, never emails. A list that was loaded is by whoever loaded it.
15. **A new person whose name is like one that is here** is warned about (`similarName` in `search.ts`): in the list, in the form, and by a question before saving.
    It is only a guess, so it never stops anyone, and it does not look at the machzor, which may be the mistake.
16. **How much the site is used** is told to everyone in numbers only (`activity()` in the same file as the viewing-only switch). The history and the list of members stay for admins.
17. **Anyone may report a mistake** to the admins, about a chavruta of others or a person (`0010_reports.sql`, `ReportButton.tsx`). It changes nothing by itself:
    an admin deals with it in the page of the suggestions, where the menu's number counts both.
18. **Ideas for a chavruta** (`suggest.ts`) are only for whoever this device says is "me", and each says why. Only confirmed chavrutas count, only people with one in
    the last years are offered, never a rabbi, and always through a shared chavruta.
19. **The game** (`game.ts`) asks only about confirmed chavrutas, and a wrong option is never someone he may have learned with, also not an unverified one.
    Rabbis and "me" are left out. It gets harder: the more machzorim between the two, the higher the level (owner's decision), and the wrong options hint less.
    It never shows a machzor (owner's decision), so whoever shares his full name with another is left out too. Leaving the page starts it over, or one could look up the answer (owner's decision).
    The longest streak of each day is kept in `game_streaks` (`0011_game.sql`), for a ranking by day, week from Sunday, month and ever, with names, for every member. The app counts the streak, so it can be cheated.
    The names are by "זה אני" (`members.plays_as`, `0012_ranking_names.sql`), which is unchecked and gives no rights; the Google name is only for whoever did not say.
20. **Migrations are never edited once run.** Add a new numbered file. Tests run all of them in order.

## Admin tools

`Store.admin` exists only in shared mode, and `App` hands it out only to admins. The SQL functions in
`0002_admin_tools.sql` check again. Undo refuses to touch a row that was changed later, so it never
wipes out someone else's correction. The menu tells an admin how many changes others made since that page was last opened on this device. Merging is for one person entered twice, and can itself be undone
from the history. Loading a backup is limited to admins in the menu only: any member could already
make the same edits by hand.

**Viewing only** (menu, admins): `set_read_only` in `0009_read_only_and_activity.sql` stops every change to the tree in the database, admins' too, and the app then says
that the tree moved to the portal and hides what changes it. Made for moving the data to the portal: turn it on first, and only then save the backup file, so that it has
every change. Deal with the waiting suggestions and reports before, since they are not in the file.

Roles are `member`, `admin` and `blocked`, changed in the app under חברים והרשאות. Blocking keeps the
row in `members`, so the invite link does not let that account back in. Deleting the row would. Nobody
can change their own role, so there is always an admin.

## Publishing

The repository belongs to the GitHub organization `chavruta-ybm` and is named `chavruta-ybm.github.io`,
which is what gives the site its address. Renaming either one changes the address.

Pushing to `main` publishes. If a test fails, the live site stays as it was. The database is separate:
when a change comes with a new migration, run it in Supabase's SQL Editor **before** pushing.

## Adding a list from elsewhere

The menu's file loading takes two formats with the same rows. `chavruta-tree` is a backup and replaces.
`chavruta-list` only adds what is missing (`src/domain/additions.ts`), and is how chavrutas from the
yeshiva's student portal come in, with its developer's permission. So did the names and machzorim of its
students and alumni, and its rabbis' names, so that they can be picked. Someone without a chavruta is an ordinary row in
`people`: not in the tree, and in the people page only when searched for. `private/planned-pairs.txt` is a copy of the yeshiva's planned pairs for 5781 to 5785, and `planned-pairs.json` is the
same as a `chavruta-list`, all `unverified`. For 5782 there were two versions, and the photographed one won.
Such files hold real names: keep
them in `private/`, which git ignores.

## Moving the data to the yeshiva's student portal

`scripts/to-portal.mjs` turns a backup file into the list that the portal takes in once. The backup must be saved by an admin: only then it also says who the accounts in `createdBy` are (no emails or Google names) and how much the site was used. Its output holds real names: only for a pull request in the
portal's private repository. A person is recognised there by name and machzor, so before the last backup look for people entered twice and for missing machzorim.

## Joining

`src/data/invite.ts`: an invite link is `<site>/#/join/<code>`. The code is kept in the browser through
Google sign-in and used once. The owner did not want students typing a code. The database still checks
the code, so the protection is the link itself: whoever has it can join.

## Who is using it

On the first visit in shared mode, `WhoAmI.tsx` asks who you are, and the tree then opens on you. The
answer is kept in the browser, not in the database (until they save their own details, see rule 12), so it is asked once per device and forgotten on
signing out or choosing "אני לא …" in the menu. If the Google name matches exactly one person, that person is already filled in.
`mostConnected` is only for whoever skipped the question.

## Privacy page

`public/privacy.html` is linked from the sign-in screen and given to Google. Keep it true: change it when
the app stores something new, shows it to others, or moves to another provider.

## Branding

The app carries the identity of Yeshivat Birkat Moshe, Ma'ale Adumim. The symbol
(`src/assets/ybm-symbol.png`, also in `public/icon.svg` and `public/apple-touch-icon.png`) was
downloaded from https://ybm.org.il in December 2026. It belongs to the yeshiva and is used with
permission. To rebrand, replace those three files, the colours at the top of `src/ui/styles.css`, the theme colours in `index.html` and `public/manifest.webmanifest`, and
`yeshiva` and `town` in `text.ts`. `src/ui/Brand.tsx` draws the logo.

## Moving to another provider

- **Backend:** write one class implementing `Store`, choose it in `src/data/index.ts`. The SQL is
  Postgres; only `auth.uid()`, `auth.users` and the `anon`/`authenticated` roles are Supabase's.
- **Hosting:** `dist/` is static files and works on any host, in any folder.
- **Data:** menu → "Save a backup file" gives plain JSON that either mode can load.

## Status

Working and tested: everything in device mode, the database rules, and the shared-mode adapter
against a stand-in API.

**Live site:** https://chavruta-ybm.github.io/, published by GitHub Actions. The first
address was https://chavruta-ybm.netlify.app. The Supabase project was created in December 2026.
Migrations `0001` to `0012` have been run on it. Checked on the live project: without signing in, every
table and the admin functions refuse access.

**In use** since 25 December 2026: members add chavrutas themselves, and the portal's list of names has been loaded. On 26 December the planned pairs of 5781 to 5785 were added: 656 chavrutas, all `unverified`, and 15 people.

**Not yet tested:** the admin tools on the live site, and real phones.

**Moved to the yeshiva's student portal on 27 December 2026.** The data was handed over that day, and this site is viewing only.
In shared mode a banner (`MovedBanner` in `Moved.tsx`) is above the site, also before signing in, with a link to the tree in the portal; the site itself opens as always
(owner's decision: not a page in its place). An × hides the banner until the site is opened again. From it opens a page with three drawings of how to get there, since the portal's sign-in does not lead back to the page that
was asked for. When viewing only is turned off, the banner is only before signing in: if the data is ever to be edited here again, take it out there too.

Known limits:
- A group of three is recorded as three pairs.
- Opening is as many waits as there are requests one after the other. So `SupabaseStore.session()` asks at once for all that opening needs (`opening`), the two long tables two pages at a time, and the tree is shown before suggestions, reports and names of who added arrive. Do not put them back in a row.
- Changes by others appear within a minute, or on returning to the app (`changedSince`, asked every minute; `keepSame` keeps what did not change, so the screen does not jump). The map stays where it was moved to.
- Role changes are not recorded in the history.
- The first admin is made in the SQL Editor. Deleting someone's sign-in account is done in the Supabase dashboard.
- No offline support in shared mode.
