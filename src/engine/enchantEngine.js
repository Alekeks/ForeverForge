// ============================================================================
// World of Warcraft: Forever — Enchanting Database & Evaluator (Skill 1–300)
// Includes:
//   - Live WoW: Forever reworked stats (Health/Mana -> Stamina/Intellect,
//     buffed Glove Str/Agi, 3:1 Healing -> Spell Damage)
//   - Brand-new WoW: Forever slots & formulas (Necklace, Off-Hand, 2H Mighty
//     Spell/Healing/Spellblasting, Shield Excellent Stamina/Crit/Law of Nature,
//     Revelation / Insight / Recovery weapon procs, Bracer Greater Spellpower)
//   - Faction-aware recipe sources (Trainers, Azeroth Commerce Authority /
//     Durotar Supply & Logistics Merchant's Favor vendors, Rep Vendors, Drops)
//   - Combat-cadence proc evaluation (Crusader, Fiery, Lifestealing, Revelation,
//     Insight, Recovery, Absorption)
// ============================================================================

import { scoreStatBundle } from './effectEngine.js';

const FAVOR_A = "Alynsia (Three Corners, Redridge Mountains — Azeroth Commerce Authority)";
const FAVOR_H = "Beneris (The Crossroads, The Barrens — Durotar Supply & Logistics)";

/**
 * Curated live WoW: Forever Enchanting catalog covering skills 1–300 across
 * all 10 enchantable gear slots (Neck, Back, Chest, Wrist, Hands, Feet,
 * Weapon [1H/2H], TwoHand [2H only], Shield, OffHand [Held in Off-hand]).
 */
