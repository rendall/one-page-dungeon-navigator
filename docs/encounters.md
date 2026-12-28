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
