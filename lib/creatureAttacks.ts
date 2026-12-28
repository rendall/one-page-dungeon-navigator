import { creatureTraits } from "./creatureTraits"
import type { Enemy, EnemyAttack } from "./dungeon"
import { aAn, capitalize, isWeapon } from "./utilties"

// The compiler chooses complete hit/miss pairs. The runtime can name the
// attacker when needed, even if an alarm changes who's in the room.
export function compileAttacks(enemy: Enemy, fromStory: boolean): EnemyAttack[] {
  const { body, invisible, spectral, fireBreathing, undead } = creatureTraits(enemy)
  const noun = enemy.name.split(" ").pop().toLowerCase()
  const important = enemy.class === "boss" || fromStory
  const attacks: EnemyAttack[] = []

  // A ghost with a sword still has no physical blade.
  if (spectral) {
    attacks.push(
      ["An icy touch chills you to the bone.", "You draw back just before the icy touch."],
      ["A rush of cold air steals your breath.", "A cold breath passes just over your head."]
    )
    if (important && !invisible)
      attacks.push(["You shudder as the apparition passes through you.", "The apparition sweeps past you."])
    return attacks
  }

  if (fireBreathing) attacks.push(["A burst of flame engulfs you.", "You duck beneath a jet of flame."])

  if (invisible) {
    attacks.push(
      ["A blow from nowhere strikes you.", "Something whistles past your ear."],
      ["Something hits you from behind.", "You hear a rush of air and dodge just in time."]
    )
    return attacks
  }

  // Traits layer onto anatomy. An undead hydra still bites, and a dragon
  // only breathes fire when the generator explicitly gives it that ability.
  switch (body) {
    case "hydra":
      attacks.push(
        ["One of the heads bites your shoulder.", "Jaws snap shut on empty air."],
        ["A sweep of the tail catches your legs.", "You jump over the sweeping tail."],
        ["Another head seizes your arm.", "You slip between the snapping jaws."]
      )
      break
    case "many-legged":
      if (noun === "scorpion" || noun === "wasp")
        attacks.push(["A stinger pierces your arm.", "You twist away from the stinger."])
      else if (noun === "spider")
        attacks.push(["The spider sinks its fangs into you.", "You narrowly avoid the spider’s fangs."])
      else attacks.push(["Sharp jaws bite into your arm.", "The jaws close on empty air."])
      attacks.push(["A jointed leg rakes your side.", "You slip clear of a sudden lunge."])
      break
    case "serpentine":
      attacks.push(
        ["A lashing tail strikes your legs.", "You dodge the lashing tail."],
        ["A quick bite catches your arm.", "The strike goes wide."]
      )
      break
    case "scaled":
      attacks.push(
        ["Powerful jaws close on your arm.", "Jaws snap shut beside you."],
        ["A heavy tail strikes your side.", "You duck under a sweep of the tail."],
        ["Claws rake your shoulder.", "The claws fall just short."]
      )
      break
    case "winged":
      attacks.push(
        ["A beating wing clips your face.", "A wing sweeps just past your face."],
        ["A sudden dive catches you in the chest.", "You duck as it dives."]
      )
      break
    case "construct":
      attacks.push(
        ["A heavy fist strikes you.", "A heavy fist crashes into the floor."],
        ["A crushing weight slams into you.", "You step clear of the charge."]
      )
      break
    case "amorphous":
      attacks.push(
        ["Your arm sinks painfully into the mass.", "You pull back before the mass reaches you."],
        ["A heavy lump strikes your chest.", "A quivering lump falls at your feet."]
      )
      break
    case "beast":
      if (noun === "mammoth") attacks.push(["A tusk catches your side.", "You dodge the tusks."])
      else attacks.push(["Teeth sink into your arm.", "Teeth snap at empty air."])
      attacks.push(["A lunge knocks the wind out of you.", "You sidestep a lunge."])
      break
    case "beholder":
      attacks.push(
        ["The beholder’s gaze sears you.", "You avert your eyes in time."],
        ["The beholder bites your shoulder.", "Teeth snap shut beside you."]
      )
      break
    case "skeleton":
      attacks.push(["Bony fingers rake your arm.", "Bony fingers grasp at empty air."])
      break
    case "giant":
      attacks.push(
        ["A huge fist clubs you.", "You duck under a huge fist."],
        ["A kick catches you in the ribs.", "A great foot slams down beside you."]
      )
      break
    case "caster":
    case "humanoid": {
      // Only refer to gear still carried after the balance plan is applied.
      const weapon = enemy.inventory.map((item) => item.split(" ").pop()).find(isWeapon)
      if (weapon === "bow") attacks.push(["An arrow strikes you.", "An arrow flies wide."])
      else if (weapon) attacks.push([`${capitalize(aAn(weapon))} strikes your arm.`, `You dodge the ${weapon}.`])
      if (undead) attacks.push(["Cold fingers dig into your arm.", "You slip beyond the grasp of cold fingers."])
      attacks.push(["A blow catches you in the ribs.", "You duck under a wide swing."])
      break
    }
  }

  if (attacks.length || important) {
    attacks.push(
      ["A quick strike slips past your guard.", "You dodge a sudden strike."],
      ["A heavy blow lands on your shoulder.", "You turn aside the blow."]
    )
  }
  return attacks.slice(0, important ? 3 : 2)
}
