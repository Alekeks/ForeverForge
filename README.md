# ForeverForge — World of Warcraft: Forever Gear Path & Talent Architect

An interactive gearing path planner, editable 27-tree talent architect, and live stat calculator built specifically for **World of Warcraft: Forever** (Build `1.60.1.71346`, Phase 1).

## Features
- **All 9 Classes, 28 Playable Specs & 10 Races**: Includes the new **Skyborne** race (High Order Alliance / Windshaper Horde) and all six new WoW: Forever combos (*Dwarf Shaman*, *Undead Paladin*, *Orc Mage*, *Gnome Priest*, *Human Hunter*, *Troll Warlock*), complete with their reworked passive & active racials.
- **Interactive 7-Row Talent Architect**: Pre-loads level-scaled recommended builds (`1–60`) with the new 16-point gold-medal milestones (`11 / 16 / 21 / 31`) and launch updates (*Unsealed Wrath*, *Holy Binding*, *Call of Thunder*, *Lightning Mastery*, *Primal Bite / Shifting Power*, *Death Mark*). Editing talents dynamically shifts gear scoring, weapon preferences, and hit/crit caps.
- **Full-Pool Gear Engine (`8,241` Live Acquirable Items)**: Strictly filters by class, armor/weapon proficiency by level (Mail/Plate at 40), faction exclusivity (Alliance/Horde quests, reputations, vendors), and realistic level acquirability. Includes **Tarnished Undermine Real** rewards (*Pix Xizzix*, Booty Bay) and Phase 1 raids (**The Barrow Deeps**, **Hyjal Summit**, **Onyxia's Lair**).
- **Live Stat Overview & Cap Bars**: Tracks unified Hit %, unified Crit %, Expertise %, Haste %, Core Attributes, AP/SP/Healing, and Tank Mitigation—updating live as you swap items.
- **Convenience-Ranked Alternates & Acquisition Roadmap**: Slide between `Pure BiS`, `Balanced`, and `Solo / Easy`, inspect per-slot alternates with live stat diffs and Wowhead Forever links, and track progress with the step-by-step roadmap checklist.

## Run Locally

### Prerequisites
- [Node.js](https://nodejs.org/) **18+** (includes `npm`)

### Quick Start
```bash
git clone https://github.com/Alekeks/ForeverForge.git
cd ForeverForge
npm install
npm run dev
```

Then open **http://localhost:4173** in your browser.

### Production Build & Preview
```bash
npm run build
npm run preview
```

All compiled game data (`public/data/items.json` and `public/data/talents.json`) is bundled directly in the repository—no API keys, database server, or external setup required.

## Project Structure
```text
wow-forever-gear-planner/
├── index.html                  # App entry point
├── package.json                # Vite dev/build scripts
├── public/data/
│   ├── items.json              # 8,241 live acquirable WoW: Forever items & sources
│   └── talents.json            # 9 classes / 27 talent trees + 28 level-scaled presets
├── scripts/
│   └── build_game_data.py      # Data pipeline for compiling DB2/quest/source JSONs
└── src/
    ├── main.js                 # 3-step interactive UI (Forge, Talents, Gear Foundry)
    ├── styles.css              # Obsidian & Antique Gold design system
    └── engine/
        ├── gameMeta.js         # Classes, 28 specs, 10 races, racials & stat weights
        ├── talentEngine.js     # 7-row talent validator & gear synergy analyzer
        └── gearEngine.js       # Full-pool filter, scorer, alternates & roadmap engine
```
