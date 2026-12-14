/**
 * World of Warcraft: Forever (Build 1.60.1.71346 — Launch + Phase 1 Dec 2026)
 * Authoritative game metadata: 9 Classes, 28 Specs, 10 Races & Reworked Racials,
 * Proficiencies, Hit/Expertise Caps, and Calibrated Stat Weights.
 */

export const CLASSES = {
  warrior: {
    id: 'warrior', name: 'Warrior', bit: 1 << 0, color: '#C79C6E',
    resource: 'Rage', dualWieldLevel: 20, rangedType: 'weapon', relicType: null,
    armor: { Cloth: 1, Leather: 1, Mail: 1, Plate: 40, Miscellaneous: 1, Shield: 1 },
    weapons: new Set(['One-Handed Axe','Two-Handed Axe','One-Handed Mace','Two-Handed Mace','One-Handed Sword','Two-Handed Sword','Polearm','Staff','Dagger','Fist Weapon','Bow','Gun','Crossbow','Thrown']),
    baseStats60: { str: 120, agi: 80, sta: 110, int: 30, spi: 45, hp: 1689, mana: 0 },
  },
  paladin: {
    id: 'paladin', name: 'Paladin', bit: 1 << 1, color: '#F58CBA',
    resource: 'Mana', dualWieldLevel: 99, rangedType: null, relicType: 'Libram',
    armor: { Cloth: 1, Leather: 1, Mail: 1, Plate: 40, Miscellaneous: 1, Shield: 1, Libram: 1 },
    weapons: new Set(['One-Handed Axe','Two-Handed Axe','One-Handed Mace','Two-Handed Mace','One-Handed Sword','Two-Handed Sword','Polearm']),
    baseStats60: { str: 105, agi: 65, sta: 100, int: 70, spi: 75, hp: 1381, mana: 1512 },
  },
  hunter: {
    id: 'hunter', name: 'Hunter', bit: 1 << 2, color: '#ABD473',
    resource: 'Mana', dualWieldLevel: 20, rangedType: 'weapon', relicType: null,
    armor: { Cloth: 1, Leather: 1, Mail: 40, Miscellaneous: 1 },
    weapons: new Set(['One-Handed Axe','Two-Handed Axe','One-Handed Sword','Two-Handed Sword','Polearm','Staff','Dagger','Fist Weapon','Bow','Gun','Crossbow','Thrown']),
    baseStats60: { str: 55, agi: 125, sta: 90, int: 65, spi: 70, hp: 1467, mana: 1720 },
  },
  rogue: {
    id: 'rogue', name: 'Rogue', bit: 1 << 3, color: '#FFF569',
    resource: 'Energy', dualWieldLevel: 10, rangedType: 'weapon', relicType: null,
    armor: { Cloth: 1, Leather: 1, Miscellaneous: 1 },
    weapons: new Set(['One-Handed Mace','One-Handed Sword','Dagger','Fist Weapon','Bow','Gun','Crossbow','Thrown']),
    baseStats60: { str: 80, agi: 130, sta: 75, int: 35, spi: 50, hp: 1523, mana: 0 },
  },
  priest: {
    id: 'priest', name: 'Priest', bit: 1 << 4, color: '#FFFFFF',
    resource: 'Mana', dualWieldLevel: 99, rangedType: 'wand', relicType: null,
    armor: { Cloth: 1, Miscellaneous: 1 },
    weapons: new Set(['One-Handed Mace','Staff','Dagger','Wand']),
    baseStats60: { str: 35, agi: 40, sta: 50, int: 120, spi: 125, hp: 1397, mana: 1436 },
  },
  shaman: {
    id: 'shaman', name: 'Shaman', bit: 1 << 6, color: '#0070DE',
    resource: 'Mana', dualWieldLevel: 99, rangedType: null, relicType: 'Totem',
    armor: { Cloth: 1, Leather: 1, Mail: 40, Miscellaneous: 1, Shield: 1, Totem: 1 },
    weapons: new Set(['One-Handed Axe','Two-Handed Axe','One-Handed Mace','Two-Handed Mace','Staff','Dagger','Fist Weapon']),
    baseStats60: { str: 85, agi: 55, sta: 95, int: 90, spi: 100, hp: 1280, mana: 1520 },
  },
  mage: {
    id: 'mage', name: 'Mage', bit: 1 << 7, color: '#69CCF0',
    resource: 'Mana', dualWieldLevel: 99, rangedType: 'wand', relicType: null,
    armor: { Cloth: 1, Miscellaneous: 1 },
    weapons: new Set(['One-Handed Sword','Staff','Dagger','Wand']),
    baseStats60: { str: 30, agi: 35, sta: 45, int: 125, spi: 120, hp: 1370, mana: 1273 },
  },
  warlock: {
    id: 'warlock', name: 'Warlock', bit: 1 << 8, color: '#9482C9',
    resource: 'Mana', dualWieldLevel: 99, rangedType: 'wand', relicType: null,
    armor: { Cloth: 1, Miscellaneous: 1 },
    weapons: new Set(['One-Handed Sword','Staff','Dagger','Wand']),
    baseStats60: { str: 45, agi: 50, sta: 65, int: 110, spi: 115, hp: 1414, mana: 1373 },
  },
  druid: {
    id: 'druid', name: 'Druid', bit: 1 << 10, color: '#FF7D0A',
    resource: 'Mana', dualWieldLevel: 99, rangedType: null, relicType: 'Idol',
    armor: { Cloth: 1, Leather: 1, Miscellaneous: 1, Idol: 1 },
    weapons: new Set(['One-Handed Mace','Two-Handed Mace','Polearm','Staff','Dagger','Fist Weapon']),
    baseStats60: { str: 65, agi: 60, sta: 70, int: 100, spi: 110, hp: 1483, mana: 1244 },
  },
};

