/**
 * The backup file of this app as the list that the yeshiva's student portal takes in once
 * (src/db/chavrutaTreeCopyData.php in its repository): the chavrutot with everything that is written of them, who
 * added each, and how much the site was used. No emails, and no names of Google accounts.
 *
 *     node scripts/to-portal.mjs private/chavruta-tree.json > private/chavrutaTreeCopyData.php
 *
 * The file has to be saved by an admin: only then it says who the accounts are, and has the numbers.
 * The output holds real names: it goes nowhere but to a pull request in the portal's private repository.
 */
import { readFileSync } from 'node:fs'

const SEDARIM = { morning: 'iyun', evening: 'bekiut', noon: 'afternoon', emuna: 'emuna', lunch: 'lunch' }

const { people, chavrutot, contributors, activity } = JSON.parse(readFileSync(process.argv[2], 'utf8'))
if (!contributors || !activity) {
  console.error('This backup has no contributors and no numbers. Save it again as an admin, from the published site.')
  process.exit(1)
}
const account = new Map(contributors.filter((c) => c.personId).map((c) => [c.id, c.personId]))
const used = people.filter((p) => chavrutot.some((c) => c.personA === p.id || c.personB === p.id) || [...account.values()].includes(p.id))
const place = new Map(used.map((p, i) => [p.id, i]))
const text = (s) => `'${s.replace(/\s+/g, ' ').trim().replace(/[\\']/g, '\\$&')}'`
const by = (c) => place.get(account.get(c.createdBy)) ?? 'null'
const users = [...new Set([...account.values()].map((id) => place.get(id)).filter((i) => i !== undefined))]
const days = activity.days.filter((d) => d.added || d.changed || d.deleted)

console.log(`<?php

/** The list that treeCopyOnce() (chavrutaTreeCopy.php) puts in, once. ${used.length} people, ${chavrutot.length} fellowships. */
return [
    'yeshiva' => 'ברכת משה',
    'people'  => [
${used.map((p) => `        [${text(p.firstName)}, ${text(p.lastName)}, ${p.machzor ?? 'null'}, ${p.isRabbi}],`).join('\n')}
    ],
    'rows'    => [
${chavrutot.map((c) => `        [${place.get(c.personA)}, ${place.get(c.personB)}, '${SEDARIM[c.seder] ?? ''}', ${c.fromYear}, ${c.toYear}, ${c.sameShiur}, ${text(c.topic)}, ${c.unverified === true}, ${by(c)}],`).join('\n')}
    ],
    'use'     => [
        'members' => ${activity.members}, 'contributors' => ${activity.contributors}, 'loaded' => ${activity.loaded}, 'confirmed' => ${activity.confirmed},
        'users'   => [${users.join(', ')}],
        'days'    => [${days.map((d) => `['${d.day}', ${d.added}, ${d.changed}, ${d.deleted}]`).join(', ')}],
    ],
];`)
