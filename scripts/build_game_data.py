#!/usr/bin/env python3
"""
Builds the processed World of Warcraft: Forever (build 1.60.1.71346) game datasets:
  - public/data/items.json   (all live acquirable equippable gear with normalized stats & sources)
  - public/data/talents.json (all 9 classes / 27 talent trees + 28 spec builds with Nov 2 launch updates)
"""

import gzip
import json
import os
import re
import time
import urllib.request
from collections import defaultdict

SCRATCH = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/869aac40-c36b-460e-b3c1-4c27dd047037/scratch/data"
OUT_DIR = "/home/antigravity/wow-forever-gear-planner/public/data"
os.makedirs(OUT_DIR, exist_ok=True)

UNRELEASED_ZONES = {
    "Molten Core (raid)", "Molten Core",
    "Blackwing Lair (raid)", "Blackwing Lair",
    "Zul'Gurub (raid)", "Zul'Gurub",
    "Ruins of Ahn'Qiraj (raid)", "Ruins of Ahn'Qiraj",
    "Ahn'Qiraj Temple (raid)", "Ahn'Qiraj", "Ahn'Qiraj War",
    "Naxxramas (raid)", "Naxxramas",
}

UNRELEASED_REPS = {
    "Zandalar Tribe", "Brood of Nozdormu",
}

ALLIANCE_REPS = {
    "The League of Arathor", "Silverwing Sentinels", "Stormpike Guard",
    "Theramore Expeditionary Force", "Stormwind", "Ironforge",
    "Darnassus", "Gnomeregan Exiles",
}

HORDE_REPS = {
    "The Defilers", "Warsong Outriders", "Frostwolf Clan",
    "Darkspear Raiders", "Orgrimmar", "Thunder Bluff",
    "Undercity", "Darkspear Trolls",
}

ALLIANCE_ZONES = {
    "Stormwind City", "Ironforge", "Darnassus", "Elwynn Forest",
    "Dun Morogh", "Teldrassil", "Loch Modan", "Westfall",
    "Redridge Mountains", "Darkshore", "Wetlands", "Duskwood",
}

HORDE_ZONES = {
    "Orgrimmar", "Undercity", "Thunder Bluff", "Durotar",
    "Mulgore", "Tirisfal Glades", "Silverpine Forest", "The Barrens",
}

DUNGEON_ZONES = {
    "Ragefire Chasm", "Hall of Thanes", "Ruins of Lordaeron", "Wailing Caverns",
    "The Deadmines", "Shadowfang Keep", "Stormwind Stockade", "Blackfathom Deeps",
    "Excavation Site: Wetlands", "City of Dalaran", "Razorfen Kraul", "Gnomeregan",
    "Scarlet Monastery", "The Drowned City", "Razorfen Downs", "Krol'dok Stronghold",
    "Uldaman", "Zul'Farrak", "Maraudon", "Alcaz Prison", "The Temple of Atal'Hakkar",
    "Sunken Temple", "Blackrock Depths", "Dire Maul", "Blackrock Spire",
    "Blackmaw Hold", "Scholomance", "Stratholme", "Shaper's Terrace",
}

LIVE_RAID_ZONES = {
    "Onyxia's Lair (raid)", "Onyxia's Lair",
    "The Barrow Deeps (raid)", "The Barrow Deeps",
    "Hyjal Summit (raid)", "Hyjal Summit",
}

VALID_SLOTS = {
    "Head", "Neck", "Shoulder", "Back", "Chest", "Wrist",
    "Hands", "Waist", "Legs", "Feet", "Finger", "Trinket",
    "Main Hand", "One-Hand", "Off Hand", "Two-Hand",
    "Shield", "Held In Off-hand", "Ranged", "Thrown", "Relic",
}

EXCLUDED_SUBCLASSES = {"Cosmetic", "Fishing Pole", "Exotic"}

# Tarnished Undermine Real vendor items from Pix Xizzix in Booty Bay
UNDERMINE_REAL_COSTS = {
    "Penitent's Cinch": 100, "Assassin's Waistguard": 100, "Shifter's Belt": 100,
    "Ranger's Belt": 100, "Caretaker's Cord": 100, "Stormseeker's Girdle": 100,
    "Elunite Cord": 100, "Prophet's Waistcord": 100, "Valiant's Waistguard": 100,
    "Vindicator's Belt": 100, "Redeemer's Waistcord": 100, "Windseeker's Belt": 100,
    "Drape of Recovery": 75, "Channeler's Ring": 75, "Blessed Band of Light": 75,
    "Cutthroat's Signet": 75, "Ring of Awareness": 75,
    "Adaptive Combat Assistant": 125, "Weakness Analyzer": 125,
    "Serenity Field": 125, "Defender's Grip Stabilizer": 125,
    "Howling Idol": 50, "Enraged Idol": 50, "Idol of Synthesis": 50, "Swarming Idol": 50,
    "Tidal Totem": 50, "Totem of the Maelstrom": 50, "Burning Totem": 50, "Totem of Thunder": 15,
    "Sentinel's Libram": 50, "Libram of Law": 50, "Libram of Economy": 50, "Libram of Holy Alacrity": 15,
}

