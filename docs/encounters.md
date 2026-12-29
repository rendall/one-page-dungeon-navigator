# Encounters and discoveries

This guide reveals what happens when you interact with the dungeon. For just the controls and map, see [Playing Dungeon Explorer](playing.md).

## Room interactions

Click or tap a room action, use Tab and Enter to choose one, or press `u` for the first available interaction. The Node game prints the corresponding `use <note ID>` commands. Search still collects loot. Items that people carry or offer for trade require a separate interaction.

- A resting smith can hone a blade for +1 attack or give an unarmed adventurer an iron sword. A captive smith needs rescuing instead.
- Room descriptions tell you where artwork is. Examine a piece to discover what it depicts, which pattern repeats in the tiles, or what destroyed it. The room remembers your discovery when you return.
- Look over someone's shoulder or ask what they're hiding to find out what they're holding. Confronting a figure in the shadows can start a fight.
- Search picks up visible loot, including items on altars. You can see a key's shape or a ring's glow on arrival. Picking up an item reveals its weight, temperature or enchantment. Trade offers still name the item and its price.
- Messages, stories and visions can point to an unexplored room along a passable route. If you've explored every open path, they can warn of danger or direct you to unclaimed treasure.
- Trade costs some gold, or rations if the trader offers gold. Giving requested gear hands it over in return for help on your next attack. Allies help with one swing (+2). Use `i` to check your inventory and pending effects.
- A successful interaction is remembered for that run. You can return with missing supplies or save a healing object until you are hurt. Lockpicks and crowbars are reusable, and rescues leave door keys alone.
- Treasure hints follow open routes. Creatures and magical objects can also warn you of danger, draw in nearby enemies or start a fight. Some effects are purely descriptive.

## Enchanted items and potions

Search to learn what an item does. Its first sign of magic comes from the object itself. A stitch draws tight in a doll of health, while a lantern of health flares. Both heal you fully and raise your maximum health by two for the rest of the expedition. Finding another health item won't raise it again.

Carried gear keeps its ordinary attack and defense bonuses. Only one copy of each power activates at a time. A power that works once per room stays spent when you return.

| Power | Effect |
| --- | --- |
| Magic, enchanted | Improve equipment bonuses up to the usual limits. |
| Eldritch, intellect | Sense an unused magical fixture or a hidden passage, respectively. |
| Haunting, binding | A searched corpse whispers a treasure clue, or enemies hold still while you search. Each works once per room. |
| Fear, invisibility | Slip away safely once per room, or enter an unfamiliar room unnoticed. |
| Invocation, unholy | Using a magical fixture or defeating an enemy strengthens your next strike. |
| Magic missile, summoning | Deal damage on your first miss or gain help when outnumbered, once per room. |
| Protection, illusions | Block the first hit or divert a second attacker, once per room. |
| Force, charming | Deny one counterattack or turn an ordinary foe against an ally, once per room. |
| Frost, holy | Weaken the target’s next blow or reduce harm from undead and spectral enemies. |
| Blasting, lightning | A fallen foe damages the others once per room, or a hit arcs to another enemy. |
| Power, vengeance | Build damage with successive hits on one foe or strike harder against someone who just hurt you. |
| Slaying, smiting | Finish weakened enemies or deal extra damage to the undead. Slaying has a smaller effect on bosses. |
| Life stealing, venom | Recover one health once per living foe or poison a living foe until your next action. |
| Vorpal, death wish | Land the opening blow on an unwounded foe or land a stronger blow at low health once per room. A boss’s armor still absorbs damage. |
| Cursed | Choose a stronger attack at the cost of one health. The last point is safe. |
| Resurrection | Return at half health once per expedition after healing potions run out. |

Healing potions work automatically. Greater healing also shields you from the next hit. Other potions appear as actions when useful. Open **Use an item** to choose among several options without spending a turn. In the terminal, enter the command printed next to the action.

- Inspect an unknown potion to identify it without drinking it.
- Vitality raises attack by one for the expedition, once. Growth strengthens three strikes.
- Heroism, resistance and poison improve your fighting ability, reduce damage or coat your weapon for the current fight.
- Flying protects your escape. Invisibility also protects your arrival. Speed gives you another action before enemies respond.
- Fire breath strikes every enemy in the room. Mind reading warns of danger along open passages.

## Action panel and combat

On the latest turn, look for your action in italics and the result in bold. For example, *You attack the blood-sucking sphinx* and **hit**! **The blood-sucking sphinx is dead.** Earlier turns return to plain text.

Enemies with the same name share an attack button. **Attack a cultist (6 here)** strikes one cultist per tap and keeps targeting that cultist until it falls. Tap the group's attack summary to read the individual hits and misses without taking a turn.

Watch the attack button for **Wounded**, **Badly wounded** or **Near defeat**. These cues follow the opponent you’re fighting, even if you leave and come back. A heavy blow can still leave a dangerous foe on its feet.

After three consecutive misses, your aim improves if you keep attacking the same opponent. A hit, a change of target or another action ends the bonus.

When you flee to another room, each enemy you leave behind gets one attack at normal strength. Tap the retreat summary to see who hit or missed.

The action panel shows your health after you take damage or heal. When you automatically quaff a potion of healing, it also tells you how many healing potions you have left.

See [Bosses and balance](balance.md) for the rules behind boss encounters and equipment.

## Ending an expedition

After you defeat the boss, **End your expedition** appears whenever the room is safe. You can take the victory immediately or keep exploring. Search the fallen boss for loot before you leave.

The game recognizes both ways [Watabou’s grammar](https://watabou.github.io/one-page-dungeon/assets/grammar.json) names a legendary artifact in the opening story. The boss carries it unless a room already holds it. The summary honors the recovered artifact separately from treasure, magical finds and defeated enemies.

**Finish your expedition** marks a complete conquest. Visit every room, defeat every enemy, discover secret doors and hidden caches, collect the rooms’ treasure and magical rewards, and recover the legendary artifact or the boss’s named trophy. Only a complete conquest reveals the totals. Otherwise, the only hint is “There’s more to discover here.”

Rewards from interacting with people and objects count too. A trade for treasure or a magical item counts when you can pay the asking price. Spare loot on ordinary enemies is optional.
