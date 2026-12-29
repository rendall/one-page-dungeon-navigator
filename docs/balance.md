# Bosses and balance

## How bosses are chosen

A boss named in the title always takes precedence. *Monastery of the Immortal Magus* keeps the Immortal Magus, and *Monastery of Karax* keeps Karax. If the title names only the place, the seed chooses a boss suited to that kind of dungeon. A word from the title can supply the adjective when it belongs to Watabou’s boss vocabulary. For example, *Shadowmist Monastery* gets the Shadow Priest.

| Dungeon type | Possible bosses when unnamed |
| --- | --- |
| Abbey, basilica, chapel, monastery | Priest, oracle, messiah |
| Temple, shrine, sanctum | Priest, oracle, god, sphinx, titan |
| Library, archive, observatory, asylum | Savant, magus, witch, beholder |
| Castle, palace | King, queen, prince, emperor, dragon |
| House, manor, mansion, hall, halls, chambers | Lord, lady, baron |
| Fort, fortress, citadel, stronghold, keep, hold, prison | General, knight, lord, wyvern, titan |
| Dungeon | Dragon, basilisk, manticore, beholder, sphinx, chimera, hydra, wyvern, wyrm, beast, titan |
| Vault | Dragon, wyrm, sphinx, beholder, magus |
| Lair, den | Dragon, hydra, manticore, chimera, wyvern, wyrm, beast |
| Maze, labyrinth | Beholder, sphinx, basilisk, chimera, beast, titan |
| Catacombs, crypt, tomb, mausoleum, sepulcher | Reaper, priest, king, wyrm, beast, hydra, basilisk |
| Pyramid | Sphinx, basilisk, priest, god, king |

Each name in a row has an equal chance. Burial sites, including pyramids, favor undead or immortal bosses. A creature mentioned in the backstory keeps its own encounter, even if the boss belongs to the same species. An undead hydra can guard the way to the Immortal Hydra.

Unrecognized dungeon types use the original boss vocabulary. The [matching rules](../lib/bossThemes.ts) apply to bundled maps and newly generated dungeons.

## Elite followers

When the game chooses a creature boss, each elite inherits its adjective and draws one role from the matching group. The Blind Basilisk can have a Blind Seer at its side. A boss named in the title keeps its original followers.

| Group | Bosses | Followers |
| --- | --- | --- |
| Guard | Dragon, Titan | Warden, Champion, Myrmidon, Golem |
| Hunt | Beast, Manticore, Chimera, Wyvern | Hunter, Tracker, Wolf, Berserker |
| Watchers | Basilisk, Beholder, Sphinx | Seer, Sentinel, Arbiter, Oracle |
| Cult | Hydra, Wyrm | Cultist, Lamia, Invoker, Zealot |

A Wyvern in a fortification or prison and a Wyrm in a vault use the Guard instead. Choosing the group costs no random draws, so the seed still determines the same equipment and starting combat rolls.

## Accuracy after repeated misses

After you miss the same opponent three times in a row, your fourth swing gets an accuracy bonus. Each further miss increases it by one step, up to four steps. A hit, switching targets or taking another action resets the streak. Enemies get no bonus, and a hit still deals the same damage.

Each step adds 10% of the opponent’s defense power to your attack roll. Against the armored basilisk in *Veiled Sanctum of the Moon Oracle*, starting equipment gives you a 20% chance to hit. After three misses that rises to 30%, then 40%, 50% and finally 60%. Against foes you can already hit easily, each step makes a smaller difference.

## Boss difficulty and loot

Every boss starts with 5 health. Search defeated enemies for up to four pieces of equipment moved from the boss to an earlier body. The guard gets no combat bonus from this loot. A named trophy or quest artifact stays in its original location.

When the boss needs extra attack, the dungeon seed picks one of the magical items, glowing items or named prizes the boss still carries. The boss gets 1–3 extra attack from that item. Search the fallen boss to claim it along with its bonus. Look for a label such as **an eldritch katana (+3 attack)** in the loot and your inventory. Ordinary gear can bring you to 5 attack and 6 defense. The special bonus stacks on top of that limit while you carry the item. Allies and temporary effects can still modify your next strike.

## Survival estimates

The [route planner](../scripts/balance/routes.ts) assumes you defeat the enemies in each room you enter before collecting the loot and moving on. It treats cleared rooms as safe to revisit. It does not model fleeing.

The planner sets the loot and boss bonus before play. It aims for **80% average survival** through the final room on well-prepared routes, with a preferred range of 60–95% per dungeon. It aims two percentage points lower on the initial route because moving loot can open up safer routes. The [combat evaluator](../scripts/balance/combat.ts) tracks the chance of surviving each counterattack as accuracy rises, then starts again at base accuracy after a hit. It includes healing potions and other enemies in the final room. Actual play can differ, especially on other routes.

When survival odds are similar, the planner favors bosses that take at least three successful hits. If the chance of reaching the final room is at least 80%, it also favors a chance of clearing that room below 95% once there. It still discourages long fights beyond 12 swings against the boss or 16 in the room. These preferences guide equipment choices. A powerful attack can still end a fight early.

### Checking automatic enchantments

The planner counts passive equipment bonuses. To see what happens when powers activate in combat, run `npx ts-node scripts/balance/sample.ts 1000`. The [offline sampler](../scripts/balance/sample.ts) plays each prepared route through the combat engine 1,000 times and prints the planned and sampled survival rates. It varies the combat rolls reproducibly while keeping each dungeon, route and enemy lineup fixed.

The sampler collects guaranteed loot after each fight and uses the default attack, automatic healing and automatic powers. It skips voluntary item actions, fleeing and optional trades. Use the results to compare rules. A normal replay of a particular dungeon with the same actions still uses the same rolls.

## Updating the balance plans

Run `npm run balance` after changing the bundled maps, encounter generation or combat rules. It updates the small `balance` entry in each JSON file. Review and commit these entries with the changes. The normal build skips this calculation. The offline planner keeps up to 256 unfinished routes per step. On a new seed, the Netlify function runs the same scoring rules with a smaller search (32 routes, or 8 above 50 rooms) and caches the result with the export. If the search finds no route, the export retains the original encounter rules. The compiler applies the plan before the browser receives the dungeon.