export const CLASS_ORDER = ['warrior','paladin','hunter','rogue','priest','shaman','mage','warlock','druid'];

/**
 * All 10 playable race entries in World of Warcraft: Forever.
 * Reflects the October 26 racial rework (no weapon skill racials; 2 actives + 2 passives each).
 */
export const RACES = {
  human: {
    id: 'human', name: 'Human', faction: 'A', factionName: 'Alliance',
    classes: ['warrior','hunter','mage','rogue','priest','warlock','paladin'],
    newCombos: ['hunter'],
    passives: [
      { name: 'Ruthless', text: '+1% unified Critical Strike chance (melee, ranged & spells).' },
      { name: 'Human Spirit', text: '+10% total Spirit.' },
    ],
    actives: [
      { name: 'Will to Survive', text: 'Removes all stun effects (3 min CD).' },
      { name: 'Perception', text: 'Dramatically increases stealth detection for 20 sec.' },
    ],
    mods: { critPct: 1.0, spiritMult: 1.10 },
  },
  dwarf: {
    id: 'dwarf', name: 'Dwarf', faction: 'A', factionName: 'Alliance',
    classes: ['warrior','hunter','rogue','priest','paladin','shaman'],
    newCombos: ['shaman'],
    passives: [
      { name: "Artisan's Precision", text: '+1% unified Hit chance with all spells and attacks.' },
      { name: 'Big Game Hunter', text: '+5% damage dealt to Beasts.' },
    ],
    actives: [
      { name: 'Stoneform', text: 'Clears Bleed, Poison & Disease; -10% physical damage taken for 8 sec (3 min CD).' },
      { name: 'Find Treasure', text: 'Tracks treasure chests alongside other tracking; bonus loot chance.' },
    ],
    mods: { hitPct: 1.0 },
  },
  night_elf: {
    id: 'night_elf', name: 'Night Elf', faction: 'A', factionName: 'Alliance',
    classes: ['warrior','hunter','rogue','priest','druid'],
    newCombos: [],
    passives: [
      { name: 'Quickness', text: '+1% Dodge chance and +2% stacking movement speed.' },
      { name: 'Wisp Spirit', text: '+75% movement speed while dead.' },
    ],
    actives: [
      { name: "Elune's Light", text: '+10% Critical Strike chance for 15 sec (3 min CD).' },
      { name: 'Shadowmeld', text: 'Slip into stealth while standing still.' },
    ],
    mods: { dodgePct: 1.0 },
  },
  gnome: {
    id: 'gnome', name: 'Gnome', faction: 'A', factionName: 'Alliance',
    classes: ['warrior','mage','rogue','priest','warlock'],
    newCombos: ['priest'],
    passives: [
      { name: 'Expansive Mind', text: '+5% maximum Mana, Rage, or Energy.' },
      { name: 'Engineering Specialization', text: '20% fewer Engineering backfires.' },
    ],
    actives: [
      { name: 'Eureka!', text: '10% cheaper abilities + 10% direct damage & healing for 8 sec.' },
      { name: 'Escape Artist', text: 'Breaks roots & snares with 3 sec immunity (2 min CD).' },
    ],
    mods: { manaMult: 1.05 },
  },
  skyborne_alliance: {
    id: 'skyborne_alliance', name: 'Skyborne (High Order)', faction: 'A', factionName: 'Alliance',
    classes: ['warrior','hunter','mage','rogue','druid'],
    newCombos: ['warrior','hunter','mage','rogue','druid'],
    isNewRace: true,
    passives: [
      { name: 'Wind Blessed', text: '+2% melee, ranged, and spell Haste.' },
      { name: 'Elemental Insight', text: '+5% damage dealt to Elementals.' },
    ],
    actives: [
      { name: 'Read Leyline', text: '+50% Health & Mana regen for 15 sec (+100% when Attuned at a Ley Line).' },
      { name: 'Walk on Air', text: 'Glide gently downward for 10 sec (90 sec CD).' },
    ],
    mods: { hastePct: 2.0 },
  },
  orc: {
    id: 'orc', name: 'Orc', faction: 'H', factionName: 'Horde',
    classes: ['warrior','hunter','mage','rogue','warlock','shaman'],
    newCombos: ['mage'],
    passives: [
      { name: 'Command', text: '+5% Hunter and Warlock pet damage.' },
      { name: 'Hardiness', text: '20% reduced duration of Stun effects.' },
    ],
    actives: [
      { name: 'Blood Fury', text: '+10% Attack Power and Spell Power for 15 sec (2 min CD).' },
      { name: 'Shatter Curse', text: 'Dispels Curses & Banes and reduces Magic damage taken by 5%.' },
    ],
    mods: {},
  },
  tauren: {
    id: 'tauren', name: 'Tauren', faction: 'H', factionName: 'Horde',
    classes: ['warrior','hunter','druid','shaman'],
    newCombos: [],
    passives: [
      { name: 'Endurance', text: '+5% maximum Health.' },
      { name: 'Plainsrunning', text: 'Stacks +2% on-foot run speed up to +60% while moving continuously.' },
    ],
    actives: [
      { name: 'War Stomp', text: 'AoE stun for 2 sec (90 sec CD).' },
      { name: 'Cultivation', text: 'Grow herbs without Herbalism (15 min CD).' },
    ],
    mods: { hpMult: 1.05 },
  },
  troll: {
    id: 'troll', name: 'Troll', faction: 'H', factionName: 'Horde',
    classes: ['warrior','hunter','mage','rogue','priest','warlock','shaman'],
    newCombos: ['warlock'],
    passives: [
      { name: 'Regeneration', text: '20% of Health regeneration continues during combat.' },
      { name: 'Beast Slaying', text: '+5% damage dealt to Beasts.' },
    ],
    actives: [
      { name: 'Berserking', text: '+10% attack and casting speed for 15 sec.' },
      { name: 'Rapid Regeneration', text: 'Restores 50% of Health over 6 sec (3 min CD).' },
    ],
    mods: {},
  },
  undead: {
    id: 'undead', name: 'Undead', faction: 'H', factionName: 'Horde',
    classes: ['warrior','mage','rogue','priest','warlock','paladin'],
    newCombos: ['paladin'],
    passives: [
      { name: 'Touch of the Grave', text: '5% chance on direct spells/attacks to drain up to 5% max HP (15s ICD).' },
      { name: 'Underwater Breathing', text: '300% longer underwater breath.' },
    ],
    actives: [
      { name: 'Will of the Forsaken', text: 'Removes Charm, Fear, and Sleep (2 min CD).' },
      { name: 'Cannibalize', text: 'Restores 7% HP & Mana every 2 sec for 10 sec from a corpse.' },
    ],
    mods: {},
  },
  skyborne_horde: {
    id: 'skyborne_horde', name: 'Skyborne (Windshaper)', faction: 'H', factionName: 'Horde',
    classes: ['warrior','hunter','rogue','druid','shaman'],
    newCombos: ['warrior','hunter','rogue','druid','shaman'],
    isNewRace: true,
    passives: [
      { name: 'Wind Blessed', text: '+2% melee, ranged, and spell Haste.' },
      { name: 'Elemental Insight', text: '+5% damage dealt to Elementals.' },
    ],
    actives: [
      { name: 'Skysight', text: '+15% run speed for 15 sec (+30% when Charged at an elemental convergence).' },
      { name: 'Walk on Air', text: 'Glide gently downward for 10 sec (90 sec CD).' },
    ],
    mods: { hastePct: 2.0 },
  },
};