export const FOREVER_ENCHANTS = [
  // ==========================================================================
  // NECK (New in WoW: Forever — Skill 210, 120 Merchant's Favor)
  // ==========================================================================
  {
    id: 'neck_str', name: 'Strength (+5 Str)', fullName: 'Enchant Necklace - Strength',
    slot: 'Neck', skill: 210, stats: { str: 5 }, effectText: '+5 Strength',
    formulaId: 249496, srcKind: 'favor',
    srcA: `120 Merchant's Favor · ${FAVOR_A}`,
    srcH: `120 Merchant's Favor · ${FAVOR_H}`,
  },
  {
    id: 'neck_agi', name: 'Agility (+5 Agi)', fullName: 'Enchant Necklace - Agility',
    slot: 'Neck', skill: 210, stats: { agi: 5 }, effectText: '+5 Agility',
    formulaId: 249504, srcKind: 'favor',
    srcA: `120 Merchant's Favor · ${FAVOR_A}`,
    srcH: `120 Merchant's Favor · ${FAVOR_H}`,
  },
  {
    id: 'neck_sp', name: 'Spell Power (+6 SP)', fullName: 'Enchant Necklace - Spell Power',
    slot: 'Neck', skill: 210, stats: { sp: 6 }, effectText: '+6 Spell Power',
    formulaId: 249502, srcKind: 'favor',
    srcA: `120 Merchant's Favor · ${FAVOR_A}`,
    srcH: `120 Merchant's Favor · ${FAVOR_H}`,
  },
  {
    id: 'neck_heal', name: 'Healing Power (+11 Heal)', fullName: 'Enchant Necklace - Healing Power',
    slot: 'Neck', skill: 210, stats: { heal: 11, sd: 4 }, effectText: '+11 Healing, +4 Spell Dmg',
    formulaId: 249503, srcKind: 'favor',
    srcA: `120 Merchant's Favor · ${FAVOR_A}`,
    srcH: `120 Merchant's Favor · ${FAVOR_H}`,
  },
  {
    id: 'neck_def', name: 'Deflection (+5 Def)', fullName: 'Enchant Necklace - Deflection',
    slot: 'Neck', skill: 210, stats: { def: 5 }, effectText: '+5 Defense',
    formulaId: 249505, srcKind: 'favor',
    srcA: `120 Merchant's Favor · ${FAVOR_A}`,
    srcH: `120 Merchant's Favor · ${FAVOR_H}`,
  },

  // ==========================================================================
  // BACK / CLOAK (Skill 45–300)
  // ==========================================================================
  {
    id: 'back_minor_res', name: 'Minor Resistance (+1 Res)', fullName: 'Enchant Cloak - Minor Resistance',
    slot: 'Back', skill: 45, stats: { res: 1 }, effectText: '+1 All Resistances',
    srcKind: 'trainer', srcText: 'Enchanting Trainer (Skill 45)',
  },
  {
    id: 'back_minor_agi', name: 'Minor Agility (+3 Agi)', fullName: 'Enchant Cloak - Minor Agility',
    slot: 'Back', skill: 110, stats: { agi: 3 }, effectText: '+3 Agility',
    formulaId: 11039, srcKind: 'vendor', boe: true,
    srcA: 'Vendor: Dalria (Astranaar, Ashenvale) · Limited Supply / AH',
    srcH: 'Vendor: Kulwia (Sun Rock Retreat, Stonetalon) · Limited Supply / AH',
  },
  {
    id: 'back_res', name: 'Resistance (+3 Res)', fullName: 'Enchant Cloak - Resistance',
    slot: 'Back', skill: 205, stats: { res: 3 }, effectText: '+3 All Resistances',
    srcKind: 'trainer', srcText: 'Expert Enchanting Trainer (Skill 205)',
  },
  {
    id: 'back_lesser_agi', name: 'Lesser Agility (+3 Agi)', fullName: 'Enchant Cloak - Lesser Agility',
    slot: 'Back', skill: 225, stats: { agi: 3 }, effectText: '+3 Agility',
    formulaId: 11206, srcKind: 'drop', boe: true,
    srcText: 'Drop: Syndicate Assassin (Alterac Mountains, ~2%) · BoE / AH',
  },
  {
    id: 'back_greater_res', name: 'Greater Resistance (+5 Res)', fullName: 'Enchant Cloak - Greater Resistance',
    slot: 'Back', skill: 265, stats: { res: 5 }, effectText: '+5 All Resistances',
    formulaId: 16216, srcKind: 'drop', boe: true,
    srcText: "Drop: Atal'ai Witch Doctor (Sunken Temple, ~1.5%) · BoE / AH",
  },
  {
    id: 'back_agi', name: 'Agility (+5 Agi)', fullName: 'Enchant Cloak - Agility',
    slot: 'Back', skill: 300, stats: { agi: 5 }, effectText: '+5 Agility',
    formulaId: 274399, srcKind: 'favor',
    srcA: `240 Merchant's Favor · ${FAVOR_A}`,
    srcH: `240 Merchant's Favor · ${FAVOR_H}`,
  },

  // ==========================================================================
  // CHEST (Skill 15–300 — Forever converted Health/Mana -> Stamina/Intellect!)
  // ==========================================================================
  {
    id: 'chest_inf_sta', name: 'Inferior Stamina (+1 Sta)', fullName: 'Enchant Chest - Inferior Stamina',
    slot: 'Chest', skill: 15, stats: { sta: 1 }, effectText: '+1 Stamina',
    srcKind: 'trainer', srcText: 'Enchanting Trainer (Skill 15)',
  },
  {
    id: 'chest_minor_int', name: 'Minor Intellect (+1 Int)', fullName: 'Enchant Chest - Minor Intellect',
    slot: 'Chest', skill: 20, stats: { int: 1 }, effectText: '+1 Intellect',
    formulaId: 6342, srcKind: 'vendor', boe: true,
    srcA: 'Vendor: Kania (Stormwind) / Tharynn Bouden (Elwynn) · BoE / AH',
    srcH: 'Vendor: Kithas (Orgrimmar) / Nata Dawnstrider (Thunder Bluff) · BoE / AH',
  },
  {
    id: 'chest_lesser_sta', name: 'Lesser Stamina (+2 Sta)', fullName: 'Enchant Chest - Lesser Stamina',
    slot: 'Chest', skill: 60, stats: { sta: 2 }, effectText: '+2 Stamina',
    srcKind: 'trainer', srcText: 'Enchanting Trainer (Skill 60)',
  },
  {
    id: 'chest_lesser_int', name: 'Lesser Intellect (+2 Int)', fullName: 'Enchant Chest - Lesser Intellect',
    slot: 'Chest', skill: 80, stats: { int: 2 }, effectText: '+2 Intellect',
    formulaId: 6346, srcKind: 'vendor', boe: true,
    srcA: 'Vendor: Dalria (Ashenvale) · Limited Supply / AH',
    srcH: 'Vendor: Kithas (Orgrimmar) · Limited Supply / AH',
  },
  {
    id: 'chest_sta', name: 'Stamina (+3 Sta)', fullName: 'Enchant Chest - Stamina',
    slot: 'Chest', skill: 120, stats: { sta: 3 }, effectText: '+3 Stamina',
    srcKind: 'trainer', srcText: 'Journeyman Enchanting Trainer (Skill 120)',
  },
  {
    id: 'chest_int', name: 'Intellect (+3 Int)', fullName: 'Enchant Chest - Intellect',
    slot: 'Chest', skill: 145, stats: { int: 3 }, effectText: '+3 Intellect',
    srcKind: 'trainer', srcText: 'Journeyman Enchanting Trainer (Skill 145)',
  },
  {
    id: 'chest_minor_stats', name: 'Minor Stats (+1 All)', fullName: 'Enchant Chest - Minor Stats',
    slot: 'Chest', skill: 150, stats: { str: 1, agi: 1, sta: 1, int: 1, spi: 1 }, effectText: '+1 All Stats',
    srcKind: 'trainer', srcText: 'Expert Enchanting Trainer (Skill 150)',
  },
  {
    id: 'chest_greater_sta', name: 'Greater Stamina (+5 Sta)', fullName: 'Enchant Chest - Greater Stamina',
    slot: 'Chest', skill: 160, stats: { sta: 5 }, effectText: '+5 Stamina',
    srcKind: 'trainer', srcText: 'Expert Enchanting Trainer (Skill 160)',
  },
  {
    id: 'chest_greater_int', name: 'Greater Intellect (+5 Int)', fullName: 'Enchant Chest - Greater Intellect',
    slot: 'Chest', skill: 185, stats: { int: 5 }, effectText: '+5 Intellect',
    srcKind: 'trainer', srcText: 'Expert Enchanting Trainer (Skill 185)',
  },
  {
    id: 'chest_lesser_stats', name: 'Lesser Stats (+2 All)', fullName: 'Enchant Chest - Lesser Stats',
    slot: 'Chest', skill: 200, stats: { str: 2, agi: 2, sta: 2, int: 2, spi: 2 }, effectText: '+2 All Stats',
    formulaId: 11163, srcKind: 'drop', boe: true,
    srcText: 'World Drop (Lv 35–48 creatures) · BoE / AH',
  },
  {
    id: 'chest_sup_sta', name: 'Superior Stamina (+7 Sta)', fullName: 'Enchant Chest - Superior Stamina',
    slot: 'Chest', skill: 210, stats: { sta: 7 }, effectText: '+7 Stamina',
    srcKind: 'trainer', srcText: 'Expert Enchanting Trainer (Skill 210)',
  },
  {
    id: 'chest_sup_int', name: 'Superior Intellect (+7 Int)', fullName: 'Enchant Chest - Superior Intellect',
    slot: 'Chest', skill: 220, stats: { int: 7 }, effectText: '+7 Intellect',
    srcKind: 'trainer', srcText: 'Expert Enchanting Trainer (Skill 220)',
  },
  {
    id: 'chest_absorption', name: 'Absorption (50 Absorb Proc)', fullName: 'Enchant Chest - Absorption',
    slot: 'Chest', skill: 220, stats: {}, proc: 'absorption', effectText: '25% on hit: 50 Absorb (5s ICD)',
    formulaId: 249510, srcKind: 'favor',
    srcA: `Merchant's Favor · ${FAVOR_A}`,
    srcH: `Merchant's Favor · ${FAVOR_H}`,
  },
  {
    id: 'chest_stats', name: 'Stats (+3 All)', fullName: 'Enchant Chest - Stats',
    slot: 'Chest', skill: 235, stats: { str: 3, agi: 3, sta: 3, int: 3, spi: 3 }, effectText: '+3 All Stats',
    srcKind: 'trainer', srcText: 'Artisan Enchanting Trainer (Annora, Uldaman · Skill 235)',
  },
  {
    id: 'chest_major_sta', name: 'Major Stamina (+10 Sta)', fullName: 'Enchant Chest - Major Stamina',
    slot: 'Chest', skill: 275, stats: { sta: 10 }, effectText: '+10 Stamina (+150 HP)',
    formulaId: 16221, srcKind: 'vendor', boe: true,
    srcText: 'Vendor: Qia (Everlook, Winterspring) · Limited Supply / AH',
  },
  {
    id: 'chest_major_int', name: 'Major Intellect (+10 Int)', fullName: 'Enchant Chest - Major Intellect',
    slot: 'Chest', skill: 290, stats: { int: 10 }, effectText: '+10 Intellect',
    formulaId: 16242, srcKind: 'vendor', boe: true,
    srcText: 'Vendor: Qia (Everlook, Winterspring) · Limited Supply / AH',
  },
  {
    id: 'chest_greater_stats', name: 'Greater Stats (+4 All)', fullName: 'Enchant Chest - Greater Stats',
    slot: 'Chest', skill: 300, stats: { str: 4, agi: 4, sta: 4, int: 4, spi: 4 }, effectText: '+4 All Stats',
    formulaId: 16253, srcKind: 'drop', boe: true,
    srcText: 'World Drop (Lv 55+ Elites & Dungeons) · BoE / AH',
  },

  // ==========================================================================
  // WRIST / BRACERS (Skill 1–300)
  // ==========================================================================
  {
    id: 'wrist_inf_sta', name: 'Inferior Stamina (+1 Sta)', fullName: 'Enchant Bracer - Inferior Stamina',
    slot: 'Wrist', skill: 1, stats: { sta: 1 }, effectText: '+1 Stamina',
    srcKind: 'trainer', srcText: 'Starter Enchanting Recipe (Skill 1)',
  },
  {
    id: 'wrist_minor_def', name: 'Minor Deflect (+1 Def)', fullName: 'Enchant Bracer - Minor Deflect',
    slot: 'Wrist', skill: 1, stats: { def: 1 }, effectText: '+1 Defense',
    srcKind: 'trainer', srcText: 'Starter Enchanting Recipe (Skill 1)',
  },
  {
    id: 'wrist_minor_sta', name: 'Minor Stamina (+3 Sta)', fullName: 'Enchant Bracer - Minor Stamina',
    slot: 'Wrist', skill: 50, stats: { sta: 3 }, effectText: '+3 Stamina',
    srcKind: 'trainer', srcText: 'Enchanting Trainer (Skill 50)',
  },
  {
    id: 'wrist_minor_spi', name: 'Minor Spirit (+3 Spi)', fullName: 'Enchant Bracer - Minor Spirit',
    slot: 'Wrist', skill: 60, stats: { spi: 3 }, effectText: '+3 Spirit',
    formulaId: 6344, srcKind: 'drop', boe: true,
    srcText: 'World Drop / Pickpocket (Lv 10–25) · BoE / AH',
  },
  {
    id: 'wrist_minor_int', name: 'Minor Intellect (+3 Int)', fullName: 'Enchant Bracer - Minor Intellect',
    slot: 'Wrist', skill: 70, stats: { int: 3 }, effectText: '+3 Intellect',
    formulaId: 249474, srcKind: 'drop', boe: true,
    srcText: 'Drop: Vile Fin Tidehunter (Silverpine / Hillsbrad) · BoE / AH',
  },
  {
    id: 'wrist_minor_agi', name: 'Minor Agility (+3 Agi)', fullName: 'Enchant Bracer - Minor Agility',
    slot: 'Wrist', skill: 80, stats: { agi: 3 }, effectText: '+3 Agility',
    srcKind: 'trainer', srcText: 'Journeyman Enchanting Trainer (Skill 80)',
  },
  {
    id: 'wrist_minor_str', name: 'Minor Strength (+3 Str)', fullName: 'Enchant Bracer - Minor Strength',
    slot: 'Wrist', skill: 80, stats: { str: 3 }, effectText: '+3 Strength',
    formulaId: 6347, srcKind: 'drop', boe: true,
    srcText: 'World Drop (Lv 12–27 creatures) · BoE / AH',
  },
  {
    id: 'wrist_minor_heal', name: 'Minor Healing (+8 Heal)', fullName: 'Enchant Bracer - Minor Healing Power',
    slot: 'Wrist', skill: 90, stats: { heal: 8, sd: 3 }, effectText: '+8 Healing, +3 Spell Dmg',
    formulaId: 249475, srcKind: 'drop', boe: true,
    srcText: 'Drop: Dark Strand Cultist (Ashenvale) · BoE / AH',
  },
  {
    id: 'wrist_lesser_spi', name: 'Lesser Spirit (+3 Spi)', fullName: 'Enchant Bracer - Lesser Spirit',
    slot: 'Wrist', skill: 120, stats: { spi: 3 }, effectText: '+3 Spirit',
    formulaId: 6375, srcKind: 'drop', boe: true,
    srcText: 'World Drop / Lockboxes (Lv 20–32) · BoE / AH',
  },
  {
    id: 'wrist_lesser_sta', name: 'Lesser Stamina (+4 Sta)', fullName: 'Enchant Bracer - Lesser Stamina',
    slot: 'Wrist', skill: 130, stats: { sta: 4 }, effectText: '+4 Stamina',
    srcKind: 'trainer', srcText: 'Journeyman Enchanting Trainer (Skill 130)',
  },
  {
    id: 'wrist_lesser_agi', name: 'Lesser Agility (+4 Agi)', fullName: 'Enchant Bracer - Lesser Agility',
    slot: 'Wrist', skill: 140, stats: { agi: 4 }, effectText: '+4 Agility',
    formulaId: 249486, srcKind: 'favor',
    srcA: `Quest: Mysterious Mysticism / ${FAVOR_A}`,
    srcH: `Quest: Mysterious Mysticism / ${FAVOR_H}`,
  },
  {
    id: 'wrist_lesser_str', name: 'Lesser Strength (+4 Str)', fullName: 'Enchant Bracer - Lesser Strength',
    slot: 'Wrist', skill: 140, stats: { str: 4 }, effectText: '+4 Strength',
    formulaId: 11101, srcKind: 'vendor', boe: true,
    srcA: 'Vendor: Dalria (Astranaar, Ashenvale) · Limited Supply / AH',
    srcH: 'Vendor: Kulwia (Sun Rock Retreat, Stonetalon) · Limited Supply / AH',
  },
  {
    id: 'wrist_lesser_int', name: 'Lesser Intellect (+4 Int)', fullName: 'Enchant Bracer - Lesser Intellect',
    slot: 'Wrist', skill: 150, stats: { int: 4 }, effectText: '+4 Intellect',
    srcKind: 'trainer', srcText: 'Expert Enchanting Trainer (Skill 150)',
  },
  {
    id: 'wrist_lesser_heal', name: 'Lesser Healing (+16 Heal)', fullName: 'Enchant Bracer - Lesser Healing Power',
    slot: 'Wrist', skill: 165, stats: { heal: 16, sd: 6 }, effectText: '+16 Healing, +6 Spell Dmg',
    formulaId: 249489, srcKind: 'favor',
    srcA: `Merchant's Favor · ${FAVOR_A}`,
    srcH: `Merchant's Favor · ${FAVOR_H}`,
  },
  {
    id: 'wrist_spi', name: 'Spirit (+5 Spi)', fullName: 'Enchant Bracer - Spirit',
    slot: 'Wrist', skill: 165, stats: { spi: 5 }, effectText: '+5 Spirit',
    srcKind: 'trainer', srcText: 'Expert Enchanting Trainer (Skill 165)',
  },
  {
    id: 'wrist_sta', name: 'Stamina (+5 Sta)', fullName: 'Enchant Bracer - Stamina',
    slot: 'Wrist', skill: 170, stats: { sta: 5 }, effectText: '+5 Stamina',
    srcKind: 'trainer', srcText: 'Expert Enchanting Trainer (Skill 170)',
  },
  {
    id: 'wrist_lesser_def', name: 'Lesser Deflection (+2 Def)', fullName: 'Enchant Bracer - Lesser Deflection',
    slot: 'Wrist', skill: 170, stats: { def: 2 }, effectText: '+2 Defense',
    formulaId: 11152, srcKind: 'vendor', boe: true,
    srcText: 'Vendor: Dalria (Ashenvale) / Kulwia (Stonetalon) · Limited Supply / AH',
  },
  {
    id: 'wrist_str', name: 'Strength (+5 Str)', fullName: 'Enchant Bracer - Strength',
    slot: 'Wrist', skill: 180, stats: { str: 5 }, effectText: '+5 Strength',
    srcKind: 'trainer', srcText: 'Expert Enchanting Trainer (Skill 180)',
  },
  {
    id: 'wrist_agi', name: 'Agility (+5 Agi)', fullName: 'Enchant Bracer - Agility',
    slot: 'Wrist', skill: 190, stats: { agi: 5 }, effectText: '+5 Agility',
    formulaId: 249488, srcKind: 'favor',
    srcA: `Merchant's Favor · ${FAVOR_A}`,
    srcH: `Merchant's Favor · ${FAVOR_H}`,
  },
  {
    id: 'wrist_int', name: 'Intellect (+5 Int)', fullName: 'Enchant Bracer - Intellect',
    slot: 'Wrist', skill: 210, stats: { int: 5 }, effectText: '+5 Intellect',
    srcKind: 'trainer', srcText: 'Expert Enchanting Trainer (Skill 210)',
  },
  {
    id: 'wrist_greater_str', name: 'Greater Strength (+7 Str)', fullName: 'Enchant Bracer - Greater Strength',
    slot: 'Wrist', skill: 240, stats: { str: 7 }, effectText: '+7 Strength',
    srcKind: 'trainer', srcText: 'Artisan Enchanting Trainer (Annora, Uldaman · Skill 240)',
  },
  {
    id: 'wrist_greater_sta', name: 'Greater Stamina (+7 Sta)', fullName: 'Enchant Bracer - Greater Stamina',
    slot: 'Wrist', skill: 245, stats: { sta: 7 }, effectText: '+7 Stamina',
    srcKind: 'trainer', srcText: 'Artisan Enchanting Trainer (Annora, Uldaman · Skill 245)',
  },
  {
    id: 'wrist_def', name: 'Deflection (+3 Def)', fullName: 'Enchant Bracer - Deflection',
    slot: 'Wrist', skill: 245, stats: { def: 3 }, effectText: '+3 Defense',
    srcKind: 'trainer', srcText: 'Artisan Enchanting Trainer (Annora, Uldaman · Skill 245)',
  },
  {
    id: 'wrist_greater_int', name: 'Greater Intellect (+7 Int)', fullName: 'Enchant Bracer - Greater Intellect',
    slot: 'Wrist', skill: 255, stats: { int: 7 }, effectText: '+7 Intellect',
    formulaId: 16214, srcKind: 'drop', boe: true,
    srcText: 'Drop: Vilebranch Shadowcaster (The Hinterlands, ~1.8%) · BoE / AH',
  },
  {
    id: 'wrist_sup_sta', name: 'Superior Stamina (+9 Sta)', fullName: 'Enchant Bracer - Superior Stamina',
    slot: 'Wrist', skill: 265, stats: { sta: 9 }, effectText: '+9 Stamina (+135 HP)',
    formulaId: 16251, srcKind: 'drop', boe: true,
    srcText: 'World Drop (Lv 50+ creatures & Dungeons) · BoE / AH',
  },
  {
    id: 'wrist_mp5', name: 'Mana Regen (+4 MP5)', fullName: 'Enchant Bracer - Mana Regeneration',
    slot: 'Wrist', skill: 290, stats: { mp5: 4 }, effectText: '+4 MP5',
    formulaId: 19446, srcKind: 'rep',
    srcText: 'Vendor: Quartermaster Miranda Breechlock (EPL — Argent Dawn Revered)',
  },
  {
    id: 'wrist_sup_str', name: 'Superior Strength (+9 Str)', fullName: 'Enchant Bracer - Superior Strength',
    slot: 'Wrist', skill: 295, stats: { str: 9 }, effectText: '+9 Strength',
    formulaId: 16246, srcKind: 'drop', boe: true,
    srcText: 'Drop: Deadwind Warlock (Deadwind Pass, ~1%) · BoE / AH',
  },
  {
    id: 'wrist_heal', name: 'Healing Power (+24 Heal)', fullName: 'Enchant Bracer - Healing Power',
    slot: 'Wrist', skill: 300, stats: { heal: 24, sd: 8 }, effectText: '+24 Healing, +8 Spell Dmg',
    formulaId: 19447, srcKind: 'rep',
    srcText: 'Vendor: Quartermaster Miranda Breechlock (EPL — Argent Dawn Revered)',
  },
  {
    id: 'wrist_greater_sp', name: 'Greater Spellpower (+16 SP)', fullName: 'Enchant Bracer - Greater Spellpower',
    slot: 'Wrist', skill: 300, stats: { sp: 16 }, effectText: '+16 Spell Power',
    formulaId: 274401, srcKind: 'favor',
    srcA: `240 Merchant's Favor · ${FAVOR_A}`,
    srcH: `240 Merchant's Favor · ${FAVOR_H}`,
  },
  {
    id: 'wrist_sup_int', name: 'Superior Intellect (+9 Int)', fullName: 'Enchant Bracer - Superior Intellect',
    slot: 'Wrist', skill: 300, stats: { int: 9 }, effectText: '+9 Intellect',
    formulaId: 249538, srcKind: 'favor',
    srcA: `240 Merchant's Favor · ${FAVOR_A}`,
    srcH: `240 Merchant's Favor · ${FAVOR_H}`,
  },
  {
    id: 'wrist_sup_def', name: 'Superior Deflection (+5 Def)', fullName: 'Enchant Bracer - Superior Deflection',
    slot: 'Wrist', skill: 300, stats: { def: 5 }, effectText: '+5 Defense',
    formulaId: 249539, srcKind: 'favor',
    srcA: `240 Merchant's Favor · ${FAVOR_A}`,
    srcH: `240 Merchant's Favor · ${FAVOR_H}`,
  },

  // ==========================================================================
  // HANDS / GLOVES (Skill 200–300 — Forever buffed +7/+10/+15 Str/Agi + Arcane/Nature/Holy!)
  // ==========================================================================
  {
    id: 'hands_str', name: 'Strength (+7 Str)', fullName: 'Enchant Gloves - Strength',
    slot: 'Hands', skill: 200, stats: { str: 7 }, effectText: '+7 Strength',
    srcKind: 'trainer', srcText: 'Expert Enchanting Trainer (Skill 200)',
  },
  {
    id: 'hands_agi', name: 'Agility (+7 Agi)', fullName: 'Enchant Gloves - Agility',
    slot: 'Hands', skill: 210, stats: { agi: 7 }, effectText: '+7 Agility',
    srcKind: 'trainer', srcText: 'Expert Enchanting Trainer (Skill 210)',
  },
  {
    id: 'hands_haste', name: 'Minor Haste (+1% Haste)', fullName: 'Enchant Gloves - Minor Haste',
    slot: 'Hands', skill: 250, stats: { haste: 1 }, effectText: '+1% Haste',
    formulaId: 11225, srcKind: 'drop', boe: true,
    srcText: 'World Drop (Lv 45–56 creatures) · BoE / AH',
  },
  {
    id: 'hands_greater_agi', name: 'Greater Agility (+10 Agi)', fullName: 'Enchant Gloves - Greater Agility',
    slot: 'Hands', skill: 270, stats: { agi: 10 }, effectText: '+10 Agility',
    formulaId: 16219, srcKind: 'drop', boe: true,
    srcText: 'Drop: Legashi Rogue (Azshara, ~1.2%) · BoE / AH',
  },
  {
    id: 'hands_greater_str', name: 'Greater Strength (+10 Str)', fullName: 'Enchant Gloves - Greater Strength',
    slot: 'Hands', skill: 295, stats: { str: 10 }, effectText: '+10 Strength',
    formulaId: 16244, srcKind: 'drop', boe: true,
    srcText: 'Drop: Spirestone Mystic (Lower Blackrock Spire, ~1.8%) · BoE / AH',
  },
  {
    id: 'hands_sup_str', name: 'Superior Strength (+15 Str)', fullName: 'Enchant Gloves - Superior Strength',
    slot: 'Hands', skill: 300, stats: { str: 15 }, effectText: '+15 Strength',
    formulaId: 274398, srcKind: 'favor',
    srcA: `240 Merchant's Favor · ${FAVOR_A}`,
    srcH: `240 Merchant's Favor · ${FAVOR_H}`,
  },
  {
    id: 'hands_arcane', name: 'Arcane Power (+20 Arcane)', fullName: 'Enchant Gloves - Arcane Power',
    slot: 'Hands', skill: 300, stats: { asp: 20 }, effectText: '+20 Arcane Spell Dmg',
    formulaId: 249534, srcKind: 'favor',
    srcA: `240 Merchant's Favor · ${FAVOR_A}`,
    srcH: `240 Merchant's Favor · ${FAVOR_H}`,
  },
  {
    id: 'hands_nature', name: 'Natural Power (+20 Nature)', fullName: 'Enchant Gloves - Natural Power',
    slot: 'Hands', skill: 300, stats: { nsp: 20 }, effectText: '+20 Nature Spell Dmg',
    formulaId: 249535, srcKind: 'favor',
    srcA: `240 Merchant's Favor · ${FAVOR_A}`,
    srcH: `240 Merchant's Favor · ${FAVOR_H}`,
  },
  {
    id: 'hands_holy', name: 'Holy Power (+20 Holy)', fullName: 'Enchant Gloves - Holy Power',
    slot: 'Hands', skill: 300, stats: { hsp: 20 }, effectText: '+20 Holy Spell Dmg',
    formulaId: 249536, srcKind: 'favor',
    srcA: `240 Merchant's Favor · ${FAVOR_A}`,
    srcH: `240 Merchant's Favor · ${FAVOR_H}`,
  },

  // ==========================================================================
  // FEET / BOOTS (Skill 125–295)
  // ==========================================================================
  {
    id: 'feet_minor_sta', name: 'Minor Stamina (+3 Sta)', fullName: 'Enchant Boots - Minor Stamina',
    slot: 'Feet', skill: 125, stats: { sta: 3 }, effectText: '+3 Stamina',
    srcKind: 'trainer', srcText: 'Journeyman Enchanting Trainer (Skill 125)',
  },
  {
    id: 'feet_minor_agi', name: 'Minor Agility (+3 Agi)', fullName: 'Enchant Boots - Minor Agility',
    slot: 'Feet', skill: 125, stats: { agi: 3 }, effectText: '+3 Agility',
    formulaId: 6377, srcKind: 'vendor', boe: true,
    srcA: 'Vendor: Zixil (Hillsbrad Foothills) · Limited Supply / AH',
    srcH: 'Vendor: Nata Dawnstrider (Thunder Bluff) · Limited Supply / AH',
  },
  {
    id: 'feet_lesser_agi', name: 'Lesser Agility (+3 Agi)', fullName: 'Enchant Boots - Lesser Agility',
    slot: 'Feet', skill: 160, stats: { agi: 3 }, effectText: '+3 Agility',
    srcKind: 'trainer', srcText: 'Expert Enchanting Trainer (Skill 160)',
  },
  {
    id: 'feet_lesser_sta', name: 'Lesser Stamina (+4 Sta)', fullName: 'Enchant Boots - Lesser Stamina',
    slot: 'Feet', skill: 170, stats: { sta: 4 }, effectText: '+4 Stamina',
    srcKind: 'trainer', srcText: 'Expert Enchanting Trainer (Skill 170)',
  },
  {
    id: 'feet_lesser_spi', name: 'Lesser Spirit (+3 Spi)', fullName: 'Enchant Boots - Lesser Spirit',
    slot: 'Feet', skill: 190, stats: { spi: 3 }, effectText: '+3 Spirit',
    formulaId: 11167, srcKind: 'drop', boe: true,
    srcText: 'World Drop (Lv 35–45 creatures) · BoE / AH',
  },
  {
    id: 'feet_sta', name: 'Stamina (+5 Sta)', fullName: 'Enchant Boots - Stamina',
    slot: 'Feet', skill: 215, stats: { sta: 5 }, effectText: '+5 Stamina',
    srcKind: 'trainer', srcText: 'Expert Enchanting Trainer (Skill 215)',
  },
  {
    id: 'feet_minor_speed', name: 'Minor Speed (+4% Speed)', fullName: 'Enchant Boots - Minor Speed',
    slot: 'Feet', skill: 225, stats: { speed: 4 }, effectText: '+4% Movement Speed',
    srcKind: 'trainer', srcText: 'Artisan Enchanting Trainer (Annora, Uldaman · Skill 225)',
  },
  {
    id: 'feet_agi', name: 'Agility (+5 Agi)', fullName: 'Enchant Boots - Agility',
    slot: 'Feet', skill: 235, stats: { agi: 5 }, effectText: '+5 Agility',
    srcKind: 'trainer', srcText: 'Artisan Enchanting Trainer (Annora, Uldaman · Skill 235)',
  },
  {
    id: 'feet_greater_sta', name: 'Greater Stamina (+7 Sta)', fullName: 'Enchant Boots - Greater Stamina',
    slot: 'Feet', skill: 260, stats: { sta: 7 }, effectText: '+7 Stamina (+105 HP)',
    formulaId: 16215, srcKind: 'drop', boe: true,
    srcText: 'World Drop (Lv 50+ creatures & Dungeons) · BoE / AH',
  },
  {
    id: 'feet_spi', name: 'Spirit (+5 Spi)', fullName: 'Enchant Boots - Spirit',
    slot: 'Feet', skill: 275, stats: { spi: 5 }, effectText: '+5 Spirit',
    formulaId: 16220, srcKind: 'drop', boe: true,
    srcText: 'World Drop (Lv 52+ creatures) · BoE / AH',
  },
  {
    id: 'feet_greater_agi', name: 'Greater Agility (+7 Agi)', fullName: 'Enchant Boots - Greater Agility',
    slot: 'Feet', skill: 295, stats: { agi: 7 }, effectText: '+7 Agility',
    formulaId: 16245, srcKind: 'drop', boe: true,
    srcText: 'Drop: Timbermaw Shaman / World Drop (Lv 55+) · BoE / AH',
  },

  // ==========================================================================
  // SHIELD (OffHand when wielding a Shield — Skill 105–300)
  // ==========================================================================
  {
    id: 'sh_minor_sta', name: 'Minor Stamina (+3 Sta)', fullName: 'Enchant Shield - Minor Stamina',
    slot: 'Shield', skill: 105, stats: { sta: 3 }, effectText: '+3 Stamina',
    srcKind: 'trainer', srcText: 'Journeyman Enchanting Trainer (Skill 105)',
  },
  {
    id: 'sh_lesser_spi', name: 'Lesser Spirit (+3 Spi)', fullName: 'Enchant Shield - Lesser Spirit',
    slot: 'Shield', skill: 130, stats: { spi: 3 }, effectText: '+3 Spirit',
    srcKind: 'trainer', srcText: 'Journeyman Enchanting Trainer (Skill 130)',
  },
  {
    id: 'sh_lesser_sta', name: 'Lesser Stamina (+4 Sta)', fullName: 'Enchant Shield - Lesser Stamina',
    slot: 'Shield', skill: 155, stats: { sta: 4 }, effectText: '+4 Stamina',
    srcKind: 'trainer', srcText: 'Expert Enchanting Trainer (Skill 155)',
  },
  {
    id: 'sh_spi', name: 'Spirit (+5 Spi)', fullName: 'Enchant Shield - Spirit',
    slot: 'Shield', skill: 180, stats: { spi: 5 }, effectText: '+5 Spirit',
    srcKind: 'trainer', srcText: 'Expert Enchanting Trainer (Skill 180)',
  },
  {
    id: 'sh_lesser_blk', name: 'Lesser Block (+2% Block)', fullName: 'Enchant Shield - Lesser Block',
    slot: 'Shield', skill: 195, stats: { blk: 2 }, effectText: '+2% Block Chance',
    formulaId: 11168, srcKind: 'drop', boe: true,
    srcText: 'World Drop (Lv 35–48 creatures) · BoE / AH',
  },
  {
    id: 'sh_sta', name: 'Stamina (+5 Sta)', fullName: 'Enchant Shield - Stamina',
    slot: 'Shield', skill: 210, stats: { sta: 5 }, effectText: '+5 Stamina',
    srcKind: 'trainer', srcText: 'Expert Enchanting Trainer (Skill 210)',
  },
  {
    id: 'sh_greater_sta', name: 'Greater Stamina (+9 Sta)', fullName: 'Enchant Shield - Greater Stamina',
    slot: 'Shield', skill: 265, stats: { sta: 9 }, effectText: '+9 Stamina (+135 HP)',
    formulaId: 16217, srcKind: 'vendor', boe: true,
    srcA: "Vendor: Mythrin'dir (Darnassus) · Limited Supply / AH",
    srcH: 'Vendor: Daniel Bartlett (Undercity) · Limited Supply / AH',
  },
  {
    id: 'sh_sup_spi', name: 'Superior Spirit (+9 Spi)', fullName: 'Enchant Shield - Superior Spirit',
    slot: 'Shield', skill: 280, stats: { spi: 9 }, effectText: '+9 Spirit',
    formulaId: 16222, srcKind: 'drop', boe: true,
    srcText: 'World Drop (Lv 55+ creatures) · BoE / AH',
  },
  {
    id: 'sh_exc_sta', name: 'Excellent Stamina (+12 Sta)', fullName: 'Enchant Shield - Excellent Stamina',
    slot: 'Shield', skill: 300, stats: { sta: 12 }, effectText: '+12 Stamina (+180 HP)',
    formulaId: 274395, srcKind: 'favor',
    srcA: `240 Merchant's Favor · ${FAVOR_A}`,
    srcH: `240 Merchant's Favor · ${FAVOR_H}`,
  },
  {
    id: 'sh_crit', name: 'Critical Strike (+1% Crit)', fullName: 'Enchant Shield - Critical Strike',
    slot: 'Shield', skill: 300, stats: { crit: 1 }, effectText: '+1% Unified Crit',
    formulaId: 274400, srcKind: 'favor',
    srcA: `240 Merchant's Favor · ${FAVOR_A}`,
    srcH: `240 Merchant's Favor · ${FAVOR_H}`,
  },
  {
    id: 'sh_law_nature', name: 'Law of Nature (+30 SP / +55 Heal)', fullName: 'Enchant Shield - Law of Nature',
    slot: 'Shield', skill: 300, stats: { sp: 30, heal: 25 }, effectText: '+30 Spell Power & +55 Healing',
    formulaId: 228982, srcKind: 'rep',
    srcText: 'Vendor: Meilosh (Felwood — Timbermaw Hold Revered)',
  },

  // ==========================================================================
  // HELD IN OFF-HAND (New in WoW: Forever — Skill 300)
  // ==========================================================================
  {
    id: 'oh_wisdom', name: 'Wisdom (+6 Int, +5 Spi)', fullName: 'Enchant Off-Hand - Wisdom',
    slot: 'OffHand', skill: 300, stats: { int: 6, spi: 5 }, effectText: '+6 Intellect, +5 Spirit',
    formulaId: 274393, srcKind: 'favor',
    srcA: `240 Merchant's Favor · ${FAVOR_A}`,
    srcH: `240 Merchant's Favor · ${FAVOR_H}`,
  },
  {
    id: 'oh_sup_int', name: 'Superior Intellect (+9 Int)', fullName: 'Enchant Off-Hand - Superior Intellect',
    slot: 'OffHand', skill: 300, stats: { int: 9 }, effectText: '+9 Intellect',
    formulaId: 274391, srcKind: 'favor',
    srcA: `240 Merchant's Favor · ${FAVOR_A}`,
    srcH: `240 Merchant's Favor · ${FAVOR_H}`,
  },
  {
    id: 'oh_exc_spi', name: 'Excellent Spirit (+12 Spi)', fullName: 'Enchant Off-Hand - Excellent Spirit',
    slot: 'OffHand', skill: 300, stats: { spi: 12 }, effectText: '+12 Spirit',
    formulaId: 274392, srcKind: 'favor',
    srcA: `240 Merchant's Favor · ${FAVOR_A}`,
    srcH: `240 Merchant's Favor · ${FAVOR_H}`,
  },

  // ==========================================================================
  // WEAPON — 1H & 2H MELEE WEAPONS (Skill 90–300)
  // ==========================================================================
  {
    id: 'wep_minor_strike', name: 'Minor Striking (+1 Dmg)', fullName: 'Enchant Weapon - Minor Striking',
    slot: 'Weapon', skill: 90, stats: { wdmg: 1 }, effectText: '+1 Weapon Damage',
    srcKind: 'trainer', srcText: 'Journeyman Enchanting Trainer (Skill 90)',
  },
  {
    id: 'wep_lesser_strike', name: 'Lesser Striking (+2 Dmg)', fullName: 'Enchant Weapon - Lesser Striking',
    slot: 'Weapon', skill: 140, stats: { wdmg: 2 }, effectText: '+2 Weapon Damage',
    srcKind: 'trainer', srcText: 'Journeyman Enchanting Trainer (Skill 140)',
  },
  {
    id: 'wep_revelation', name: 'Revelation (Spell Crit Proc)', fullName: 'Enchant Weapon - Revelation',
    slot: 'Weapon', skill: 140, stats: {}, proc: 'revelation', effectText: 'Proc: Next direct spell +100% Crit',
    formulaId: 249481, srcKind: 'favor',
    srcA: `45 Merchant's Favor · ${FAVOR_A}`,
    srcH: `45 Merchant's Favor · ${FAVOR_H}`,
  },
  {
    id: 'wep_insight', name: 'Insight (+100% Spirit Proc)', fullName: 'Enchant Weapon - Insight',
    slot: 'Weapon', skill: 140, stats: {}, proc: 'insight', effectText: 'Proc on cast: +100% Spirit (10s)',
    formulaId: 249479, srcKind: 'favor',
    srcA: `45 Merchant's Favor · ${FAVOR_A}`,
    srcH: `45 Merchant's Favor · ${FAVOR_H}`,
  },
  {
    id: 'wep_recovery', name: 'Recovery (5% HP Heal Proc)', fullName: 'Enchant Weapon - Recovery',
    slot: 'Weapon', skill: 140, stats: {}, proc: 'recovery', effectText: 'On Dodged/Parried: Heal 5% HP',
    formulaId: 249480, srcKind: 'favor',
    srcA: `45 Merchant's Favor · ${FAVOR_A}`,
    srcH: `45 Merchant's Favor · ${FAVOR_H}`,
  },
  {
    id: 'wep_strike', name: 'Striking (+3 Dmg)', fullName: 'Enchant Weapon - Striking',
    slot: 'Weapon', skill: 195, stats: { wdmg: 3 }, effectText: '+3 Weapon Damage',
    srcKind: 'trainer', srcText: 'Expert Enchanting Trainer (Skill 195)',
  },
  {
    id: 'wep_greater_strike', name: 'Greater Striking (+4 Dmg)', fullName: 'Enchant Weapon - Greater Striking',
    slot: 'Weapon', skill: 245, stats: { wdmg: 4 }, effectText: '+4 Weapon Damage',
    srcKind: 'trainer', srcText: 'Artisan Enchanting Trainer (Annora, Uldaman · Skill 245)',
  },
  {
    id: 'wep_fiery', name: 'Fiery Weapon (40 Fire Proc)', fullName: 'Enchant Weapon - Fiery Weapon',
    slot: 'Weapon', skill: 265, stats: {}, proc: 'fiery', effectText: 'Proc: 40 Fire damage (~6 PPM)',
    formulaId: 16249, srcKind: 'drop', boe: true,
    srcText: 'Drop: Pyromancer Loregrain (Blackrock Depths, ~33%) · BoE / AH',
  },
  {
    id: 'wep_agi', name: 'Agility (+15 Agi)', fullName: 'Enchant Weapon - Agility',
    slot: 'Weapon', skill: 290, stats: { agi: 15 }, effectText: '+15 Agility',
    formulaId: 19445, srcKind: 'rep',
    srcText: 'Vendor: Meilosh (Felwood — Timbermaw Hold Honored)',
  },
  {
    id: 'wep_str', name: 'Strength (+15 Str)', fullName: 'Enchant Weapon - Strength',
    slot: 'Weapon', skill: 290, stats: { str: 15 }, effectText: '+15 Strength',
    formulaId: 19444, srcKind: 'rep',
    srcText: 'Vendor: Lokhtos Darkbargainer (BRD — Thorium Brotherhood Friendly)',
  },
  {
    id: 'wep_sup_strike', name: 'Superior Striking (+5 Dmg)', fullName: 'Enchant Weapon - Superior Striking',
    slot: 'Weapon', skill: 300, stats: { wdmg: 5 }, effectText: '+5 Weapon Damage',
    formulaId: 16250, srcKind: 'drop', boe: true,
    srcText: 'Drop: Spirestone Warlord (Lower Blackrock Spire, ~2%) · BoE / AH',
  },
  {
    id: 'wep_lifesteal', name: 'Lifestealing (30 Shadow/Heal)', fullName: 'Enchant Weapon - Lifestealing',
    slot: 'Weapon', skill: 300, stats: {}, proc: 'lifestealing', effectText: 'Proc: Steal 30 life (~6 PPM)',
    formulaId: 16254, srcKind: 'drop', boe: true,
    srcText: 'Drop: Spectral Researcher (Scholomance, ~1%) · BoE / AH',
  },
  {
    id: 'wep_crusader', name: 'Crusader (+100 Str Proc)', fullName: 'Enchant Weapon - Crusader',
    slot: 'Weapon', skill: 300, stats: {}, proc: 'crusader', effectText: 'Proc: +100 Str (15s) & ~100 Heal',
    formulaId: 16252, srcKind: 'drop', boe: true,
    srcText: 'Drop: Scarlet Spellbinder (Western Plaguelands, ~0.25%) · BoE / AH',
  },
  {
    id: 'wep_mighty_int', name: 'Mighty Intellect (+22 Int)', fullName: 'Enchant Weapon - Mighty Intellect',
    slot: 'Weapon', skill: 300, stats: { int: 22 }, effectText: '+22 Intellect',
    formulaId: 19449, srcKind: 'rep',
    srcText: 'Vendor: Lokhtos Darkbargainer (BRD — Thorium Brotherhood Revered)',
  },
  {
    id: 'wep_mighty_spi', name: 'Mighty Spirit (+20 Spi)', fullName: 'Enchant Weapon - Mighty Spirit',
    slot: 'Weapon', skill: 300, stats: { spi: 20 }, effectText: '+20 Spirit',
    formulaId: 19448, srcKind: 'rep',
    srcText: 'Vendor: Lokhtos Darkbargainer (BRD — Thorium Brotherhood Honored)',
  },

  // ==========================================================================
  // TWO-HANDED WEAPON (Skill 100–300 — includes Forever 2H Spellblasting / Mighty SP & Heal!)
  // ==========================================================================
  {
    id: '2h_minor_imp', name: 'Minor Impact (+2 Dmg)', fullName: 'Enchant 2H Weapon - Minor Impact',
    slot: 'TwoHand', skill: 100, stats: { wdmg: 2 }, effectText: '+2 Weapon Damage',
    srcKind: 'trainer', srcText: 'Journeyman Enchanting Trainer (Skill 100)',
  },
  {
    id: '2h_lesser_int', name: 'Lesser Intellect (+3 Int)', fullName: 'Enchant 2H Weapon - Lesser Intellect',
    slot: 'TwoHand', skill: 100, stats: { int: 3 }, effectText: '+3 Intellect',
    formulaId: 6349, srcKind: 'vendor', boe: true,
    srcA: 'Vendor: Kania (Stormwind) / Dalria (Ashenvale) · Limited Supply / AH',
    srcH: 'Vendor: Nata Dawnstrider (Thunder Bluff) · Limited Supply / AH',
  },
  {
    id: '2h_lesser_spi', name: 'Lesser Spirit (+3 Spi)', fullName: 'Enchant 2H Weapon - Lesser Spirit',
    slot: 'TwoHand', skill: 110, stats: { spi: 3 }, effectText: '+3 Spirit',
    formulaId: 11038, srcKind: 'drop', boe: true,
    srcText: 'World Drop / Lockboxes (Lv 15–30) · BoE / AH',
  },
  {
    id: '2h_lesser_imp', name: 'Lesser Impact (+3 Dmg)', fullName: 'Enchant 2H Weapon - Lesser Impact',
    slot: 'TwoHand', skill: 145, stats: { wdmg: 3 }, effectText: '+3 Weapon Damage',
    srcKind: 'trainer', srcText: 'Journeyman Enchanting Trainer (Skill 145)',
  },
  {
    id: '2h_imp', name: 'Impact (+5 Dmg)', fullName: 'Enchant 2H Weapon - Impact',
    slot: 'TwoHand', skill: 200, stats: { wdmg: 5 }, effectText: '+5 Weapon Damage',
    srcKind: 'trainer', srcText: 'Expert Enchanting Trainer (Skill 200)',
  },
  {
    id: '2h_lesser_agi', name: 'Lesser Agility (+15 Agi)', fullName: 'Enchant 2H Weapon - Lesser Agility',
    slot: 'TwoHand', skill: 210, stats: { agi: 15 }, effectText: '+15 Agility',
    formulaId: 249511, srcKind: 'favor',
    srcA: `Merchant's Favor · ${FAVOR_A}`,
    srcH: `Merchant's Favor · ${FAVOR_H}`,
  },
  {
    id: '2h_lesser_str', name: 'Lesser Strength (+15 Str)', fullName: 'Enchant 2H Weapon - Lesser Strength',
    slot: 'TwoHand', skill: 220, stats: { str: 15 }, effectText: '+15 Strength',
    formulaId: 249513, srcKind: 'favor',
    srcA: `Merchant's Favor · ${FAVOR_A}`,
    srcH: `Merchant's Favor · ${FAVOR_H}`,
  },
  {
    id: '2h_greater_imp', name: 'Greater Impact (+7 Dmg)', fullName: 'Enchant 2H Weapon - Greater Impact',
    slot: 'TwoHand', skill: 240, stats: { wdmg: 7 }, effectText: '+7 Weapon Damage',
    srcKind: 'trainer', srcText: 'Artisan Enchanting Trainer (Annora, Uldaman · Skill 240)',
  },
  {
    id: '2h_agi', name: '2H Agility (+25 Agi)', fullName: 'Enchant 2H Weapon - Agility',
    slot: 'TwoHand', skill: 290, stats: { agi: 25 }, effectText: '+25 Agility',
    formulaId: 22392, srcKind: 'rep',
    srcText: 'Vendor: Meilosh (Felwood — Timbermaw Hold Friendly)',
  },
  {
    id: '2h_str', name: '2H Strength (+25 Str)', fullName: 'Enchant 2H Weapon - Strength',
    slot: 'TwoHand', skill: 290, stats: { str: 25 }, effectText: '+25 Strength',
    formulaId: 249523, srcKind: 'favor',
    srcA: `Merchant's Favor · ${FAVOR_A}`,
    srcH: `Merchant's Favor · ${FAVOR_H}`,
  },
  {
    id: '2h_sup_imp', name: 'Superior Impact (+9 Dmg)', fullName: 'Enchant 2H Weapon - Superior Impact',
    slot: 'TwoHand', skill: 295, stats: { wdmg: 9 }, effectText: '+9 Weapon Damage',
    formulaId: 16247, srcKind: 'drop', boe: true,
    srcText: 'Drop: Blackhand Elite (Upper Blackrock Spire, ~1.5%) · BoE / AH',
  },
  {
    id: '2h_major_int', name: 'Major Intellect (+9 Int)', fullName: 'Enchant 2H Weapon - Major Intellect',
    slot: 'TwoHand', skill: 300, stats: { int: 9 }, effectText: '+9 Intellect',
    formulaId: 16255, srcKind: 'drop', boe: true,
    srcText: 'Drop: Crimson Sorcerer (Stratholme Live, ~1.5%) · BoE / AH',
  },
  {
    id: '2h_mighty_sp', name: 'Mighty Spell Power (+55 SP)', fullName: 'Enchant 2H Weapon - Mighty Spell Power',
    slot: 'TwoHand', skill: 300, stats: { sp: 55 }, effectText: '+55 Spell Power',
    formulaId: 249525, srcKind: 'favor',
    srcA: `240 Merchant's Favor · ${FAVOR_A}`,
    srcH: `240 Merchant's Favor · ${FAVOR_H}`,
  },
  {
    id: '2h_mighty_heal', name: 'Mighty Healing (+100 Heal)', fullName: 'Enchant 2H Weapon - Mighty Healing Power',
    slot: 'TwoHand', skill: 300, stats: { heal: 100, sd: 34 }, effectText: '+100 Healing, +34 Spell Dmg',
    formulaId: 249526, srcKind: 'favor',
    srcA: `240 Merchant's Favor · ${FAVOR_A}`,
    srcH: `240 Merchant's Favor · ${FAVOR_H}`,
  },
  {
    id: '2h_spellblasting', name: 'Spellblasting (+65 SP)', fullName: 'Enchant 2H Weapon - Spellblasting',
    slot: 'TwoHand', skill: 300, stats: { sp: 65 }, effectText: '+65 Spell Power',
    formulaId: 274394, srcKind: 'favor',
    srcA: `240 Merchant's Favor · ${FAVOR_A}`,
    srcH: `240 Merchant's Favor · ${FAVOR_H}`,
  },
];