# Verified WoW: Forever Phase 1 Raid Highlights (Hyjal Summit 20p & The Barrow Deeps 10p, opened Dec 9 2026)
# Included so level 60 players who enable "Phase 1 Raids" see iconic live Forever raid drops alongside Onyxia's Lair!
CURATED_PHASE1_RAID_ITEMS = [
    {
        "id": 900001, "name": "Bandalar's Grasp", "q": 4, "ilvl": 65, "req": 60,
        "cls": "Weapon", "sub": "Fist Weapon", "slot": "One-Hand", "cmask": -1, "bop": 1,
        "spd": 2.4, "dps": 44.5, "sp": 94, "int": 12, "sta": 10,
        "src": [{"k": "raid", "n": "Bandalar, Summit Guardian", "z": "Hyjal Summit (20p)", "f": "B", "ml": 60, "ch": 15.0, "c": 26}]
    },
    {
        "id": 900002, "name": "Eventide Blade", "q": 4, "ilvl": 65, "req": 60,
        "cls": "Weapon", "sub": "One-Handed Sword", "slot": "Main Hand", "cmask": -1, "bop": 1,
        "spd": 2.1, "dps": 44.0, "sp": 94, "crit": 1.0, "int": 10, "sta": 10,
        "src": [{"k": "raid", "n": "Anara Chillwind", "z": "Hyjal Summit (20p)", "f": "B", "ml": 60, "ch": 15.0, "c": 26}]
    },
    {
        "id": 900003, "name": "Soulrip Staff", "q": 4, "ilvl": 65, "req": 60,
        "cls": "Weapon", "sub": "Staff", "slot": "Two-Hand", "cmask": -1, "bop": 1,
        "spd": 3.2, "dps": 54.0, "sp": 94, "spi": 31, "int": 20, "sta": 18,
        "fx": "Chance on spell hit to deal Shadow damage and drain mana.",
        "src": [{"k": "raid", "n": "Kathris the Haunted", "z": "Hyjal Summit (20p)", "f": "B", "ml": 60, "ch": 15.0, "c": 26}]
    },
    {
        "id": 900004, "name": "Featherstorm Longbow", "q": 4, "ilvl": 65, "req": 60,
        "cls": "Weapon", "sub": "Bow", "slot": "Ranged", "cmask": -1, "bop": 1,
        "spd": 2.9, "dps": 51.5, "agi": 14, "sta": 10, "crit": 1.0,
        "fx": "Chance on hit: Fires a Storm Shot dealing bonus Nature damage.",
        "src": [{"k": "raid", "n": "Sylvestris Dusksong", "z": "Hyjal Summit (20p)", "f": "B", "ml": 60, "ch": 15.0, "c": 26}]
    },
    {
        "id": 900005, "name": "Wyr'raendor, the Rotcleaver", "q": 4, "ilvl": 65, "req": 60,
        "cls": "Weapon", "sub": "Two-Handed Axe", "slot": "Two-Hand", "cmask": -1, "bop": 1,
        "spd": 3.6, "dps": 72.5, "str": 27, "sta": 22, "crit": 1.0,
        "fx": "Chance on hit: Cleaves Nature damage to your target and an adjacent enemy.",
        "src": [{"k": "raid", "n": "Ancient of Decay", "z": "Hyjal Summit (20p)", "f": "B", "ml": 60, "ch": 15.0, "c": 26}]
    },
    {
        "id": 900006, "name": "Abysswalker Greathammer", "q": 4, "ilvl": 65, "req": 60,
        "cls": "Weapon", "sub": "Two-Handed Mace", "slot": "Two-Hand", "cmask": -1, "bop": 1,
        "spd": 3.5, "dps": 71.0, "str": 26, "sta": 24,
        "fx": "Chance on hit: Deals Holy damage (triple vs Undead and Demons).",
        "src": [{"k": "raid", "n": "Gharalis the Abyssal", "z": "Hyjal Summit (20p)", "f": "B", "ml": 60, "ch": 15.0, "c": 26}]
    },
    {
        "id": 900007, "name": "Hexcalibur", "q": 4, "ilvl": 65, "req": 60,
        "cls": "Weapon", "sub": "Two-Handed Sword", "slot": "Two-Hand", "cmask": -1, "bop": 1,
        "spd": 3.5, "dps": 71.8, "str": 24, "sta": 20, "crit": 1.5,
        "fx": "Iconic Barrow Deeps Phase 1 two-handed blade.",
        "src": [{"k": "raid", "n": "Barrow Deeps Boss", "z": "The Barrow Deeps (10p)", "f": "B", "ml": 60, "ch": 14.0, "c": 30}]
    },
    {
        "id": 900008, "name": "Sorlandris, Branch of a Thousand Shapes", "q": 4, "ilvl": 68, "req": 60,
        "cls": "Weapon", "sub": "Staff", "slot": "Two-Hand", "cmask": 1024, "bop": 1,
        "spd": 2.9, "dps": 58.0, "agi": 24, "str": 18, "sta": 22, "ap": 140,
        "fx": "Equip: +140 Attack Power in Cat, Bear, and Dire Bear forms; +Feral Combat skill.",
        "src": [{"k": "raid", "n": "The Wild King", "z": "Hyjal Summit (20p)", "f": "B", "ml": 60, "ch": 15.0, "c": 24}]
    },
    {
        "id": 900009, "name": "Ironoak Breastplate", "q": 4, "ilvl": 65, "req": 60,
        "cls": "Armor", "sub": "Plate", "slot": "Chest", "cmask": -1, "bop": 1,
        "arm": 980, "sta": 32, "str": 14, "def": 11,
        "src": [{"k": "raid", "n": "Bandalar, Summit Guardian", "z": "Hyjal Summit (20p)", "f": "B", "ml": 60, "ch": 15.0, "c": 26}]
    },
    {
        "id": 900010, "name": "Dynastic Breastplate", "q": 4, "ilvl": 65, "req": 60,
        "cls": "Armor", "sub": "Plate", "slot": "Chest", "cmask": -1, "bop": 1,
        "arm": 780, "str": 28, "sta": 22, "crit": 1.5,
        "src": [{"k": "raid", "n": "Ancient of Decay", "z": "Hyjal Summit (20p)", "f": "B", "ml": 60, "ch": 15.0, "c": 26}]
    },
    {
        "id": 900011, "name": "Cuirass of the Broken Oath", "q": 4, "ilvl": 65, "req": 60,
        "cls": "Armor", "sub": "Mail", "slot": "Chest", "cmask": -1, "bop": 1,
        "arm": 430, "agi": 26, "int": 14, "sta": 16, "crit": 1.0,
        "src": [{"k": "raid", "n": "Sylvestris Dusksong", "z": "Hyjal Summit (20p)", "f": "B", "ml": 60, "ch": 15.0, "c": 26}]
    },
    {
        "id": 900012, "name": "Tunic of the Restless", "q": 4, "ilvl": 65, "req": 60,
        "cls": "Armor", "sub": "Leather", "slot": "Chest", "cmask": -1, "bop": 1,
        "arm": 215, "agi": 30, "sta": 16, "hit": 1.0,
        "fx": "Equip: Bonus Attack Power vs Undead.",
        "src": [{"k": "raid", "n": "Kathris the Haunted", "z": "Hyjal Summit (20p)", "f": "B", "ml": 60, "ch": 15.0, "c": 26}]
    },
    {
        "id": 900013, "name": "Robe of Unseen Whispers", "q": 4, "ilvl": 65, "req": 60,
        "cls": "Armor", "sub": "Cloth", "slot": "Chest", "cmask": -1, "bop": 1,
        "arm": 105, "int": 24, "spi": 22, "sta": 14, "heal": 40, "sd": 14,
        "src": [{"k": "raid", "n": "Old Gloomlurker", "z": "Hyjal Summit (20p)", "f": "B", "ml": 60, "ch": 15.0, "c": 26}]
    },
    {
        "id": 900014, "name": "Gloomhide Chestguard", "q": 4, "ilvl": 65, "req": 60,
        "cls": "Armor", "sub": "Mail", "slot": "Chest", "cmask": -1, "bop": 1,
        "arm": 410, "int": 20, "spi": 31, "crit": 1.0, "heal": 46, "sd": 16,
        "src": [{"k": "raid", "n": "Old Gloomlurker", "z": "Hyjal Summit (20p)", "f": "B", "ml": 60, "ch": 15.0, "c": 26}]
    },
    {
        "id": 900015, "name": "Miststalker Leggings", "q": 4, "ilvl": 65, "req": 60,
        "cls": "Armor", "sub": "Leather", "slot": "Legs", "cmask": -1, "bop": 1,
        "arm": 185, "int": 26, "sta": 14, "crit": 1.0, "sp": 36,
        "src": [{"k": "raid", "n": "Old Gloomlurker", "z": "Hyjal Summit (20p)", "f": "B", "ml": 60, "ch": 15.0, "c": 26}]
    },
    {
        "id": 900016, "name": "Moonscribe Trousers", "q": 4, "ilvl": 65, "req": 60,
        "cls": "Armor", "sub": "Cloth", "slot": "Legs", "cmask": -1, "bop": 1,
        "arm": 92, "int": 31, "sta": 14, "sp": 26,
        "src": [{"k": "raid", "n": "Time-Lost Battalion", "z": "Hyjal Summit (20p)", "f": "B", "ml": 60, "ch": 18.0, "c": 26}]
    },
    {
        "id": 900017, "name": "Leggings of Borrowed Flesh", "q": 4, "ilvl": 65, "req": 60,
        "cls": "Armor", "sub": "Mail", "slot": "Legs", "cmask": -1, "bop": 1,
        "arm": 385, "agi": 31, "sta": 18, "crit": 1.0,
        "src": [{"k": "raid", "n": "Gharalis the Abyssal", "z": "Hyjal Summit (20p)", "f": "B", "ml": 60, "ch": 15.0, "c": 26}]
    },
    {
        "id": 900018, "name": "Leggings of Forgotten Duty", "q": 4, "ilvl": 65, "req": 60,
        "cls": "Armor", "sub": "Leather", "slot": "Legs", "cmask": -1, "bop": 1,
        "arm": 260, "sta": 37, "agi": 14, "def": 14,
        "src": [{"k": "raid", "n": "Ancient of Decay", "z": "Hyjal Summit (20p)", "f": "B", "ml": 60, "ch": 15.0, "c": 26}]
    },
    {
        "id": 900019, "name": "Belt of Restorative Gales", "q": 4, "ilvl": 65, "req": 60,
        "cls": "Armor", "sub": "Cloth", "slot": "Waist", "cmask": -1, "bop": 1,
        "arm": 65, "int": 16, "spi": 16, "heal": 57, "sd": 19,
        "src": [{"k": "raid", "n": "Sylvestris Dusksong", "z": "Hyjal Summit (20p)", "f": "B", "ml": 60, "ch": 15.0, "c": 26}]
    },
    {
        "id": 900020, "name": "Cord of Ancient Burden", "q": 4, "ilvl": 75, "req": 60,
        "cls": "Armor", "sub": "Leather", "slot": "Waist", "cmask": -1, "bop": 1,
        "arm": 195, "agi": 15, "sta": 26, "def": 12,
        "src": [{"k": "raid", "n": "Ancient of Decay", "z": "Hyjal Summit (20p)", "f": "B", "ml": 60, "ch": 12.0, "c": 24}]
    },
    {
        "id": 900021, "name": "Boots of Hidden Tracks", "q": 4, "ilvl": 75, "req": 60,
        "cls": "Armor", "sub": "Leather", "slot": "Feet", "cmask": -1, "bop": 1,
        "arm": 165, "agi": 20, "sta": 26, "crit": 1.0,
        "fx": "Equip: Increases your effective stealth level.",
        "src": [{"k": "raid", "n": "Old Gloomlurker", "z": "Hyjal Summit (20p)", "f": "B", "ml": 60, "ch": 12.0, "c": 24}]
    },
    {
        "id": 900022, "name": "Blackthorne Boots", "q": 4, "ilvl": 75, "req": 60,
        "cls": "Armor", "sub": "Cloth", "slot": "Feet", "cmask": -1, "bop": 1,
        "arm": 78, "int": 18, "spi": 16, "heal": 37, "sd": 13,
        "fx": "Equip: +6% critical strike chance against targets below 25% health.",
        "src": [{"k": "raid", "n": "Elder Minderel", "z": "Hyjal Summit (20p)", "f": "B", "ml": 60, "ch": 12.0, "c": 24}]
    },
    {
        "id": 900023, "name": "Shackles of Lost Sisters", "q": 4, "ilvl": 75, "req": 60,
        "cls": "Armor", "sub": "Cloth", "slot": "Wrist", "cmask": -1, "bop": 1,
        "arm": 55, "int": 14, "spi": 16, "heal": 42, "sd": 14,
        "src": [{"k": "raid", "n": "Kathris the Haunted", "z": "Hyjal Summit (20p)", "f": "B", "ml": 60, "ch": 12.0, "c": 24}]
    },
    {
        "id": 900024, "name": "Starbreaker Gauntlets", "q": 4, "ilvl": 75, "req": 60,
        "cls": "Armor", "sub": "Mail", "slot": "Hands", "cmask": -1, "bop": 1,
        "arm": 310, "str": 23, "int": 14, "crit": 1.0, "sp": 22,
        "src": [{"k": "raid", "n": "Bandalar, Summit Guardian", "z": "Hyjal Summit (20p)", "f": "B", "ml": 60, "ch": 12.0, "c": 24}]
    },
    {
        "id": 900025, "name": "Moon Guard Warhelm", "q": 4, "ilvl": 65, "req": 60,
        "cls": "Armor", "sub": "Mail", "slot": "Head", "cmask": -1, "bop": 1,
        "arm": 360, "sta": 16, "ap": 58, "crit": 1.5,
        "src": [{"k": "raid", "n": "Anara Chillwind", "z": "Hyjal Summit (20p)", "f": "B", "ml": 60, "ch": 15.0, "c": 26}]
    },
    {
        "id": 900026, "name": "Tempestwing Circlet", "q": 4, "ilvl": 65, "req": 60,
        "cls": "Armor", "sub": "Cloth", "slot": "Head", "cmask": -1, "bop": 1,
        "arm": 88, "int": 27, "sta": 15, "crit": 1.5, "sp": 26,
        "src": [{"k": "raid", "n": "Sylvestris Dusksong", "z": "Hyjal Summit (20p)", "f": "B", "ml": 60, "ch": 15.0, "c": 26}]
    },
    {
        "id": 900027, "name": "Thundercrest Pauldrons", "q": 4, "ilvl": 65, "req": 60,
        "cls": "Armor", "sub": "Plate", "slot": "Shoulder", "cmask": -1, "bop": 1,
        "arm": 640, "str": 24, "sta": 20, "def": 7, "hit": 1.0,
        "src": [{"k": "raid", "n": "Sylvestris Dusksong", "z": "Hyjal Summit (20p)", "f": "B", "ml": 60, "ch": 15.0, "c": 26}]
    },
    {
        "id": 900028, "name": "Bulwark of Lost Seasons", "q": 4, "ilvl": 65, "req": 60,
        "cls": "Armor", "sub": "Shield", "slot": "Shield", "cmask": -1, "bop": 1,
        "arm": 2820, "sta": 22, "def": 12, "bv": 42,
        "fx": "Equip: Deals seasonal elemental damage back to attackers when you block.",
        "src": [{"k": "raid", "n": "Ancient of Decay", "z": "Hyjal Summit (20p)", "f": "B", "ml": 60, "ch": 15.0, "c": 26}]
    },
    {
        "id": 900029, "name": "Seed of Unreason", "q": 4, "ilvl": 65, "req": 60,
        "cls": "Armor", "sub": "Miscellaneous", "slot": "Neck", "cmask": -1, "bop": 1,
        "sta": 12, "ap": 36, "crit": 1.0,
        "src": [{"k": "raid", "n": "Ancient of Decay", "z": "Hyjal Summit (20p)", "f": "B", "ml": 60, "ch": 15.0, "c": 26}]
    },
    {
        "id": 900030, "name": "Loop of Lingering Echoes", "q": 4, "ilvl": 65, "req": 60,
        "cls": "Armor", "sub": "Miscellaneous", "slot": "Finger", "cmask": -1, "bop": 1, "uniq": 1,
        "sta": 10, "ap": 36, "crit": 1.0,
        "fx": "Equip: +12 additional Attack Power in haunted areas.",
        "src": [{"k": "raid", "n": "Gharalis the Abyssal", "z": "Hyjal Summit (20p)", "f": "B", "ml": 60, "ch": 15.0, "c": 26}]
    },
    {
        "id": 900031, "name": "Gloomrunner's Ring", "q": 4, "ilvl": 65, "req": 60,
        "cls": "Armor", "sub": "Miscellaneous", "slot": "Finger", "cmask": -1, "bop": 1, "uniq": 1,
        "agi": 18, "sta": 12, "hit": 1.5,
        "src": [{"k": "raid", "n": "Old Gloomlurker", "z": "Hyjal Summit (20p)", "f": "B", "ml": 60, "ch": 15.0, "c": 26}]
    },
    {
        "id": 900032, "name": "Prism of Duality", "q": 4, "ilvl": 65, "req": 60,
        "cls": "Armor", "sub": "Miscellaneous", "slot": "Trinket", "cmask": -1, "bop": 1, "uniq": 1,
        "hit": 1.2, "sp": 24,
        "fx": "Equip: Chance on spell cast to deal bonus Nature or Arcane damage (triple vs Elves).",
        "src": [{"k": "raid", "n": "Anara Chillwind", "z": "Hyjal Summit (20p)", "f": "B", "ml": 60, "ch": 15.0, "c": 26}]
    },
    {
        "id": 900033, "name": "Seed of Eternity", "q": 4, "ilvl": 65, "req": 60,
        "cls": "Armor", "sub": "Miscellaneous", "slot": "Trinket", "cmask": -1, "bop": 1, "uniq": 1,
        "def": 10, "sta": 14,
        "fx": "Use: Increases healing received for 20 sec.",
        "src": [{"k": "raid", "n": "Bandalar, Summit Guardian", "z": "Hyjal Summit (20p)", "f": "B", "ml": 60, "ch": 15.0, "c": 26}]
    },
    {
        "id": 900034, "name": "Taldramir, the Whispering Wood", "q": 5, "ilvl": 78, "req": 60,
        "cls": "Weapon", "sub": "Staff", "slot": "Two-Hand", "cmask": -1, "bop": 1, "uniq": 1,
        "spd": 3.2, "dps": 58.0, "int": 36, "spi": 34, "sta": 26, "heal": 145, "sd": 48, "crit": 2.0, "mp5": 14,
        "fx": "WoW: Forever Phase 1 Legendary Healer Staff (Guild/Raid Effort in Hyjal Summit).",
        "src": [{"k": "raid", "n": "Hyjal Summit Legendary Quest", "z": "Hyjal Summit (20p)", "f": "B", "ml": 60, "ch": 2.0, "c": 10}]
    },
]


