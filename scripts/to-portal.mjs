/**
 * The backup file of this app as the list that the yeshiva's student portal takes in once
 * (src/db/chavrutaTreeCopyData.php in its repository). Names, machzorim, sedarim and years only.
 *
 *     node scripts/to-portal.mjs private/chavruta-tree.json > private/chavrutaTreeCopyData.php
 *
 * The output holds real names: it goes nowhere but to a pull request in the portal's private repository.
 */
import { readFileSync } from 'node:fs'

const SEDARIM = { morning: 'iyun', evening: 'bekiut', noon: 'afternoon', emuna: 'emuna' } // lunch has no such seder there

const { people, chavrutot } = JSON.parse(readFileSync(process.argv[2], 'utf8'))
const used = people.filter((p) => chavrutot.some((c) => c.personA === p.id || c.personB === p.id))
const place = new Map(used.map((p, i) => [p.id, i]))
const text = (s) => `'${s.replace(/\s+/g, ' ').trim().replace(/[\\']/g, '\\$&')}'`

console.log(`<?php

/** The list that treeCopyOnce() (chavrutaTreeCopy.php) puts in, once. ${used.length} people, ${chavrutot.length} fellowships. */
return [
    'yeshiva' => 'ברכת משה',
    'people'  => [
${used.map((p) => `        [${text(`${p.firstName} ${p.lastName}`)}, ${p.machzor ?? 'null'}, ${p.isRabbi}],`).join('\n')}
    ],
    'rows'    => [
${chavrutot.map((c) => `        [${place.get(c.personA)}, ${place.get(c.personB)}, '${SEDARIM[c.seder] ?? ''}', ${c.fromYear}, ${c.toYear}, ${c.sameShiur}],`).join('\n')}
    ],
];`)