export function getEnchantingTierLabel(skill) {
  if (skill <= 75) return 'Apprentice';
  if (skill <= 150) return 'Journeyman';
  if (skill <= 225) return 'Expert';
  return 'Artisan';
}

export function formatEnchantSource(ench, faction = 'A') {
  if (!ench) return '';
  if (faction === 'H' && ench.srcH) return ench.srcH;
  if (faction === 'A' && ench.srcA) return ench.srcA;
  return ench.srcText || ench.srcA || ench.srcH || 'Enchanting Trainer';
}

/**
 * Determines effective Enchanting skill level:
 *  - If Enchanting profession is selected -> strictly uses user's enchantingLevel slider (1–300)
 *  - Else if Character Level === 60 -> automatically uses full 300 skill (endgame town enchants)
 *  - Else -> 0 (no enchants applied)
 */
export function getEffectiveEnchantingSkill({ level, enabledProfessions, enchantingLevel = 300 }) {
  const hasEnchanting = enabledProfessions instanceof Set
    ? enabledProfessions.has('Enchanting')
    : Array.isArray(enabledProfessions) && enabledProfessions.includes('Enchanting');
  if (hasEnchanting) {
    return {
      skill: Math.max(1, Math.min(300, Math.round(enchantingLevel || 1))),
      mode: 'slider',
    };
  }
  if ((level || 1) >= 60) {
    return { skill: 300, mode: 'level60' };
  }
  return { skill: 0, mode: 'off' };
}

