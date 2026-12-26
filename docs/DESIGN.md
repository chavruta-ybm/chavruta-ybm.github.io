# Design decisions

The idea comes from [FamilyTree](https://github.com/yonischwartz/FamilyTree-code), an Android family
tree. Family relations are typed, directional and imply each other: a parent's brother is an uncle. A
chavruta is one symmetric link with years. So the ideas were kept and all the code was written anew.

## Kept, changed, dropped

| Idea from FamilyTree | Decision |
|---|---|
| Never assume the data is complete | **Kept** as a rule |
| Core logic apart from screens and storage, so it can be tested alone | **Kept** |
| "How are these two connected?" | **Kept.** Shortest chain, showing the years on each link |
| Browse by machzor, forgiving name search | **Kept** |
| Hebrew, right to left | **Kept.** Hebrew only |
| Tree around one person | **Changed** into the main screen. Tap anyone to move to the middle |
| Android app | **Changed** to a website, for any phone or computer, shared by link |
| "I am this person" | **Changed** to a setting on your own device, since it grants nothing |
| Additions reviewed by an admin | **Changed.** Members add directly; admins can see and undo every change |
| Relationship inference, marriage order, gender forms | **Dropped.** Chavrutas imply nothing |
| In-app messages, notifications, AI portraits | **Dropped.** Not needed to show who learned with whom |

## This app

**Data.** `people` and `chavrutot` (two people, first year, last year, and optionally the seder and the
topic). A pair that stopped and started again has two rows. Unknown years are allowed.

**Technology.** TypeScript, React and Vite, built to static files. Postgres on Supabase, because this
data is two related tables and the database can enforce the rules itself: no overlapping years, no
deleting someone who still has chavrutas. Drawing the tree reads all of the data, which also rules out
databases that bill per document. Storage sits behind one small interface, so it can be replaced.

**Interface.** The person in the middle, their chavrutas around them, and theirs around those. Solid
lines are the shortest way to each person, dashed lines are other chavrutas between people on screen.
The year filter shows who learned with whom in one year. On phones the tree is on top, details below,
navigation at the thumb.
When a tree would spread too far to look at, people are packed into full circles instead of branches.

**Look.** The identity of Yeshivat Birkat Moshe, taken from its site, ybm.org.il: its symbol, navy
`#062A59` for text and actions, teal `#088C74` for branches, gold `#F2CA50` for the add button and for
where you are (the person in the middle, the open tab). The site's own fonts, Kedem and Almoni, look
commercial and were not copied; everything is set in Assistant.

**Open editing.** Everyone who joined can add people, and add and correct chavrutas, so the tree fills up without
anyone having to approve entries. The details of a person are theirs: others suggest, and an admin approves. Admins have the history, undo, and merging of double entries. To require approval
instead, tighten the `add` and `edit` policies in a new migration.