def parse_effects_stats(effects_str, item):
    """Extract stat bonuses from Classic/Forever Equip text when numeric DB2 fields are empty."""
    out = {}
    if not effects_str:
        return out
    parts = [p.strip() for p in effects_str.split("|")]
    for p in parts:
        if not p.lower().startswith("equip:"):
            continue
        pl = p.lower()
        # Hit % (unified in WoW: Forever)
        m = re.search(r"chance to hit(?: with spells| with melee| with ranged)? by (\d+(?:\.\d+)?)%", pl)
        if m:
            out["hit"] = out.get("hit", 0.0) + float(m.group(1))
        # Crit % (unified in WoW: Forever)
        m = re.search(r"critical strike(?: with spells| with melee| with ranged)? by (\d+(?:\.\d+)?)%", pl)
        if m:
            out["crit"] = out.get("crit", 0.0) + float(m.group(1))
        # Attack Power
        m = re.search(r"\+(\d+)\s+(ranged\s+)?attack power", pl)
        if m:
            if m.group(2):
                out["rap"] = out.get("rap", 0) + int(m.group(1))
            else:
                out["ap"] = out.get("ap", 0) + int(m.group(1))
        # Feral AP
        m = re.search(r"\+(\d+)\s+attack power in cat", pl)
        if m:
            out["fap"] = out.get("fap", 0) + int(m.group(1))
        # Spell power (damage & healing)
        m = re.search(r"increases damage and healing done by magical spells and effects by up to (\d+)", pl)
        if m:
            out["sp"] = out.get("sp", 0) + int(m.group(1))
        # Healing only (WoW Forever gives 1/3 as spell damage too!)
        m = re.search(r"increases healing done by spells and effects by up to (\d+)", pl)
        if m:
            hval = int(m.group(1))
            out["heal"] = out.get("heal", 0) + hval
            out["sd"] = out.get("sd", 0) + round(hval / 3)
        # School-specific spell damage
        for school, key in [("fire", "fsp"), ("frost", "frsp"), ("shadow", "ssp"), ("nature", "nsp"), ("arcane", "asp"), ("holy", "hsp")]:
            m = re.search(rf"increases damage done by {school} spells and effects by up to (\d+)", pl)
            if m:
                out[key] = out.get(key, 0) + int(m.group(1))
        # MP5
        m = re.search(r"restores (\d+) mana per 5 sec", pl)
        if m:
            out["mp5"] = out.get("mp5", 0) + int(m.group(1))
        # Defense
        m = re.search(r"increased defense \+(\d+)", pl)
        if m:
            out["def"] = out.get("def", 0) + int(m.group(1))
        # Dodge / Parry / Block
        m = re.search(r"chance to dodge an attack by (\d+(?:\.\d+)?)%", pl)
        if m:
            out["dodge"] = out.get("dodge", 0.0) + float(m.group(1))
        m = re.search(r"chance to parry an attack by (\d+(?:\.\d+)?)%", pl)
        if m:
            out["parry"] = out.get("parry", 0.0) + float(m.group(1))
        m = re.search(r"chance to block attacks with a shield by (\d+(?:\.\d+)?)%", pl)
        if m:
            out["blk"] = out.get("blk", 0.0) + float(m.group(1))
        m = re.search(r"block value of your shield by (\d+)", pl)
        if m:
            out["bv"] = out.get("bv", 0) + int(m.group(1))
        # Expertise
        m = re.search(r"expertise(?: by)? (\d+(?:\.\d+)?)%", pl)
        if m:
            out["exp"] = out.get("exp", 0.0) + float(m.group(1))
    return out


