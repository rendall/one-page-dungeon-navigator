# Short Pay at the Salt Works

Run `npm ci` and `npm run serve` in the repository root. Open [Short Pay](http://localhost:8080/?adventure=short-pay) on the development server or choose **Salt Works · Short Pay** in the dungeon list. A random start still picks a Watabou map.

Kill the toll ogre to free the grain boats. Finish the expedition when you’re ready. You can leave the wage dispute alone, resolve it before the fight or return to it afterward. The summary records the two outcomes separately. Sharing the original adventure gives the recipient a fresh run.

Use the same movement, search, inventory and combat controls as in other dungeons. Choose a conversation or an attack on a bystander by clicking, tapping, or using Tab and Enter. The attack shortcut only targets enemies. You can leave mid-conversation. A living person you attack will fight back even if you miss.

## Author’s notes and spoilers

The watch pays six haulers through Len, a clerk. He took the money to redeem his boat from the ferryman and hid it inside a brass weight. He would like to blame Venn and get out with his hands intact. He’ll help someone who releases him. Hurt him first and he’ll send you to the alarm cord.

Mara needs to pay six people before they’ll run the lift. She’ll take proof of payment in cash even from someone she dislikes. When she catches you in a lie she makes the crew count the money themselves. Venn wants a receipt to clear the watch. He’ll also take the lot for his men if you offer him both the receipt and the purse.

- Head west to meet Len first. Or go east twice, then north and search the records room before meeting him. Compare what you can say when he denies signing.
- A scale that reads twelve crowns above zero is worth searching. Paying Mara opens the north gate in the loading bay. Venn can operate a spare crank. Len can help at the capstan if released.
- Check the grease box at the capstan if you doubt Len. Search again to investigate the outline of a hatch. The maintenance gear helps on the long route.
- The kennel road starts north of the watch post. It stays open in every outcome. The alarm adds two spearmen in the tollhouse. Search the watch lockers and infirmary before trying a frontal assault.
- Killing Len ends his offers. If he has the purse you can loot his body and still pay the crew. Killing a faction leader during the dispute brings reinforcements. Resolving the dispute ends its transitions. Combat, looting and travel continue.

## Files and checks

Edit `quest.questline.json` in [Questline](https://github.com/rendall/quest-driven-development/tree/81ca5b653201ba7d339fcee95ddca93592b08bf9). Save the native backup and export XState v5 to `quest.xstate.json`. The latter drives the build. Questline lists possible events, including deaths and discoveries, so they can be simulated independently. The game offers only intentional choices whose physical requirements hold.

`bindings.json` keys are permanent action IDs. Each entry specifies its source scene ID and the actor, event or item required. Location follows the actor. Search and combat events are observed after the engine resolves a turn. In `dungeon.json` the links connect adjacent rooms. The first end of a gate faces its blocked side. Room IDs index the map reveal paths. The original compiler draws the map from the room grid and keeps the authored gear and placements.

From the repository root run

```sh
node --test tests/short-pay.test.cjs
npm run build:dev
node --test tests/short-pay-browser.test.cjs
```

This first adventure uses one lift gate, one reserve group and one quest. The checks exercise hand-written routes through all scenes. They do not prove that every possible world state can reach an ending. The broader progression and balance analysis in [#84](https://github.com/rendall/one-page-dungeon-navigator/issues/84) remains open.