/**
 * Evaluates a single enchant for a specific equipped item, slot, spec weights, and combat cadence.
 */
export function evaluateEnchant(ench, item, slotKey, weights, combatProfile) {
  const effectiveStats = { ...(ench.stats || {}) };
  let power = scoreStatBundle(ench.stats, weights);
  let procDps = 0;
  let evalTag = '';

  // Flat weapon damage (+1..+9 dmg) converts to melee DPS by swing speed + instant hits
  if (ench.stats?.wdmg && combatProfile?.isMelee && !combatProfile?.isFeral) {
    const spd = Math.max(1.2, item?.spd || 2.6);
    const swingsPerSec = (1 / spd) * (combatProfile.hasteMult || 1) * (1 + (combatProfile.extraAttackRate || 0));
    const dpsGain = ench.stats.wdmg * (slotKey === 'OffHand' ? swingsPerSec * 0.55 : (swingsPerSec + (combatProfile.instantHitsPerSec || 0)));
    procDps += dpsGain;
    power += dpsGain * Math.max(3.5, weights.dps || 7.5);
  }

  // Movement speed utility on Boots (Minor Speed +4% in WoW: Forever)
  if (ench.stats?.speed) {
    power += ench.stats.speed * 1.4;
  }

  // Proc-based Enchants (Crusader, Fiery, Lifestealing, Revelation, Insight, Recovery, Absorption)
  if (ench.proc && combatProfile) {
    const spd = Math.max(1.2, item?.spd || 2.6);
    const baseSwings = (1 / spd) * (combatProfile.hasteMult || 1);
    const meleeHits = (slotKey === 'OffHand'
      ? baseSwings * 0.85
      : baseSwings + (combatProfile.instantHitsPerSec || 0)) * (1 + (combatProfile.extraAttackRate || 0));
    const dpsWeight = Math.max(3.0, weights.dps || 7.5);

    if (ench.proc === 'crusader' && combatProfile.isMelee && combatProfile.canTriggerWeaponProcs) {
      // ~1.25 PPM scaled by weapon speed + extra attacks (Windfury/Stormstrike/Flurry!)
      const procsPerSec = meleeHits * Math.min(0.16, (1.25 * spd) / 60);
      const uptime = Math.min(0.78, 1 - Math.exp(-procsPerSec * 15));
      const avgStr = Math.round(100 * uptime);
      effectiveStats.str = (effectiveStats.str || 0) + avgStr;
      power += avgStr * Math.max(1.4, weights.str || 1.5);
      // Modest bonus for self-heal in tank/leveling contexts
      if (combatProfile.isTank) power += 100 * procsPerSec * 1.4;
      evalTag = `~+${avgStr} Avg Str (${Math.round(uptime * 100)}% up)`;
    } else if (ench.proc === 'fiery' && combatProfile.isMelee && combatProfile.canTriggerWeaponProcs) {
      // ~6 PPM baseline; flat 40 Fire damage doesn't scale with AP/crits/Windfury crit bursts
      const procsPerSec = meleeHits * Math.min(0.26, (5.5 * spd) / 60);
      const fdps = procsPerSec * 40 * 0.82;
      procDps += fdps;
      power += fdps * dpsWeight * 0.58;
      evalTag = `Fiery Proc: +${fdps.toFixed(1)} DPS`;
    } else if (ench.proc === 'lifestealing' && combatProfile.isMelee && combatProfile.canTriggerWeaponProcs) {
      const procsPerSec = meleeHits * Math.min(0.26, (5.5 * spd) / 60);
      const ldps = procsPerSec * 30 * 0.85;
      procDps += ldps;
      power += ldps * dpsWeight * 0.52 + (combatProfile.isTank ? ldps * 1.6 : 0);
      evalTag = `Lifesteal: +${ldps.toFixed(1)} DPS/HPS`;
    } else if (ench.proc === 'revelation' && combatProfile.isCaster) {
      // Direct spell non-crit triggers +100% crit on next spell (~+3.5–4.5% effective spell crit!)
      const effCrit = combatProfile.level >= 55 ? 3.2 : 4.2;
      effectiveStats.crit = (effectiveStats.crit || 0) + effCrit;
      power += effCrit * (weights.crit || 14);
      evalTag = `~+${effCrit}% Eff. Spell Crit`;
    } else if (ench.proc === 'insight' && (combatProfile.isHealer || combatProfile.isCaster)) {
      // +100% Spirit for 10s on cast -> strong MP5 regen for healers & spirit casters
      const eqMp5 = combatProfile.isHealer ? 11 : 5;
      effectiveStats.mp5 = (effectiveStats.mp5 || 0) + eqMp5;
      power += eqMp5 * (weights.mp5 || 1.2);
      evalTag = `Spirit Proc: ~+${eqMp5} MP5`;
    } else if (ench.proc === 'recovery' && (combatProfile.isTank || (combatProfile.isMelee && combatProfile.level < 58))) {
      // 5% max HP heal on dodge/parry (10s ICD) -> great leveling/tanking sustain
      const hps = combatProfile.isTank ? 12 : 7;
      power += hps * (combatProfile.isTank ? 2.6 : 1.5);
      evalTag = `Recovery Sustain: ~+${hps} HPS`;
    } else if (ench.proc === 'absorption' && (combatProfile.isTank || combatProfile.level < 55)) {
      const mit = combatProfile.isTank ? 7.5 : 4.5;
      power += mit * (combatProfile.isTank ? 2.8 : 1.2);
      evalTag = `Absorb Shield: ~${mit.toFixed(1)} HPS`;
    }
  }

  return {
    power: +Math.max(0, power).toFixed(2),
    procDps: +procDps.toFixed(1),
    effectiveStats,
    evalTag,
  };
}