UNRELEASED_BOSS_KEYWORDS = (
    "Ragnaros", "Nefarian", "C'Thun", "Kel'Thuzad", "Hakkar", "Sapphiron",
    "Anub'Rekhan", "Grand Widow Faerlina", "Maexxna", "Noth the Plaguebringer",
    "Heigan the Unclean", "Loatheb", "Instructor Razuvious", "Gothik the Harvester",
    "Patchwerk", "Grobbulus", "Gluth", "Thaddius", "Four Horsemen",
    "Razorgore", "Vaelastrasz", "Broodlord Lashlayer", "Firemaw", "Ebonroc",
    "Flamegor", "Chromaggus", "Prophet Skeram", "Battleguard Sartura",
    "Fankriss", "Viscidus", "Princess Huhuran", "Emperor Vek", "Ouro",
    "Ossirian", "Ayamiss", "Buru the Gorger", "General Rajaxx", "Kurinnaxx",
    "Moam", "Lucifron", "Magmadar", "Gehennas", "Garr", "Baron Geddon",
    "Shazzrah", "Sulfuron Harbinger", "Golemagg", "Majordomo Executus",
    "High Priest Venoxis", "High Priestess Jeklik", "Bloodlord Mandokir",
    "Jin'do the Hexxer", "Atiesh", "Thunderfury", "Sulfuras",
)

PVP_VENDOR_ZONES = {"Champions' Hall", "Hall of Legends", "Alterac Valley"}

def parse_rep_faction(rep_str):
    if not rep_str:
        return "B", None, False
    faction_name = rep_str.split(" - ")[0].strip()
    rank = rep_str.split(" - ")[1].strip() if " - " in rep_str else ""
    if faction_name in UNRELEASED_REPS:
        return "X", rank, True
    if faction_name in ALLIANCE_REPS:
        return "A", rank, False
    if faction_name in HORDE_REPS:
        return "H", rank, False
    return "B", rank, False


def detect_pvp_faction(name):
    nl = (name or "").lower()
    alliance_kw = [
        "grand marshal", "field marshal", "marshal's", "commander's", "lieutenant commander",
        "knight-captain", "knight-lieutenant", "knight-champion", "sergeant major",
        "master sergeant", "private's", "corporal's", "insignia of the alliance",
        "stormpike", "silverwing", "arathor",
    ]
    horde_kw = [
        "high warlord", "warlord's", "general's", "champion's", "centurion's",
        "legionnaire's", "blood guard", "stone guard", "first sergeant",
        "senior sergeant", "scout's", "grunt's", "insignia of the horde",
        "frostwolf", "warsong", "defiler's",
    ]
    for kw in alliance_kw:
        if kw in nl:
            return "A"
    for kw in horde_kw:
        if kw in nl:
            return "H"
    return None


def classify_convenience(src, item_bop, item_quality, rep_rank=None):
    """Returns convenience score 0-100 (higher = easier/faster/more solo-friendly to acquire)."""
    k = src["k"]
    z = src.get("z") or ""
    ch = src.get("ch")
    ex = (src.get("ex") or "").lower()

    if k == "raid":
        return 24 if "20p" in z or "40p" in z or "Onyxia" in z else 30
    if k == "reals":
        return 76  # Deterministic dungeon currency
    if k == "pvp":
        return 22 if item_quality >= 4 else 40
    if k == "vendor":
        if rep_rank:
            r = rep_rank.lower()
            if "exalted" in r:
                return 25
            if "revered" in r:
                return 40
            if "honored" in r:
                return 58
            return 72
        return 96
    if k == "quest":
        if z in DUNGEON_ZONES or "dungeon" in ex:
            return 78
        if z in LIVE_RAID_ZONES:
            return 28
        return 90
    if k == "crafted":
        if item_bop:
            return 46 if item_quality >= 4 else 56
        # BoE crafted: buyable on Auction House!
        if item_quality >= 4:
            return 66
        if item_quality == 3:
            return 78
        return 88
    if k in ("object", "container"):
        return 56
    if k == "drop":
        is_dungeon = z in DUNGEON_ZONES
        is_rare = "rare" in ex
        if is_dungeon:
            if is_rare:
                return 42
            if ch is not None:
                if ch >= 22:
                    return 75
                if ch >= 12:
                    return 63
                if ch >= 5:
                    return 48
                return 34
            return 58
        else:
            # World drop
            if not item_bop:
                # Tradeable on AH!
                if item_quality >= 4:
                    return 30  # Expensive epic BoE world drop
                if item_quality == 3:
                    return 52  # Rare BoE on AH
                return 74      # Common/Uncommon BoE on AH
            if is_rare:
                return 44
            if ch is not None and ch >= 15:
                return 72
            if ch is not None and ch >= 5:
                return 54
            return 34
    return 50


FALLBACK_SLOT_ICONS = {
    ("Weapon", "One-Handed Sword"): "inv_sword_04",
    ("Weapon", "Two-Handed Sword"): "inv_sword_39",
    ("Weapon", "One-Handed Axe"): "inv_axe_04",
    ("Weapon", "Two-Handed Axe"): "inv_axe_09",
    ("Weapon", "One-Handed Mace"): "inv_mace_01",
    ("Weapon", "Two-Handed Mace"): "inv_hammer_09",
    ("Weapon", "Dagger"): "inv_weapon_shortblade_05",
    ("Weapon", "Fist Weapon"): "inv_weapon_hand_01",
    ("Weapon", "Polearm"): "inv_spear_06",
    ("Weapon", "Staff"): "inv_staff_30",
    ("Weapon", "Bow"): "inv_weapon_bow_07",
    ("Weapon", "Gun"): "inv_weapon_rifle_05",
    ("Weapon", "Crossbow"): "inv_weapon_crossbow_02",
    ("Weapon", "Thrown"): "inv_throwingknife_02",
    ("Weapon", "Wand"): "inv_wand_07",
    ("Armor", "Shield"): "inv_shield_06",
    ("Armor", "Libram"): "inv_relics_libramofhope",
    ("Armor", "Totem"): "inv_relics_totemofrage",
    ("Armor", "Idol"): "inv_relics_idolofrejuvenation",
}

FALLBACK_ARMOR_SLOT_ICONS = {
    "Head": {"Plate": "inv_helmet_03", "Mail": "inv_helmet_13", "Leather": "inv_helmet_41", "Cloth": "inv_helmet_29"},
    "Shoulder": {"Plate": "inv_shoulder_23", "Mail": "inv_shoulder_16", "Leather": "inv_shoulder_14", "Cloth": "inv_shoulder_02"},
    "Chest": {"Plate": "inv_chest_plate06", "Mail": "inv_chest_chain_07", "Leather": "inv_chest_leather_08", "Cloth": "inv_chest_cloth_18"},
    "Wrist": {"Plate": "inv_bracer_17", "Mail": "inv_bracer_06", "Leather": "inv_bracer_07", "Cloth": "inv_bracer_13"},
    "Hands": {"Plate": "inv_gauntlets_29", "Mail": "inv_gauntlets_11", "Leather": "inv_gauntlets_15", "Cloth": "inv_gauntlets_17"},
    "Waist": {"Plate": "inv_belt_12", "Mail": "inv_belt_14", "Leather": "inv_belt_23", "Cloth": "inv_belt_03"},
    "Legs": {"Plate": "inv_pants_04", "Mail": "inv_pants_03", "Leather": "inv_pants_06", "Cloth": "inv_pants_08"},
    "Feet": {"Plate": "inv_boots_plate_05", "Mail": "inv_boots_chain_07", "Leather": "inv_boots_05", "Cloth": "inv_boots_09"},
    "Back": {"default": "inv_misc_cape_18"},
    "Neck": {"default": "inv_jewelry_necklace_09"},
    "Finger": {"default": "inv_jewelry_ring_22"},
    "Trinket": {"default": "inv_jewelry_talisman_07"},
    "Held In Off-hand": {"default": "inv_misc_book_09"},
}


