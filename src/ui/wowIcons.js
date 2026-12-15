/**
 * World of Warcraft: Forever — In-Game Icon & Authentic WoW Tooltip Helpers
 * Loads official Blizzard icons (wow.zamimg.com) with instant Warcraft-styled
 * inline SVG fallbacks if offline or blocked by CSP.
 */

export const CLASS_ICONS = {
  warrior: 'classicon_warrior',
  paladin: 'classicon_paladin',
  hunter: 'classicon_hunter',
  rogue: 'classicon_rogue',
  priest: 'classicon_priest',
  shaman: 'classicon_shaman',
  mage: 'classicon_mage',
  warlock: 'classicon_warlock',
  druid: 'classicon_druid',
};

export const RACE_ICONS = {
  human: 'achievement_character_human_male',
  dwarf: 'achievement_character_dwarf_male',
  night_elf: 'achievement_character_nightelf_female',
  gnome: 'achievement_character_gnome_male',
  skyborne_alliance: 'spell_arcane_starfire',
  orc: 'achievement_character_orc_male',
  tauren: 'achievement_character_tauren_male',
  troll: 'achievement_character_troll_male',
  undead: 'achievement_character_undead_male',
  skyborne_horde: 'spell_nature_cyclone',
};

export const FACTION_ICONS = {
  A: 'inv_bannerpvp_02',
  H: 'inv_bannerpvp_01',
};

export const SPEC_ICONS = {
  'warrior:arms': 'ability_warrior_savageblow',
  'warrior:fury': 'ability_warrior_innerrage',
  'warrior:protection': 'ability_warrior_defensivestance',
  'paladin:holy': 'spell_holy_holybolt',
  'paladin:protection': 'spell_holy_devotionaura',
  'paladin:retribution': 'spell_holy_auraoflight',
  'hunter:beast_mastery': 'ability_hunter_beasttaming',
  'hunter:marksmanship': 'ability_marksmanship',
  'hunter:survival': 'ability_hunter_swiftstrike',
  'rogue:assassination': 'ability_rogue_eviscerate',
  'rogue:combat': 'ability_backstab',
  'rogue:subtlety': 'ability_stealth',
  'priest:discipline': 'spell_holy_wordfortitude',
  'priest:holy': 'spell_holy_guardianspirit',
  'priest:shadow': 'spell_shadow_shadowwordpain',
  'shaman:elemental': 'spell_nature_lightning',
  'shaman:enhancement': 'spell_nature_lightningshield',
  'shaman:restoration': 'spell_nature_magicimmunity',
  'mage:arcane': 'spell_holy_magicalsentry',
  'mage:fire': 'spell_fire_firebolt02',
  'mage:frost': 'spell_frost_frostbolt02',
  'warlock:affliction': 'spell_shadow_deathcoil',
  'warlock:demonology': 'spell_shadow_metamorphosis',
  'warlock:destruction': 'spell_shadow_rainoffire',
  'druid:balance': 'spell_nature_starfall',
  'druid:feral_cat': 'ability_druid_catform',
  'druid:feral_bear': 'ability_racial_bearform',
  'druid:restoration': 'spell_nature_healingtouch',
};

export const EMPTY_SLOT_ICONS = {
  Head: 'inv_helmet_03',
  Neck: 'inv_jewelry_necklace_09',
  Shoulder: 'inv_shoulder_02',
  Back: 'inv_misc_cape_18',
  Chest: 'inv_chest_chain_07',
  Wrist: 'inv_bracer_06',
  Hands: 'inv_gauntlets_05',
  Waist: 'inv_belt_03',
  Legs: 'inv_pants_03',
  Feet: 'inv_boots_05',
  Finger1: 'inv_jewelry_ring_22',
  Finger2: 'inv_jewelry_ring_22',
  Trinket1: 'inv_jewelry_talisman_07',
  Trinket2: 'inv_jewelry_talisman_07',
  MainHand: 'inv_sword_04',
  OffHand: 'inv_shield_06',
  Ranged: 'inv_weapon_bow_07',
};

export function wowIconUrl(iconName, size = 'medium') {
  const clean = (iconName || 'inv_misc_questionmark').toLowerCase().replace(/[^a-z0-9_-]/g, '');
  return `https://wow.zamimg.com/images/wow/icons/${size}/${clean}.jpg`;
}

// Crisp fallback glyph SVG URI if offline or CDN blocked
const svgCache = new Map();
export function fallbackIconUri(label = '?', accent = '#d4a64a') {
  const key = `${label}|${accent}`;
  if (svgCache.has(key)) return svgCache.get(key);
  const txt = String(label || '?').slice(0, 2).toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><defs><radialGradient id="g" cx="35%" cy="25%" r="75%"><stop offset="0%" stop-color="#2b313d"/><stop offset="100%" stop-color="#11141a"/></radialGradient></defs><rect width="48" height="48" fill="url(#g)"/><rect x="2" y="2" width="44" height="44" rx="4" fill="none" stroke="${accent}" stroke-opacity="0.45" stroke-width="1.5"/><text x="24" y="29" text-anchor="middle" font-family="Georgia,serif" font-weight="700" font-size="16" fill="${accent}">${txt}</text></svg>`;
  const uri = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  svgCache.set(key, uri);
  return uri;
}

export function renderWowIcon(iconName, { size = 36, quality = 0, borderColor = '', alt = '', fallbackLabel = '?', extraClass = '' } = {}) {
  const qualityBorders = {
    1: '#b8b8b8',
    2: '#1eff00',
    3: '#0070dd',
    4: '#a335ee',
    5: '#ff8000',
  };
  const bColor = borderColor || qualityBorders[quality] || '#7c6741';
  const url = wowIconUrl(iconName, size >= 44 ? 'large' : 'medium');
  const fb = fallbackIconUri(fallbackLabel, bColor);
  return `
    <span class="wow-icon-frame ${extraClass}" style="width:${size}px;height:${size}px;--icon-border:${bColor}">
      <img src="${url}" alt="${alt.replaceAll('"', '&quot;')}" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='${fb}'" />
    </span>
  `;
}