/**
 * Returns eligible enchant slot categories for a given equipped slot & item.
 */
function getEligibleEnchantSlots(slotKey, item) {
  if (!item) return [];
  if (slotKey === 'Neck') return ['Neck'];
  if (slotKey === 'Back') return ['Back'];
  if (slotKey === 'Chest') return ['Chest'];
  if (slotKey === 'Wrist') return ['Wrist'];
  if (slotKey === 'Hands') return ['Hands'];
  if (slotKey === 'Feet') return ['Feet'];
  if (slotKey === 'MainHand') {
    return item.slot === 'Two-Hand' ? ['TwoHand', 'Weapon'] : ['Weapon'];
  }
  if (slotKey === 'OffHand') {
    if (item.slot === 'Shield') return ['Shield'];
    if (item.slot === 'Held In Off-hand') return ['OffHand'];
    if (item.cls === 'Weapon') return ['Weapon'];
  }
  return [];
}

/**
 * Computes the best + alternate enchants for every enchantable slot in `equippedMap`,
 * strictly restricted to `effectiveSkill` (1–300), respecting any per-slot user overrides.
 */
export function selectEnchantsForEquipment(
  equippedMap,
  { faction = 'A', effectiveSkill = 0, overrides = {} },
  weights,
  combatProfile
) {
  if (effectiveSkill <= 0) {
    return { bySlot: {}, totalStats: {}, totalProcDps: 0, totalPower: 0 };
  }

  const mhIs2H = equippedMap?.MainHand?.item?.slot === 'Two-Hand';
  const bySlot = {};
  const totalStats = {};
  let totalProcDps = 0;
  let totalPower = 0;

  for (const [slotKey, entry] of Object.entries(equippedMap || {})) {
    if (!entry?.item) continue;
    if (slotKey === 'OffHand' && mhIs2H) continue;

    const validSlots = getEligibleEnchantSlots(slotKey, entry.item);
    if (!validSlots.length) continue;

    const candidates = [];
    for (const ench of FOREVER_ENCHANTS) {
      if (ench.skill > effectiveSkill) continue;
      if (!validSlots.includes(ench.slot)) continue;
      const evalRes = evaluateEnchant(ench, entry.item, slotKey, weights, combatProfile);
      if (evalRes.power <= 0.1) continue;
      candidates.push({
        ...ench,
        sourceText: formatEnchantSource(ench, faction),
        power: evalRes.power,
        procDps: evalRes.procDps,
        effectiveStats: evalRes.effectiveStats,
        evalTag: evalRes.evalTag,
      });
    }

    if (!candidates.length) continue;

    candidates.sort((a, b) => b.power - a.power || b.skill - a.skill);
    const overrideId = overrides?.[slotKey];
    const selected = (overrideId && candidates.find((c) => c.id === overrideId)) || candidates[0];

    bySlot[slotKey] = {
      selected,
      options: candidates.slice(0, 6),
    };

    totalProcDps += selected.procDps || 0;
    totalPower += selected.power || 0;
    for (const [k, v] of Object.entries(selected.effectiveStats || {})) {
      totalStats[k] = (totalStats[k] || 0) + v;
    }
  }

  return {
    bySlot,
    totalStats,
    totalProcDps: +totalProcDps.toFixed(1),
    totalPower: +totalPower.toFixed(1),
  };
}