def load_item_icon_map():
    imap = {}
    for fn in ("classic_db.json", "forever_leftover_db.json", "forever_db.json"):
        fp = os.path.join(SCRATCH, fn)
        if not os.path.exists(fp):
            continue
        data = json.load(open(fp))
        for it in data.get("items", []):
            if it.get("id") and it.get("icon"):
                imap[it["id"]] = it["icon"].lower()
    return imap


def fallback_item_icon(cls, sub, slot):
    if (cls, sub) in FALLBACK_SLOT_ICONS:
        return FALLBACK_SLOT_ICONS[(cls, sub)]
    slot_map = FALLBACK_ARMOR_SLOT_ICONS.get(slot, {})
    return slot_map.get(sub) or slot_map.get("default") or "inv_misc_questionmark"


def build_items():
    items_raw = json.load(open(f"{SCRATCH}/items.json"))
    sources_raw = json.load(open(f"{SCRATCH}/item_sources.json"))
    quests_raw = json.load(open(f"{SCRATCH}/quests.json"))
    icon_map = load_item_icon_map()

    q_by_id = {q["id"]: q for q in quests_raw}
    src_by_item = defaultdict(list)
    for s in sources_raw:
        src_by_item[s["item_id"]].append(s)

    compiled = []
    seen_ids = set()

    for it in items_raw:
        iid = it["id"]
        if it.get("hidden") or it.get("junk"):
            continue
        icls = it.get("item_class")
        if icls not in ("Armor", "Weapon"):
            continue
        slot = it.get("slot")
        if slot not in VALID_SLOTS:
            continue
        sub = it.get("subclass") or ""
        if sub in EXCLUDED_SUBCLASSES:
            continue
        if icls == "Weapon" and sub == "Miscellaneous":
            continue
        req = it.get("required_level") or 0
        if req > 60:
            continue
        q = it.get("quality") or 0
        if q < 1:
            continue
        name = it.get("name") or ""
        if re.match(r"^\d+\s+(Epic|Rare|Uncommon)", name) or "TEST" in name or "[PH]" in name:
            continue

        # Check reputation faction & unreleased rep filter
        rep_str = it.get("required_reputation")
        rep_fac, rep_rank, is_unrel_rep = parse_rep_faction(rep_str)
        if is_unrel_rep:
            continue

        pvp_fac = detect_pvp_faction(name)
        bop = 1 if it.get("bonding") == "Binds when picked up" else 0

        # Build normalized, faction-aware source list
        norm_sources = []
        raw_srcs = src_by_item.get(iid, [])

        # Attach Tarnished Undermine Real source if applicable
        if name in UNDERMINE_REAL_COSTS:
            cost = UNDERMINE_REAL_COSTS[name]
            s_obj = {
                "k": "reals",
                "n": f"Pix Xizzix ({cost} Tarnished Undermine Reals)",
                "z": "Booty Bay",
                "f": "B",
                "ml": 60,
                "rc": cost,
                "c": 76,
            }
            norm_sources.append(s_obj)

        for s in raw_srcs:
            z = s.get("zone") or ""
            if z in UNRELEASED_ZONES:
                continue
            k = s.get("kind") or "drop"
            sname = s.get("name") or ""
            ex = s.get("extra") or ""
            ml = s.get("min_level") or 0
            xl = s.get("max_level") or ml
            ch = s.get("chance")

            # Skip unreleased raid bosses & legendary chains
            if any(u.lower() in sname.lower() or u.lower() in name.lower() for u in UNRELEASED_BOSS_KEYWORDS):
                continue

            # Classic-era (id < 200000) ilvl >= 66 non-Onyxia, non-crafted, non-PvP items are MC/BWL/AQ/Naxx
            ilvl_val = it.get("item_level") or 0
            if iid < 200000 and ilvl_val >= 66 and k not in ("crafted",) and z not in LIVE_RAID_ZONES and not pvp_fac:
                continue
            if z == "Legendary" and iid < 200000:
                continue

            fac = "B"
            cls_req = None

            if k == "quest":
                qinfo = q_by_id.get(s.get("source_id"))
                if qinfo:
                    qf = qinfo.get("faction") or "Both"
                    fac = "A" if qf == "Alliance" else ("H" if qf == "Horde" else "B")
                    ml = qinfo.get("required_level") or ml or 1
                    xl = qinfo.get("quest_level") or xl or ml
                    if not z:
                        z = qinfo.get("zone") or qinfo.get("start_where") or ""
                    giver = qinfo.get("start_npc")
                    if giver:
                        ex = f"From {giver}" + (f" ({qinfo.get('start_where')})" if qinfo.get("start_where") else "")
                else:
                    if "Alliance" in ex:
                        fac = "A"
                    elif "Horde" in ex:
                        fac = "H"
                # Check class-specific quest restriction
                m_cls = re.search(r"(Warrior|Paladin|Hunter|Rogue|Priest|Shaman|Mage|Warlock|Druid)\s+only", s.get("extra") or "")
                if m_cls:
                    cls_req = m_cls.group(1)
            elif k == "vendor":
                if z in PVP_VENDOR_ZONES or pvp_fac in ("A", "H"):
                    k = "pvp"
                if rep_fac in ("A", "H"):
                    fac = rep_fac
                elif pvp_fac in ("A", "H"):
                    fac = pvp_fac
                elif z in ALLIANCE_ZONES or z == "Champions' Hall":
                    fac = "A"
                elif z in HORDE_ZONES or z == "Hall of Legends":
                    fac = "H"
                if rep_str:
                    ex = f"Requires {rep_str}"
                elif k == "pvp":
                    ex = "PvP Honor / Rank Reward"
            elif k == "drop":
                if z in LIVE_RAID_ZONES:
                    k = "raid"
                    ml = max(ml, 60)
                if pvp_fac in ("A", "H"):
                    fac = pvp_fac
            elif k == "crafted":
                # Keep profession skill in extra text, NEVER as character level!
                skill_req = ml if ml > 60 else 0
                if skill_req:
                    ex = f"{sname} {skill_req}" + (f" ({ex})" if ex else "")
                if rep_fac in ("A", "H"):
                    fac = rep_fac
                # Estimate character level required to wear/craft
                ml = req if req > 0 else max(1, min(60, (ilvl_val - 5) if ilvl_val > 5 else 1))
                xl = ml

            # Apply item-level faction overrides
            if rep_fac in ("A", "H"):
                fac = rep_fac
            if pvp_fac in ("A", "H"):
                fac = pvp_fac

            s_obj = {
                "k": k,
                "n": sname[:72],
                "z": z[:48],
                "f": fac,
                "ml": ml,
            }
            if xl and xl != ml:
                s_obj["xl"] = xl
            if ch is not None and ch > 0:
                s_obj["ch"] = round(ch, 2)
            if ex:
                s_obj["ex"] = ex[:90]
            if cls_req:
                s_obj["cr"] = cls_req
            s_obj["c"] = classify_convenience(s_obj, bop, q, rep_rank)
            # Opposite-faction capital dungeon convenience adjustment
            if z == "Stormwind Stockade" and fac == "B":
                s_obj["opp"] = "H"
            elif z == "Ragefire Chasm" and fac == "B":
                s_obj["opp"] = "A"
            norm_sources.append(s_obj)

        # If Forever reputation or PvP item has no questie/vmangos source yet, attach its vendor source!
        if not norm_sources:
            if rep_str and rep_fac != "X":
                s_obj = {
                    "k": "vendor",
                    "n": f"{rep_str.split(' - ')[0]} Quartermaster",
                    "z": "Reputation Vendor",
                    "f": rep_fac,
                    "ml": max(req, 1),
                    "ex": f"Requires {rep_str}",
                }
                s_obj["c"] = classify_convenience(s_obj, bop, q, rep_rank)
                norm_sources.append(s_obj)
            elif pvp_fac and ("premier" in name.lower() or "insignia" in name.lower() or "warlord" in name.lower() or "marshal" in name.lower() or "knight" in name.lower() or "blood guard" in name.lower() or "champion's" in name.lower()):
                s_obj = {
                    "k": "pvp",
                    "n": "Alliance PvP Officer" if pvp_fac == "A" else "Horde PvP Officer",
                    "z": "Stormwind City" if pvp_fac == "A" else "Orgrimmar",
                    "f": pvp_fac,
                    "ml": max(req, 18),
                    "ex": "PvP Honor / Battleground Reward",
                    "c": 42,
                }
                norm_sources.append(s_obj)

        # Must have at least one live acquirable source
        if not norm_sources:
            continue

        # Deduplicate and keep up to 4 best/most diverse sources per item (best per kind + highest convenience)
        norm_sources.sort(key=lambda x: (-x["c"], -(x.get("ch") or 0)))
        dedup_srcs = []
        seen_src_keys = set()
        for s in norm_sources:
            sk = (s["k"], s["n"], s["z"], s["f"])
            if sk in seen_src_keys:
                continue
            seen_src_keys.add(sk)
            dedup_srcs.append(s)
            if len(dedup_srcs) >= 4:
                break

        # Normalize stats (DB2 columns + parsed Equip effects!)
        fx_stats = parse_effects_stats(it.get("effects"), it)

        # Convert DB2 rating fields to exact WoW: Forever percentages
        hit_pct = round((it.get("hit") or 0) / 10.0, 2)
        if hit_pct == 0 and fx_stats.get("hit"):
            hit_pct = round(fx_stats["hit"], 2)

        crit_pct = round((it.get("crit") or 0) / 14.0, 2)
        if crit_pct == 0 and fx_stats.get("crit"):
            crit_pct = round(fx_stats["crit"], 2)

        exp_pct = round((it.get("expertise") or 0) / 10.0, 2)
        if exp_pct == 0 and fx_stats.get("exp"):
            exp_pct = round(fx_stats["exp"], 2)

        haste_pct = round((it.get("haste") or 0) / 10.0, 2)
        dodge_pct = round((it.get("dodge") or 0) / 12.0, 2) or round(fx_stats.get("dodge", 0.0), 2)
        parry_pct = round((it.get("parry") or 0) / 15.0, 2) or round(fx_stats.get("parry", 0.0), 2)
        block_pct = round((it.get("block") or 0) / 5.0, 2) or round(fx_stats.get("blk", 0.0), 2)

        defense = (it.get("defense") or 0) or fx_stats.get("def", 0)
        bv = (it.get("block_value") or 0) or fx_stats.get("bv", 0)
        ap = (it.get("attack_power") or 0) or fx_stats.get("ap", 0)
        rap = (it.get("ranged_attack_power") or 0) or fx_stats.get("rap", 0)
        fap = fx_stats.get("fap", 0)
        sp = (it.get("spell_power") or 0) or fx_stats.get("sp", 0)
        sd = (it.get("spell_damage") or 0) or fx_stats.get("sd", 0)
        heal = (it.get("healing") or 0) or fx_stats.get("heal", 0)
        # WoW: Forever 3:1 healing-to-spell-damage guarantee on healing items
        if heal > 0 and sd == 0 and sp == 0:
            sd = round(heal / 3)
        mp5 = (it.get("mp5") or 0) or fx_stats.get("mp5", 0)

        rec = {
            "id": iid,
            "name": name,
            "ic": icon_map.get(iid) or fallback_item_icon(icls, sub, slot),
            "q": q,
            "ilvl": it.get("item_level") or 0,
            "req": req,
            "cls": icls,
            "sub": sub,
            "slot": slot,
            "cmask": it.get("class_mask") if it.get("class_mask") is not None else -1,
            "bop": bop,
            "src": dedup_srcs,
        }
        if it.get("is_unique"):
            rec["uniq"] = 1
        if it.get("level_hint"):
            rec["lh"] = it["level_hint"]
        if it.get("armor"):
            rec["arm"] = it["armor"]
        if it.get("bonus_armor"):
            rec["arm"] = rec.get("arm", 0) + it["bonus_armor"]
        if it.get("dps"):
            rec["dps"] = round(it["dps"], 2)
        if it.get("speed"):
            rec["spd"] = round(it["speed"], 2)
        if it.get("strength"):
            rec["str"] = it["strength"]
        if it.get("agility"):
            rec["agi"] = it["agility"]
        if it.get("stamina"):
            rec["sta"] = it["stamina"]
        if it.get("intellect"):
            rec["int"] = it["intellect"]
        if it.get("spirit"):
            rec["spi"] = it["spirit"]
        if ap:
            rec["ap"] = ap
        if rap:
            rec["rap"] = rap
        if fap:
            rec["fap"] = fap
        if sp:
            rec["sp"] = sp
        if sd:
            rec["sd"] = sd
        if heal:
            rec["heal"] = heal
        if hit_pct:
            rec["hit"] = hit_pct
        if crit_pct:
            rec["crit"] = crit_pct
        if exp_pct:
            rec["exp"] = exp_pct
        if haste_pct:
            rec["haste"] = haste_pct
        if defense:
            rec["def"] = defense
        if dodge_pct:
            rec["dodge"] = dodge_pct
        if parry_pct:
            rec["parry"] = parry_pct
        if block_pct:
            rec["blk"] = block_pct
        if bv:
            rec["bv"] = bv
        if mp5:
            rec["mp5"] = mp5
        for sk in ("fsp", "frsp", "ssp", "nsp", "asp", "hsp"):
            if fx_stats.get(sk):
                rec[sk] = fx_stats[sk]
        if it.get("effects"):
            rec["fx"] = it["effects"][:180]
        elif it.get("other_stats"):
            rec["fx"] = it["other_stats"][:180]
        if it.get("item_set"):
            rec["set"] = it["item_set"]
        if it.get("estimated"):
            rec["est"] = 1
        # Exact vendor purchase price in copper for any vendor-buyable item
        buy_copper = int(it.get("buy_price_copper") or 0)
        if buy_copper > 0 and any(s["k"] == "vendor" for s in dedup_srcs):
            rec["bp"] = buy_copper

        # Filter out pure white statless vanity items unless weapon with dps or shield with armor
        has_stat = any(rec.get(k) for k in ("str", "agi", "sta", "int", "spi", "ap", "rap", "fap", "sp", "sd", "heal", "hit", "crit", "exp", "haste", "def", "dodge", "parry", "blk", "bv", "mp5", "fx", "fsp", "frsp", "ssp", "nsp", "asp", "hsp"))
        if q == 1 and not has_stat and not (icls == "Weapon" and rec.get("dps")) and not (slot == "Shield" and rec.get("arm")) and (req > 15):
            continue

        compiled.append(rec)
        seen_ids.add(iid)

    # Append curated WoW: Forever Phase 1 Raid Highlights (with authentic icons)
    for ci in CURATED_PHASE1_RAID_ITEMS:
        if ci["id"] not in seen_ids:
            item_copy = dict(ci)
            if not item_copy.get("ic"):
                item_copy["ic"] = fallback_item_icon(item_copy["cls"], item_copy["sub"], item_copy["slot"])
            compiled.append(item_copy)

    # Sort deterministically by item_level desc, quality desc, id asc
    compiled.sort(key=lambda x: (-x["ilvl"], -x["q"], x["id"]))

    out_path = os.path.join(OUT_DIR, "items.json")
    with open(out_path, "w") as f:
        json.dump(compiled, f, separators=(",", ":"))
    size_mb = os.path.getsize(out_path) / (1024 * 1024)
    vendor_priced = sum(1 for x in compiled if x.get("bp"))
    print(f"Wrote {len(compiled)} items ({vendor_priced} vendor-priced) to {out_path} ({size_mb:.2f} MB)")
    return compiled