export const RACE_ORDER = [
  'human','dwarf','night_elf','gnome','skyborne_alliance',
  'orc','tauren','troll','undead','skyborne_horde',
];

/**
 * All 28 WoW: Forever Specializations with calibrated stat weights, hit/expertise caps,
 * weapon preferences, and concise meta summaries.
 */
export const SPECS = {
  // WARRIOR
  warrior: [
    {
      id: 'arms', name: 'Arms', role: 'Melee DPS', roleKey: 'melee', treeIdx: 0,
      weaponStyle: '2h', slowWeapon: true, hitCap: 8, expCap: 6.5, armorPref: 'Plate',
      metaNote: 'Hard-hitting 2H specialist built around Mortal Strike, Sweeping Strikes, and Spearing Strike (16pt). Slow high-top-end 2H weapons dominate; Hit to 8% & Expertise to 6.5% at 60.',
      weights: { str: 2.1, agi: 1.55, sta: 0.45, ap: 1.0, crit: 32, hit: 28, exp: 32, haste: 20, dps: 15.5, arm: 0.02 },
    },
    {
      id: 'fury', name: 'Fury', role: 'Melee DPS', roleKey: 'melee', treeIdx: 1,
      weaponStyle: 'dw', slowWeapon: true, hitCap: 8, expCap: 6.5, armorPref: 'Plate',
      metaNote: 'Top-tier dual-wield blender with Bloodthirst, Flurry (3pts for 30% haste), and Whirlwind hitting with both weapons baseline. Stack Hit, Expertise, Crit, and Strength.',
      weights: { str: 2.1, agi: 1.75, sta: 0.4, ap: 1.0, crit: 35, hit: 27, exp: 34, haste: 22, dps: 14.0, arm: 0.015 },
    },
    {
      id: 'protection', name: 'Protection', role: 'Tank', roleKey: 'tank', treeIdx: 2,
      weaponStyle: '1h_shield', slowWeapon: false, hitCap: 8, expCap: 6.5, armorPref: 'Plate',
      metaNote: 'Sturdy shield tank with Vanguard (Charge in Defensive Stance at 16pt) and Shield Slam. Balance Stamina, Armor, Defense, Block Value, and Expertise/Hit for rock-solid threat.',
      weights: { sta: 3.4, str: 1.6, agi: 1.2, arm: 0.22, def: 4.5, dodge: 24, parry: 24, blk: 16, bv: 1.5, hit: 22, exp: 28, crit: 12, ap: 0.65, dps: 8.5 },
    },
  ],
  // PALADIN
  paladin: [
    {
      id: 'holy', name: 'Holy', role: 'Healer', roleKey: 'healer', treeIdx: 0,
      weaponStyle: '1h_shield', slowWeapon: false, hitCap: 0, expCap: 0, armorPref: 'Plate',
      metaNote: 'Efficiency healer powered by Holy Shock (10s CD at 21pt), Illumination crits, and Light\'s Vigil (31pt party heal). Prioritizes Healing/Spell Power, Intellect, Crit, and Spirit/MP5.',
      weights: { heal: 1.7, sp: 1.65, int: 2.1, crit: 24, spi: 1.15, mp5: 4.2, sta: 0.55, arm: 0.03 },
    },
    {
      id: 'protection', name: 'Protection', role: 'Tank', roleKey: 'tank', treeIdx: 1,
      weaponStyle: '1h_shield', slowWeapon: false, hitCap: 8, expCap: 6.5, armorPref: 'Plate',
      metaNote: 'True main-tank in Forever via Seal of Fury taunt, Swift Judgement (16pt), Templar\'s Bulwark, and Shieldsworn. Scales with Stamina, Armor, Defense, Block, Expertise, and Spell Power.',
      weights: { sta: 3.3, arm: 0.22, def: 4.4, blk: 20, bv: 1.6, dodge: 20, parry: 20, sp: 1.55, sd: 1.4, str: 1.25, int: 1.1, hit: 24, exp: 28, crit: 14, dps: 7.0 },
    },
    {
      id: 'retribution', name: 'Retribution', role: 'Melee DPS', roleKey: 'melee', treeIdx: 2,
      weaponStyle: '2h', slowWeapon: true, hitCap: 8, expCap: 6.5, armorPref: 'Plate',
      metaNote: 'Hybrid 2H powerhouse with Holy Strike, Sacred Arbiter (16pt), Champion of the Light (Int→SP), and Unsealed Wrath (31pt). Unified Hit/Crit boosts both swings and Holy damage!',
      weights: { str: 2.15, agi: 1.45, sta: 0.5, int: 1.35, ap: 0.98, sp: 1.75, sd: 1.65, crit: 30, hit: 28, exp: 30, haste: 28, dps: 14.5, arm: 0.02 },
    },
  ],
  // HUNTER
  hunter: [
    {
      id: 'beast_mastery', name: 'Beast Mastery', role: 'Ranged DPS', roleKey: 'ranged', treeIdx: 0,
      weaponStyle: 'ranged_2h', slowWeapon: true, hitCap: 8, expCap: 6.5, armorPref: 'Mail',
      metaNote: 'Premier leveling & raid spec with Summon Hawk (16pt) and Bestial Wrath. Pets inherit your Crit and Expertise! Prioritize Ranged Weapon DPS, Agility, Hit, Crit, and Attack Power.',
      weights: { agi: 2.45, rap: 1.0, ap: 0.9, crit: 28, hit: 30, haste: 24, exp: 14, int: 0.85, sta: 0.45, str: 0.35, rdps: 17.0, dps: 3.2 },
    },
    {
      id: 'marksmanship', name: 'Marksmanship', role: 'Ranged DPS', roleKey: 'ranged', treeIdx: 1,
      weaponStyle: 'ranged_2h', slowWeapon: true, hitCap: 8, expCap: 0, armorPref: 'Mail',
      metaNote: 'Precision sniper featuring Aimed Shot, Trueshot Aura (16pt), Careful Aim (Intellect scaling), and Sniper Shot (31pt). Slow hard-hitting ranged weapons + Agility, Hit, and Crit shine.',
      weights: { agi: 2.5, rap: 1.05, ap: 0.85, crit: 30, hit: 32, haste: 20, int: 1.1, sta: 0.4, str: 0.3, rdps: 19.0, dps: 2.8 },
    },
    {
      id: 'survival', name: 'Survival', role: 'Melee / Weave DPS', roleKey: 'ranged', treeIdx: 2,
      weaponStyle: 'ranged_2h', slowWeapon: true, hitCap: 8, expCap: 6.5, armorPref: 'Mail',
      metaNote: 'S-Tier Phase 1 melee-weaving powerhouse with Counterattack (16pt), Lightning Reflexes (+15% Agi), and Lacerating Strikes (31pt). Both melee 2H/DW and ranged weapon DPS matter!',
      weights: { agi: 2.65, str: 0.85, ap: 1.0, rap: 0.9, crit: 31, hit: 30, exp: 26, haste: 22, int: 0.8, sta: 0.5, rdps: 13.5, dps: 12.0 },
    },
  ],
  // ROGUE
  rogue: [
    {
      id: 'assassination', name: 'Assassination', role: 'Melee DPS', roleKey: 'melee', treeIdx: 0,
      weaponStyle: 'dw_dagger', slowWeapon: false, hitCap: 8, expCap: 6.5, armorPref: 'Leather',
      metaNote: 'Poison & dagger assassin with Cold Blood (16pt), Mutilate (21pt), and Venom. Poisons now scale with Attack Power and can crit! Prefers dual Daggers, Expertise, Agility, AP, Crit, Hit.',
      weights: { agi: 2.25, ap: 1.15, str: 1.1, crit: 30, hit: 22, exp: 34, haste: 22, sta: 0.4, dps: 12.5 },
    },
    {
      id: 'combat', name: 'Combat', role: 'Melee DPS', roleKey: 'melee', treeIdx: 1,
      weaponStyle: 'dw_sword', slowWeapon: true, hitCap: 8, expCap: 6.5, armorPref: 'Leather',
      metaNote: 'Relentless sword/mace/fist brawler with Flawless Execution (16pt), Blade Flurry, and Adrenaline Rush. Off-hand weapon matters more for Shank; stack Expertise, Agility, Hit, Haste, AP.',
      weights: { agi: 2.2, ap: 1.18, str: 1.15, crit: 25, hit: 24, exp: 35, haste: 25, sta: 0.4, dps: 14.5 },
    },
    {
      id: 'subtlety', name: 'Subtlety', role: 'Melee DPS', roleKey: 'melee', treeIdx: 2,
      weaponStyle: 'dw_dagger', slowWeapon: false, hitCap: 8, expCap: 6.5, armorPref: 'Leather',
      metaNote: 'S-Tier Phase 1 raid leader with Hemorrhage, Premeditation, and Death Mark (31pt finisher). Rupture & poisons crit; daggers + Expertise, Agility, Haste, and Attack Power dominate.',
      weights: { agi: 2.35, ap: 1.15, str: 1.05, crit: 26, hit: 23, exp: 34, haste: 26, sta: 0.4, dps: 13.5 },
    },
  ],
  // PRIEST
  priest: [
    {
      id: 'discipline', name: 'Discipline', role: 'Healer', roleKey: 'healer', treeIdx: 0,
      weaponStyle: 'caster', slowWeapon: false, hitCap: 0, expCap: 0, armorPref: 'Cloth',
      metaNote: 'Shield & burst healer armed with Soul Warding (16pt), Penance (21pt), and Power Infusion (31pt). Prioritizes Healing/Spell Power, Intellect, MP5, and Spirit before Crit.',
      weights: { heal: 1.75, sp: 1.65, int: 2.0, mp5: 4.8, spi: 1.6, crit: 16, sta: 0.5 },
    },
    {
      id: 'holy', name: 'Holy', role: 'Healer', roleKey: 'healer', treeIdx: 1,
      weaponStyle: 'caster', slowWeapon: false, hitCap: 0, expCap: 0, armorPref: 'Cloth',
      metaNote: 'Top raid throughput healer with Holy Binding (16pt), Renew crits, and Prayer of Mending (31pt). Loves Healing/Spell Power, Spirit (Spiritual Guidance!), MP5, Intellect, and Crit.',
      weights: { heal: 1.8, sp: 1.7, spi: 1.95, int: 1.85, mp5: 4.5, crit: 18, sta: 0.5 },
    },
    {
      id: 'shadow', name: 'Shadow', role: 'Caster DPS', roleKey: 'caster', treeIdx: 2,
      weaponStyle: 'caster', slowWeapon: false, hitCap: 17, expCap: 0, armorPref: 'Cloth', school: 'ssp',
      metaNote: 'Sustained dark caster with Vampiric Embrace (16pt), critting DoTs, and Shadowform. Hit to 17% (incl. Shadow Focus), then Spell/Shadow Power, Crit, Haste, and Intellect.',
      weights: { sp: 2.0, sd: 2.0, ssp: 2.0, hit: 28, crit: 22, haste: 19, int: 1.1, spi: 0.65, mp5: 2.0, sta: 0.5 },
    },
  ],
  // SHAMAN
  shaman: [
    {
      id: 'elemental', name: 'Elemental', role: 'Caster DPS', roleKey: 'caster', treeIdx: 0,
      weaponStyle: '1h_shield', slowWeapon: false, hitCap: 17, expCap: 0, armorPref: 'Mail', school: 'nsp',
      metaNote: 'Storm caster with Call of Thunder (+5% Lightning crit), Lightning Overload (up to 30% proc!), and Lightning Mastery. Prioritize Spell Hit (incl. 6% Precision), Spell/Nature Power, Haste, Crit.',
      weights: { sp: 2.0, sd: 2.0, nsp: 1.85, fsp: 0.6, hit: 26, crit: 18, haste: 22, int: 1.25, mp5: 2.2, sta: 0.55, arm: 0.02 },
    },
    {
      id: 'enhancement', name: 'Enhancement', role: 'Melee DPS', roleKey: 'melee', treeIdx: 1,
      weaponStyle: '2h', slowWeapon: true, hitCap: 8, expCap: 6.5, armorPref: 'Mail',
      metaNote: '2H melee-spell hybrid (Shamans cannot dual-wield in Forever!) with 6s CD Stormstrike, Maelstrom Weapon, and Mental Dexterity (Int→AP). Stack Strength, Hit, Expertise, Crit, Intellect, Slow 2H!',
      weights: { str: 2.2, int: 1.15, agi: 1.55, ap: 1.0, sp: 1.1, sd: 1.05, hit: 34, exp: 34, crit: 32, haste: 22, sta: 0.65, dps: 15.5, arm: 0.04 },
    },
    {
      id: 'restoration', name: 'Restoration', role: 'Healer', roleKey: 'healer', treeIdx: 2,
      weaponStyle: '1h_shield', slowWeapon: false, hitCap: 0, expCap: 0, armorPref: 'Mail',
      metaNote: 'Chain Heal & HoT anchor with Mana Tide Totem (16pt) and critting Riptide (31pt). Prioritizes Healing/Spell Power, MP5, Spirit, Intellect, and Crit for Water Shield procs.',
      weights: { heal: 1.8, sp: 1.7, mp5: 4.8, spi: 1.75, int: 1.85, crit: 20, sta: 0.55, arm: 0.02 },
    },
  ],
  // MAGE
  mage: [
    {
      id: 'arcane', name: 'Arcane', role: 'Caster DPS', roleKey: 'caster', treeIdx: 0,
      weaponStyle: 'caster', slowWeapon: false, hitCap: 17, expCap: 0, armorPref: 'Cloth', school: 'asp',
      metaNote: 'High-intellect burst caster with Arcane Blast (each stack converts 12% Intellect to Spell Power!), Missile Barrage, and Arcane Power. Intellect scales almost as strongly as Spell Power!',
      weights: { sp: 2.0, sd: 2.0, asp: 1.85, int: 1.95, hit: 26, crit: 18, haste: 18, spi: 0.75, mp5: 2.4, sta: 0.45 },
    },
    {
      id: 'fire', name: 'Fire', role: 'Caster DPS', roleKey: 'caster', treeIdx: 1,
      weaponStyle: 'caster', slowWeapon: false, hitCap: 17, expCap: 0, armorPref: 'Cloth', school: 'fsp',
      metaNote: 'Ignite & Combustion crit engine with Heating Up (16pt). Unified Crit & Hit on gear plus Fire Spell Damage fuel massive rolling Ignites.',
      weights: { sp: 2.0, sd: 2.0, fsp: 1.95, hit: 26, crit: 24, haste: 17, int: 1.2, mp5: 1.8, sta: 0.45 },
    },
    {
      id: 'frost', name: 'Frost', role: 'Caster DPS', roleKey: 'caster', treeIdx: 2,
      weaponStyle: 'caster', slowWeapon: false, hitCap: 17, expCap: 0, armorPref: 'Cloth', school: 'frsp',
      metaNote: 'Control & dungeon king with Ice Lance (11pt), Ice Block (16pt), and Ice Barrier (+15% Frost damage!). Prioritize Hit to cap, Spell/Frost Power, Haste, Crit, and Intellect.',
      weights: { sp: 2.0, sd: 2.0, frsp: 1.95, hit: 26, haste: 22, crit: 19, int: 1.25, mp5: 1.6, sta: 0.5 },
    },
  ],
  // WARLOCK
  warlock: [
    {
      id: 'affliction', name: 'Affliction', role: 'Caster DPS', roleKey: 'caster', treeIdx: 0,
      weaponStyle: 'caster', slowWeapon: false, hitCap: 17, expCap: 0, armorPref: 'Cloth', school: 'ssp',
      metaNote: 'Multi-DoT specialist with critting DoTs, Life Tap scaling with Spirit, and Wrack (31pt). Suppression grants up to 10% Affliction hit; stack Spell/Shadow Power, Hit, Haste, Crit, Spirit/Stamina.',
      weights: { sp: 2.05, sd: 2.05, ssp: 1.95, hit: 24, haste: 22, crit: 19, int: 1.0, spi: 0.9, sta: 0.85 },
    },
    {
      id: 'demonology', name: 'Demonology', role: 'Caster DPS', roleKey: 'caster', treeIdx: 1,
      weaponStyle: 'caster', slowWeapon: false, hitCap: 17, expCap: 0, armorPref: 'Cloth', school: 'ssp',
      metaNote: 'Raid-buffing summoner powered by Demonic Pact (31pt) and Fel Domination (16pt). Stack Hit to cap, Spell Power, Haste, Crit, Stamina, and Intellect.',
      weights: { sp: 2.05, sd: 2.05, ssp: 1.5, fsp: 1.2, hit: 26, haste: 21, crit: 20, sta: 1.05, int: 1.15, spi: 0.7 },
    },
    {
      id: 'destruction', name: 'Destruction', role: 'Caster DPS', roleKey: 'caster', treeIdx: 2,
      weaponStyle: 'caster', slowWeapon: false, hitCap: 17, expCap: 0, armorPref: 'Cloth', school: 'fsp',
      metaNote: 'Explosive nuker with Conflagrate (16pt), Shadow and Flame (+20%), and Incinerate (31pt). Loves Hit to cap, Spell Power (Fire + Shadow), Crit, Haste, and Intellect.',
      weights: { sp: 2.05, sd: 2.05, fsp: 1.8, ssp: 1.5, hit: 27, crit: 23, haste: 21, int: 1.15, sta: 0.65, spi: 0.5 },
    },
  ],
  // DRUID
  druid: [
    {
      id: 'balance', name: 'Balance', role: 'Caster DPS', roleKey: 'caster', treeIdx: 0,
      weaponStyle: 'caster', slowWeapon: false, hitCap: 17, expCap: 0, armorPref: 'Leather', school: 'nsp',
      metaNote: 'Moonkin caster with Insect Swarm (16pt), Starfire (+40% launch buff), and Nature\'s Grace crit haste. Prioritize Hit to cap, Spell Power (Nature/Arcane), Haste, Crit, and Intellect.',
      weights: { sp: 2.05, sd: 2.05, nsp: 1.6, asp: 1.6, hit: 26, crit: 21, haste: 21, int: 1.3, spi: 0.7, mp5: 2.0, sta: 0.5 },
    },
    {
      id: 'feral_cat', name: 'Feral (Cat DPS)', role: 'Melee DPS', roleKey: 'melee', treeIdx: 1,
      weaponStyle: '2h_feral', slowWeapon: false, hitCap: 8, expCap: 6.5, armorPref: 'Leather',
      metaNote: 'Fast Shred (200% weapon dmg!) & bleed DPS with Blood Frenzy (crits grant combo points) and Shifting Power (31pt). Feral AP weapons + Agility, Strength, Crit, Hit, and Expertise rule.',
      weights: { agi: 2.45, str: 2.35, ap: 1.05, fap: 1.05, crit: 28, hit: 24, exp: 26, haste: 18, sta: 0.55, dps: 7.5 },
    },
    {
      id: 'feral_bear', name: 'Feral (Bear Tank)', role: 'Tank', roleKey: 'tank', treeIdx: 1,
      weaponStyle: '2h_feral', slowWeapon: false, hitCap: 8, expCap: 6.5, armorPref: 'Leather',
      metaNote: 'Massive health & armor sponge with Lacerate, Blood Frenzy (5 Rage per crit), and Primal Bite (31pt). Prioritize Bonus Armor, Stamina, Defense, Dodge, Expertise, Hit, and Agility.',
      weights: { sta: 3.5, arm: 0.32, agi: 2.1, str: 1.7, def: 4.5, dodge: 26, hit: 24, exp: 30, crit: 18, ap: 0.75, fap: 0.85, dps: 5.5 },
    },
    {
      id: 'restoration', name: 'Restoration', role: 'Healer', roleKey: 'healer', treeIdx: 2,
      weaponStyle: 'caster', slowWeapon: false, hitCap: 0, expCap: 0, armorPref: 'Leather',
      metaNote: 'Top Phase 1 raid healer with Swiftmend (16pt), Bloom (100% Spirit heal on HoT expiry!), critting Rejuvenation/Regrowth, and Wild Growth (31pt). Stack Healing/SP, Spirit, Crit, Intellect, MP5.',
      weights: { heal: 1.8, sp: 1.7, spi: 2.15, crit: 22, int: 1.8, mp5: 4.2, sta: 0.5 },
    },
  ],
};

