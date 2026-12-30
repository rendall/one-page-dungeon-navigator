import type { ArtifactDiscovery, Dungeon } from "./dungeon"

// A seed can be regenerated with different tags or a different story. Keep
// each passage with the map and the exact named object it was written for.
const discoveries: Record<number, { title: string; tags: string; artifact: string; passage: string }> = {
  696970859: {
    title: "Ancient Pyramid of the Immortal Queen",
    tags: "tomb,square,ordered",
    artifact: "Meheri, a legendary rod",
    passage:
      "Once a year, every subject of the Immortal Queen had to touch the tip of this ivory rod. Each touch took a single day from that person’s life and added it to the Queen’s. She had forty thousand subjects.",
  },
  1901363378: {
    title: "Archive of Embers",
    tags: "round,ordered,compact",
    artifact: "Kairon, a legendary quill",
    passage:
      "The black feather is remarkably well preserved. With this very quill, the king once wrote the name of a rebel general on a warrant for his execution. A hundred miles away, the general fell dead in his tent before the ink had dried.",
  },
  1448293360: {
    title: "Basilica of the Golden Priest",
    tags: "square,ordered,compact",
    artifact: "Tyron, a legendary tablet",
    passage:
      "The nine laws of the Golden Priest are taught in every temple in the mountains. As you trace the gold lettering on the original tablet, you count ten. The last reads, “No priest shall take so much as a copper for the forgiveness of sins.”",
  },
  289305350: {
    title: "Bloodscar House",
    tags: "square,compact,dwelling",
    artifact: "Shedrakaz, a legendary tarot deck",
    passage:
      "The cards are bound together with faded red silk. Once in your lifetime, you may draw two cards from this deck. The first will show you how you are going to die. The second will show you how to prevent it.",
  },
  1510579465: {
    title: "Duskcrown Palace",
    tags: "treasure,colonnades,deep",
    artifact: "Karrash-Din, a legendary rod",
    passage:
      "Touch the tip of this bronze rod to a block of stone and a child can lift it. The palace accounts list just two men for the raising of the great columns of Duskcrown. A mason and his apprentice.",
  },
  2079832674: {
    title: "Forsaken Abbey of the Undead Priest",
    tags: "tomb,temple,secret",
    artifact: "Akta, a legendary relic",
    passage:
      "Inside a case of beaten gold lies a short length of frayed bell rope. During the siege of the abbey, both armies agreed to let the wounded be carried to safety for as long as the abbey bell rang. A young novice kept it ringing for two days.",
  },
  322829583: {
    title: "Fort of the Scarlet General",
    tags: "multi-level",
    artifact: "Panax, a legendary amulet",
    passage:
      "According to an old marching song, no arrow could ever pierce the heart of the Scarlet General. Embedded in the soft gold of his amulet, you count seven broken arrowheads.",
  },
  8422044: {
    title: "Frozen Castle of the Ice Dragon",
    tags: "dry,deep,multi-level",
    artifact: "Panai, a legendary book",
    passage:
      "You hold the only surviving dictionary of the dragon tongue. The leather binding is scorched and several pages have come loose. The page that tells you how to ask for mercy is worn almost transparent.",
  },
  172278011: {
    title: "Frozen Castle of the Ice Queen",
    tags: "dry,deep,dwelling",
    artifact: "Kos, a legendary censer",
    passage:
      "During the worst winter in living memory, three hundred people took shelter in the Ice Queen’s great hall. This little silver censer heated the entire hall. You lift the lid. The lump of charcoal the Queen lit that winter is still burning.",
  },
  1703868167: {
    title: "Hold of the Storm General",
    tags: "multi-level",
    artifact: "Iann, a legendary cape",
    passage:
      "Two leather loops sewn into the hem of the cape fit snugly over the toes of your boots. Spread your arms and you can glide like a hawk. The Storm General used to step off the battlements to inspect his troops in the valley below.",
  },
  1008358264: {
    title: "Labyrinth of the Shadows",
    tags: "winding,large",
    artifact: "Kos-Kann, a legendary doll",
    passage:
      "The little wooden doll wears a sealskin coat and a pair of woolen mittens. For centuries the people of this coast used it to find children lost in the snow. Slip a lock of a missing child’s hair into either mitten and the doll will point the way.",
  },
  399525457: {
    title: "Lower Prison of the Blind Lord",
    tags: "square,compact,dangerous",
    artifact: "Shannos, a legendary bow",
    passage:
      "An arrow loosed from this bow will strike the source of any sound the archer singles out. The few who escaped the Blind Lord’s prison all took the same precaution. They wrapped every link of their chains in strips of blanket.",
  },
  1778191351: {
    title: "Mountain Stronghold of the Storm Titan",
    tags: "crumbling,multi-level",
    artifact: "Azzara-Arkemus, a legendary carpet",
    passage:
      "Woven from the finest blue silk and embroidered with gold, this magnificent carpet can carry six grown men through the air at the speed of a galloping horse.",
  },
  953262586: {
    title: "Secret Chambers of the Shadow Master",
    tags: "dwelling",
    artifact: "Suria, a legendary compass",
    passage:
      "The Shadow Master amassed an immense fortune with the help of this little brass instrument. Its needle always points toward the nearest unclaimed treasure.",
  },
  1243778234: {
    title: "Secret Chambers of the Silent Master",
    tags: "deep,dwelling",
    artifact: "Ari-Kalvron, a legendary tome",
    passage:
      "The king had the Silent Master’s tongue cut out to keep him from ever casting another spell. In this book, a series of beautifully drawn hands shows how to cast two hundred of them.",
  },
  1069859804: {
    title: "Subterranean Maze of the Mad Master",
    tags: "crumbling,winding,colonnades",
    artifact: "Don-Akta, a legendary censer",
    passage:
      "The smoke from this brass censer restored the Mad Master to his senses for an hour at a time. He spent those hours working on a cure. Scratched into the lid in a careful hand are the words, “Try half as much lavender.”",
  },
  1525384719: {
    title: "Sunken Temple of the Jade God",
    tags: "flooded,temple,round",
    artifact: "Therr-Thava, a legendary doll",
    passage:
      "It is a rather ordinary-looking rag doll with little seashells for buttons. When the temple flooded, a little girl was found three days later, alive and well beneath the water, clutching this doll. Whoever holds it can breathe underwater.",
  },
  733035881: {
    title: "Swamp Lair of the Serpent Witch",
    tags: "wet,treasure,winding",
    artifact: "Zmorva, a legendary gem",
    passage:
      "In the palm of your hand lies what appears to be an emerald the size of a pigeon’s egg. The Serpent Witch drew the venom of a thousand snakebites into this stone. It was once a flawless white diamond.",
  },
  805340500: {
    title: "Twilight Keep of the Shadow King",
    tags: "dwelling,multi-level",
    artifact: "Rai-Argala, a legendary scroll",
    passage:
      "After the fall of the Shadow King, seven judges condemned his spies to death. You unroll the King’s secret payroll. All seven judges drew a salary.",
  },
  1905438900: {
    title: "Underwater Crypt of the Serpent King",
    tags: "flooded,tomb,cramped",
    artifact: "Annax, a legendary scroll",
    passage:
      "When the Serpent King died, his priests diverted the River Shahra, buried him in its bed and let the waters flow back over his tomb. You have found the spell they used. It takes up barely half the scroll.",
  },
  1183317946: {
    title: "Underwater Crypt of the Serpent Queen",
    tags: "flooded,tomb,cramped",
    artifact: "Tala, a legendary coin",
    passage:
      "It is surprisingly heavy. A tiny emerald glints in the eye of the serpent stamped into the gold. By decree of the Serpent Queen, the royal treasury must pay the bearer of this coin their own weight in gold.",
  },
  1321276727: {
    title: "Veiled Sanctum of the Blind Witch",
    tags: "temple",
    artifact: "Akamorthos, a legendary looking glass",
    passage:
      "The Blind Witch used this mirror to see through the eyes of her crows. As you grip the silver handle, you find yourself looking down upon the sanctum from several hundred feet in the air. The sudden sensation of height makes you dizzy.",
  },
  1563316319: {
    title: "Veiled Sanctum of the Moon Oracle",
    tags: "temple,colonnades,multi-level",
    artifact: "Ak, a legendary cape",
    passage:
      "By the light of a full moon, the wearer of this silver cape can walk on water. Whenever the Moon Oracle crossed the lake on foot, two men followed close behind in a rowboat in case a cloud passed over the moon.",
  },
}

export function compileArtifactDiscovery(
  { seed, title, tags }: Pick<Dungeon, "seed" | "title" | "tags">,
  artifact?: string
): ArtifactDiscovery | undefined {
  const match = discoveries[seed]
  if (match && match.title === title && match.tags === tags && match.artifact === artifact) {
    return ["You have found " + artifact + "!", match.passage]
  }
}