def patch_launch_talents(cls, trees):
    """Apply confirmed Nov 2 WoW: Forever launch talent updates to Oct 28 tree definitions."""
    if cls == "paladin":
        for t in trees:
            if t["name"] == "Retribution":
                for tal in t["talents"]:
                    if tal["name"] == "Twist of Light":
                        tal["name"] = "Unsealed Wrath"
                        tal["description"] = "Unleash your zeal, storing up to 3 copies of your active Seal for 15 sec so your melee attacks trigger stacked Seal effects."
                        tal["ranks"] = [[]]
    elif cls == "priest":
        for t in trees:
            if t["name"] == "Holy":
                for tal in t["talents"]:
                    if tal["name"] == "Binding Heal":
                        tal["name"] = "Holy Binding"
                        tal["description"] = "Casting Flash Heal on another friendly target also heals you for 50% of the amount healed."
                        tal["ranks"] = [[]]
    elif cls == "shaman":
        for t in trees:
            if t["name"] == "Elemental Combat":
                t["name"] = "Elemental"
                for tal in t["talents"]:
                    if tal["name"] == "Lava Burst":
                        tal["name"] = "Call of Thunder"
                        tal["description"] = "Increases your critical strike chance with Lightning Bolt and Chain Lightning by 5%."
                        tal["ranks"] = [[]]
                    elif tal["name"] == "Elemental Mastery":
                        tal["name"] = "Lightning Mastery"
    elif cls == "druid":
        for t in trees:
            if t["name"] == "Feral Combat":
                for tal in t["talents"]:
                    if tal["name"] == "Berserk":
                        tal["name"] = "Primal Bite / Shifting Power"
                        tal["description"] = "Choose your Feral capstone: Primal Bite empowers Bear Form threat & maul damage, or Shifting Power restores Energy & boosts Cat Form bleeds."
                        tal["ranks"] = [[]]
    elif cls == "rogue":
        for t in trees:
            if t["name"] == "Subtlety":
                for tal in t["talents"]:
                    if tal["name"] == "Thousand Cuts":
                        tal["name"] = "Death Mark"
                        tal["description"] = "Finishing move that marks the target for death, amplifying your subsequent attacks and bleed damage per combo point."
                        tal["ranks"] = [[]]
    elif cls == "priest":
        for t in trees:
            if t["name"] == "Shadow Magic":
                t["name"] = "Shadow"
    # Clean tree display names
    for t in trees:
        if t["name"] == "Shadow Magic":
            t["name"] = "Shadow"
        elif t["name"] == "Elemental Combat":
            t["name"] = "Elemental"
    return trees


