# ForeverForge — World of Warcraft: Forever Gear Path & Talent Architect

A standalone Windows desktop executable (`ForeverForge.exe`) and web application providing an educated gearing path optimizer, editable 27-tree talent architect, and live stat calculator built specifically for **World of Warcraft: Forever** (Build `1.60.1.71346`, Phase 1).

## Quick Start (Windows `.exe`)
1. Download **`ForeverForge.exe`** from the [**Latest GitHub Release**](https://github.com/Alekeks/ForeverForge/releases/latest) (single portable ~6.8 MB file—no installation, no DLLs, no Node.js or database required).
2. Double-click **`ForeverForge.exe`** to open ForeverForge in a native Windows desktop window.
   - Powered by Windows' built-in Microsoft Edge WebView2 (pre-installed on Windows 10/11) with automatic browser fallback if WebView2 is absent.
   - All `8,241` live acquirable items and `27` talent trees are embedded directly inside the `.exe` for instant offline startup.

## Features
- **All 9 Classes, 28 Playable Specs & 10 Races**: Includes the new **Skyborne** race (High Order Alliance / Windshaper Horde) and all six new WoW: Forever combos (*Dwarf Shaman*, *Undead Paladin*, *Orc Mage*, *Gnome Priest*, *Human Hunter*, *Troll Warlock*), complete with their reworked passive & active racials.
- **Interactive 7-Row Talent Architect**: Pre-loads level-scaled recommended builds (`1–60`) with the new 16-point gold-medal milestones (`11 / 16 / 21 / 31`) and launch updates (*Unsealed Wrath*, *Holy Binding*, *Call of Thunder*, *Lightning Mastery*, *Primal Bite / Shifting Power*, *Death Mark*). Editing talents dynamically shifts gear scoring, weapon preferences, and hit/crit caps.
- **Full-Pool Gear Engine (`8,241` Live Acquirable Items)**: Strictly filters by class, armor/weapon proficiency by level (Mail/Plate at 40), faction exclusivity (Alliance/Horde quests, reputations, vendors), and realistic level acquirability. Includes **Tarnished Undermine Real** rewards (*Pix Xizzix*, Booty Bay) and Phase 1 raids (**The Barrow Deeps**, **Hyjal Summit**, **Onyxia's Lair**).
- **Live Stat Overview & Cap Bars**: Tracks unified Hit %, unified Crit %, Expertise %, Haste %, Core Attributes, AP/SP/Healing, and Tank Mitigation—updating live as you swap items.
- **Convenience-Ranked Alternates & Acquisition Roadmap**: Slide between `Pure BiS`, `Balanced`, and `Solo / Easy`, inspect per-slot alternates with live stat diffs and Wowhead Forever links, and track progress with the step-by-step roadmap checklist.

## Build `ForeverForge.exe` from Source

### Prerequisites
- [Node.js](https://nodejs.org/) **18+**
- [Go](https://go.dev/) **1.24+**
- Python 3 + Pillow (`pip install pillow`) & `go-winres` (`go install github.com/tc-hib/go-winres@latest`)

### Build Standalone Windows `.exe`
```bash
git clone https://github.com/Alekeks/ForeverForge.git
cd ForeverForge
npm install
npm run build:exe
```
The compiled single-file executable is written to **`release/ForeverForge.exe`**.

### Run Web Dev Server Locally
```bash
npm install
npm run dev
```
Then open **http://localhost:4173** in your browser.

## Project Structure
```text
ForeverForge/
├── .github/workflows/
│   └── build-windows.yml       # Automated Windows x64 .exe CI & Release workflow
├── desktop/
│   ├── main.go                 # Desktop entry point & --self-test flag
│   ├── server.go               # Embedded asset server (127.0.0.1:0 + transparent gzip)
│   ├── window_windows.go       # Native Windows WebView2 GUI window + fallback
│   ├── window_other.go         # Linux/macOS launcher fallback
│   ├── server_test.go          # Embedded server & dataset verification tests
│   └── winres/                 # Custom ForeverForge .ico/.png + Win10 DPI manifest
├── public/data/
│   ├── items.json              # 8,241 live acquirable WoW: Forever items & sources
│   └── talents.json            # 9 classes / 27 talent trees + 28 level-scaled presets
├── scripts/
│   ├── build_game_data.py      # Data compiler for DB2/quest/source JSONs
│   └── build_desktop_assets.py # Generates Windows icon & packs compressed embedded assets
└── src/
    ├── main.js                 # 3-step interactive UI (Forge, Talents, Gear Foundry)
    ├── styles.css              # Obsidian & Antique Gold design system
    └── engine/
        ├── gameMeta.js         # Classes, 28 specs, 10 races, racials & stat weights
        ├── talentEngine.js     # 7-row talent validator & gear synergy analyzer
        └── gearEngine.js       # Full-pool filter, scorer, alternates & roadmap engine
```