export function getSpec(classId, specId) {
  return (SPECS[classId] || []).find((s) => s.id === specId) || SPECS[classId]?.[0];
}

export function getRacesForClass(classId) {
  return RACE_ORDER
    .map((rid) => RACES[rid])
    .filter((r) => r.classes.includes(classId));
}

export const LEVEL_MILESTONES = [
  { lvl: 15, label: '15 · Early Dungeons (RFC / Hall of Thanes / Deadmines)' },
  { lvl: 25, label: '25 · Mid-Low (SFK / Stockade / BFD / Wetlands)' },
  { lvl: 35, label: '35 · Dalaran / Scarlet Monastery / Drowned City' },
  { lvl: 40, label: '40 · Mail & Plate Unlock · Dual Spec · Krol\'dok' },
  { lvl: 50, label: '50 · Maraudon / Alcaz Prison / Sunken Temple' },
  { lvl: 60, label: '60 · Endgame Pre-BiS, Reals & Phase 1 Raids' },
];

export const FOREVER_SYSTEMS_GUIDE = [
  {
    title: 'Unified Hit & Crit Stats',
    body: 'In WoW: Forever, Hit Chance and Critical Strike Chance on gear each apply simultaneously to melee, ranged, spells, poisons, and traps—expressed as flat percentages (no ratings). Raid boss targets remain 8% melee/ranged special hit, 17% spell hit, and 27% dual-wield white hit.',
  },
  {
    title: 'New Stat: Expertise & No Weapon-Skill Racials',
    body: 'Human Sword and Orc Axe weapon specializations are permanently removed. Instead, Expertise reduces enemy Dodge and Parry chance (6.5% boss cap from behind; pets also inherit Expertise).',
  },
  {
    title: '3:1 Healing-to-Spell-Damage & Critting HoTs/DoTs',
    body: 'Every +Healing item automatically includes ~1/3 its value as Spell Damage so healers can solo comfortably. Periodic HoTs (Rejuvenation, Renew, Wild Growth, Riptide) and DoTs can now critically strike.',
  },
  {
    title: 'Four Gold-Medal Talent Milestones (11 / 16 / 21 / 31)',
    body: 'All 27 seven-row trees retain 51 points (levels 10–60) with a brand-new defining 1-point talent at 16 points, baseline group buffs (BoK, Imp Battle Shout, Divine Spirit, Imp MotW), and Dual Spec at level 40.',
  },
  {
    title: '29 Dungeons, Undermine Reals & Phase 1 Raids',
    body: 'Launch features 9 brand-new dungeons (Hall of Thanes through Shaper\'s Terrace), deterministic Tarnished Undermine Real dungeon currency at Pix Xizzix (Booty Bay), and three Phase 1 raids: The Barrow Deeps (10p), Hyjal Summit (20p), and Onyxia\'s Lair (40p).',
  },
  {
    title: 'New Races & Class Combos',
    body: 'Play the new Skyborne Elves (High Order Alliance with Mage; Windshaper Horde with Shaman) plus six new classic combinations: Dwarf Shaman, Undead Paladin, Orc Mage, Gnome Priest, Human Hunter, and Troll Warlock.',
  },
];