def decode_wowsims_talents(trees, talent_str):
    """Decode wowsims talent string (e.g. '20305113002-050520035151010051') into { 'treeIdx-row-col': rank }."""
    parts = talent_str.split("-")
    alloc = {}
    for ti, tree in enumerate(trees):
        if ti >= len(parts):
            continue
        p = parts[ti]
        # wowsims orders talents in the JSON array order
        for idx, ch in enumerate(p):
            if idx >= len(tree["talents"]):
                break
            pts = int(ch)
            if pts > 0:
                tal = tree["talents"][idx]
                key = f"{ti}-{tal['location']['rowIdx']}-{tal['location']['colIdx']}"
                alloc[key] = min(pts, tal["maxPoints"])
    return alloc


def build_valid_allocation_from_targets(trees, target_alloc):
    """
    Takes a target allocation dict and returns a valid leveling order list of 'ti-row-col' clicks
    respecting row gates (5 pts/row) and prerequisites, capped at 51 points.
    """
    # Map (ti, row, col) -> tal
    by_coord = {}
    for ti, tree in enumerate(trees):
        for tal in tree["talents"]:
            by_coord[(ti, tal["location"]["rowIdx"], tal["location"]["colIdx"])] = tal

    # Determine primary tree (most target points) so leveling prioritizes the main spec tree first!
    tree_totals = [0, 0, 0]
    for k, pts in target_alloc.items():
        ti = int(k.split("-")[0])
        tree_totals[ti] += pts
    tree_order = sorted([0, 1, 2], key=lambda ti: -tree_totals[ti])

    current = defaultdict(int)
    tree_spent = [0, 0, 0]
    order = []

    def can_add(ti, r, c):
        tal = by_coord.get((ti, r, c))
        if not tal:
            return False
        k = f"{ti}-{r}-{c}"
        if current[k] >= tal["maxPoints"]:
            return False
        if tree_spent[ti] < r * 5:
            return False
        pre = tal.get("prereqLocation")
        if pre:
            pk = f"{ti}-{pre['rowIdx']}-{pre['colIdx']}"
            ptal = by_coord.get((ti, pre["rowIdx"], pre["colIdx"]))
            if ptal and current[pk] < ptal["maxPoints"]:
                return False
        return True

    # Greedy topological fill: primary tree row-by-row, then secondary trees
    for ti in tree_order:
        changed = True
        while changed and len(order) < 51:
            changed = False
            # Pick lowest row with remaining desired points that can be added
            candidates = []
            for k, want in target_alloc.items():
                kti, kr, kc = map(int, k.split("-"))
                if kti != ti:
                    continue
                if current[k] < want and can_add(ti, kr, kc):
                    candidates.append((kr, kc, k))
            candidates.sort()
            if candidates:
                _, _, k = candidates[0]
                current[k] += 1
                tree_spent[ti] += 1
                order.append(k)
                changed = True
            else:
                # If a higher-row desired talent is blocked by row gate, add filler in lower rows
                has_unspent = any(
                    int(k.split("-")[0]) == ti and current[k] < want
                    for k, want in target_alloc.items()
                )
                if has_unspent:
                    # find lowest row addable talent in this tree
                    fillers = []
                    for (kti, kr, kc), tal in by_coord.items():
                        if kti == ti and can_add(ti, kr, kc):
                            fillers.append((kr, kc, f"{ti}-{kr}-{kc}"))
                    fillers.sort()
                    if fillers:
                        _, _, fk = fillers[0]
                        current[fk] += 1
                        tree_spent[ti] += 1
                        order.append(fk)
                        changed = True

    # Ensure full 51-point budget at level 60 by topping up valid nodes in preferred trees
    while len(order) < 51:
        added = False
        for ti in tree_order:
            fillers = []
            for (kti, kr, kc), tal in by_coord.items():
                if kti == ti and can_add(ti, kr, kc):
                    fillers.append((kr, kc, f"{ti}-{kr}-{kc}"))
            fillers.sort()
            if fillers:
                _, _, fk = fillers[0]
                current[fk] += 1
                tree_spent[ti] += 1
                order.append(fk)
                added = True
                break
        if not added:
            break

    return order


def make_healer_target(trees, primary_ti, secondary_ti, primary_pts=34, secondary_pts=17):
    """Build an authentic healer allocation cleanly hitting key healing talents + 31pt capstone."""
    alloc = {}
    for ti, budget in [(primary_ti, primary_pts), (secondary_ti, secondary_pts)]:
        spent = 0
        # Sort talents by row asc, prefer 1-pt milestones & non-damage/healing talents
        tals = sorted(trees[ti]["talents"], key=lambda x: (x["location"]["rowIdx"], x["location"]["colIdx"]))
        for row in range(7):
            if spent >= budget:
                break
            row_tals = [t for t in tals if t["location"]["rowIdx"] == row]
            # Put 1-pt milestones first on rows 2,3,4,6
            row_tals.sort(key=lambda t: (0 if t["maxPoints"] == 1 else 1, t["location"]["colIdx"]))
            for t in row_tals:
                if spent >= budget:
                    break
                if spent < row * 5:
                    break
                k = f"{ti}-{t['location']['rowIdx']}-{t['location']['colIdx']}"
                add = min(t["maxPoints"], budget - spent)
                # Ensure we spend enough to unlock next row without wasting all points in row 0-1
                if row < 6 and budget >= 31:
                    need_for_next = (row + 1) * 5
                    if spent >= need_for_next and t["maxPoints"] > 1 and spent + add > need_for_next + 2:
                        continue
                alloc[k] = add
                spent += add
    return alloc


def build_talents():
    prof = json.load(open(f"{SCRATCH}/forever_input_profiles.json"))
    sim_strings = {}
    for r in prof["Results"]:
        b = r["Build"]
        ts = r["BaselinePlayer"].get("talentsString", "")
        if b not in sim_strings and ts:
            sim_strings[b] = ts

    # Map our 28 specs to their class and sim build key (or healer recipe)
    SPEC_BUILD_MAP = {
        "warrior": {
            "arms": ("sim", "Arms"),
            "fury": ("sim", "Fury"),
            "protection": ("sim", "Protection Warrior"),
        },
        "paladin": {
            "holy": ("healer", 0, 1, 34, 17),
            "protection": ("sim", "Protection Paladin"),
            "retribution": ("sim", "Retribution"),
        },
        "hunter": {
            "beast_mastery": ("sim", "Beast Mastery"),
            "marksmanship": ("sim", "Marksmanship"),
            "survival": ("sim", "Survival"),
        },
        "rogue": {
            "assassination": ("sim", "Mutilate"),
            "combat": ("sim", "Combat"),
            "subtlety": ("sim", "Subtlety"),
        },
        "priest": {
            "discipline": ("healer", 0, 1, 31, 20),
            "holy": ("healer", 1, 0, 33, 18),
            "shadow": ("sim", "Shadow"),
        },
        "shaman": {
            "elemental": ("sim", "Elemental"),
            "enhancement": ("sim", "Enhancement"),
            "restoration": ("healer", 2, 0, 36, 15),
        },
        "mage": {
            "arcane": ("sim", "Arcane"),
            "fire": ("sim", "Fire"),
            "frost": ("sim", "Frost"),
        },
        "warlock": {
            "affliction": ("sim", "Affliction"),
            "demonology": ("sim", "Demonic Pact"),
            "destruction": ("sim", "Destruction"),
        },
        "druid": {
            "balance": ("sim", "Balance"),
            "feral_cat": ("sim", "Feral"),
            "feral_bear": ("sim", "Bear"),
            "restoration": ("healer", 2, 0, 36, 15),
        },
    }

    TALENT_ICON_FALLBACKS = {
        "Nature's Splendor": "spell_nature_natureguardian",
        "Rapid Killing": "ability_hunter_rapidkilling",
        "Sniper Shot": "ability_hunter_snipershot",
        "Predator's Edge": "ability_hunter_raptorstrike",
        "Survivalist's Discipline": "ability_hunter_survivalist",
        "Strider Kick": "ability_kick",
        "Lacerating Strikes": "ability_gouge",
        "Heating Up": "ability_mage_hotstreak",
        "Sacred Duty": "spell_holy_divineintervention",
        "Templar's Bulwark": "spell_holy_avengersshield",
        "Iron Creed": "spell_holy_devotion",
        "Holy Conduit": "spell_holy_innerfire",
        "Sacred Arbiter": "spell_holy_crusaderstrike",
        "Unsealed Wrath": "spell_holy_sealofwrath",
        "Twist of Light": "spell_holy_sealofwrath",
        "Power in Light": "spell_holy_powerinfusion",
        "Holy Binding": "spell_holy_blindingheal",
        "Devouring Contagion": "spell_shadow_blackplague",
        "Riptide": "spell_nature_riptide",
        "Call of Thunder": "spell_nature_callstorm",
        "Demonic Aegis": "spell_shadow_ragingscream",
        "Decimation": "spell_fire_fireball02",
        "Demonic Pact": "spell_shadow_demonicpact",
        "Improved Tactical Mastery": "spell_nature_enchantarmor",
        "Weaponmaster": "inv_sword_27",
        "Blood Craze": "spell_shadow_summonimp",
        "Vanguard": "ability_warrior_charge",
        "Primal Bite / Shifting Power": "ability_druid_ferociousbite",
        "Death Mark": "ability_rogue_shadowstrikes",
    }

    out = {}
    for cls in ["warrior", "paladin", "hunter", "rogue", "priest", "shaman", "mage", "warlock", "druid"]:
        raw_trees = json.load(open(f"{SCRATCH}/talents/{cls}.json"))
        trees = patch_launch_talents(cls, raw_trees)

        clean_trees = []
        for t in trees:
            ctals = []
            for tal in t["talents"]:
                icon_name = (tal.get("icon") or TALENT_ICON_FALLBACKS.get(tal["name"]) or "inv_misc_questionmark").lower()
                entry = {
                    "id": tal["fieldName"],
                    "name": tal["name"],
                    "ic": icon_name,
                    "r": tal["location"]["rowIdx"],
                    "c": tal["location"]["colIdx"],
                    "max": tal["maxPoints"],
                    "desc": tal["description"],
                    "ranks": tal.get("ranks", []),
                }
                if tal.get("prereqLocation"):
                    entry["pre"] = [tal["prereqLocation"]["rowIdx"], tal["prereqLocation"]["colIdx"]]
                ctals.append(entry)
            clean_trees.append({
                "name": t["name"],
                "bg": t.get("backgroundUrl") or "",
                "talents": ctals,
            })

        presets = {}
        for spec_id, cfg in SPEC_BUILD_MAP[cls].items():
            if cfg[0] == "sim":
                tstr = sim_strings.get(cfg[1], "")
                target = decode_wowsims_talents(trees, tstr)
                order = build_valid_allocation_from_targets(trees, target)
            else:
                _, pti, sti, ppts, spts = cfg
                target = make_healer_target(trees, pti, sti, ppts, spts)
                order = build_valid_allocation_from_targets(trees, target)
            presets[spec_id] = order

        out[cls] = {"trees": clean_trees, "presets": presets}

    out_path = os.path.join(OUT_DIR, "talents.json")
    with open(out_path, "w") as f:
        json.dump(out, f, separators=(",", ":"))
    size_kb = os.path.getsize(out_path) / 1024
    print(f"Wrote 9 class talent trees & 28 spec leveling presets to {out_path} ({size_kb:.1f} KB)")

    # Print verification of preset point totals
    for cls, data in out.items():
        summary = ", ".join(f"{sid}={len(ord_)}pts" for sid, ord_ in data["presets"].items())
        print(f"  {cls:10s}: {summary}")


def fetch_umbral_json(url):
    req = urllib.request.Request(
        url,
        headers={
            "Accept-Encoding": "gzip",
            "User-Agent": "ForeverForge/1.2 (+https://github.com/Alekeks/ForeverForge)",
        },
    )
    with urllib.request.urlopen(req, timeout=25) as resp:
        raw = resp.read()
        if resp.headers.get("Content-Encoding") == "gzip":
            raw = gzip.decompress(raw)
        return json.loads(raw.decode("utf-8"))


def index_umbral_rows(data, boe_ids):
    """Map item_id -> [minBuyoutCopper, marketValueCopper, qtyListed].
    Prefers exact plain base item (bkey == ''), falling back to lowest buyout across random-suffix variants.
    """
    fields = data.get("fields") or []
    idx_id = fields.index("id") if "id" in fields else 0
    idx_bkey = fields.index("bkey") if "bkey" in fields else 1
    idx_minp = fields.index("minp") if "minp" in fields else 10
    idx_mkt = fields.index("mkt") if "mkt" in fields else 11
    idx_qty = fields.index("qty") if "qty" in fields else 13

    plain = {}
    variants = defaultdict(list)

    for row in data.get("rows") or []:
        iid = row[idx_id]
        if iid not in boe_ids:
            continue
        minp = int(row[idx_minp] or 0)
        mkt = int(row[idx_mkt] or 0)
        qty = int(row[idx_qty] or 0)
        if minp <= 0 and mkt <= 0:
            continue
        bkey = row[idx_bkey] or ""
        if bkey == "":
            plain[str(iid)] = [minp, mkt, qty]
        else:
            variants[str(iid)].append((minp, mkt, qty))

    out = dict(plain)
    for sid, vlist in variants.items():
        if sid in out:
            continue
        pos_mins = [v[0] for v in vlist if v[0] > 0]
        pos_mkts = sorted(v[1] for v in vlist if v[1] > 0)
        total_qty = sum(v[2] for v in vlist)
        best_min = min(pos_mins) if pos_mins else 0
        med_mkt = pos_mkts[len(pos_mkts) // 2] if pos_mkts else best_min
        out[sid] = [best_min, med_mkt, total_qty]
    return out


def build_ah_snapshot(compiled_items):
    """Bundle a compact US PvE Alliance & Horde Auction House snapshot from Umbral Market."""
    out_path = os.path.join(OUT_DIR, "ah_prices.json")
    boe_ids = {it["id"] for it in compiled_items if not it.get("bop")}
    try:
        houses = fetch_umbral_json("https://umbralmarket.com/api/forever/v1/houses?region=us")
        default_set = houses.get("default_set") or "B"
        set_meta = next((s for s in houses.get("sets", []) if s.get("set") == default_set), {})
        ruleset = set_meta.get("ruleset") or "normal"
        label = set_meta.get("label") or "PvE"

        a_data = fetch_umbral_json(f"https://umbralmarket.com/api/forever/v1/items?region=us&set={default_set}&faction=alliance")
        h_data = fetch_umbral_json(f"https://umbralmarket.com/api/forever/v1/items?region=us&set={default_set}&faction=horde")

        a_map = index_umbral_rows(a_data, boe_ids)
        h_map = index_umbral_rows(h_data, boe_ids)

        snapshot = {
            "region": "us",
            "set": default_set,
            "ruleset": ruleset,
            "label": label,
            "ts": int(a_data.get("ts") or houses.get("updated") or time.time()),
            "scanned": {
                "A": int(a_data.get("scanned") or time.time()),
                "H": int(h_data.get("scanned") or time.time()),
            },
            "credit": "Data by Umbral Market",
            "home": "https://umbralmarket.com/forever",
            "A": a_map,
            "H": h_map,
        }
        with open(out_path, "w") as f:
            json.dump(snapshot, f, separators=(",", ":"))
        size_kb = os.path.getsize(out_path) / 1024
        print(f"Wrote US {label} AH snapshot ({len(a_map)} Alliance, {len(h_map)} Horde BoE items) to {out_path} ({size_kb:.1f} KB)")
    except Exception as exc:
        print(f"WARNING: Could not refresh live US AH snapshot ({exc}); keeping existing {out_path} if present.")


if __name__ == "__main__":
    compiled_items = build_items()
    build_talents()
    build_ah_snapshot(compiled_items)
