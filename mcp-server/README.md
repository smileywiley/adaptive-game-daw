# TheoryDAW Local MCP Server

Control your live **TheoryDAW** browser tab (even on GitHub Pages!) directly from **Antigravity**, **Claude Desktop**, or **Cursor** via the Model Context Protocol (MCP).

## 1. Install Dependencies (once)
```bash
cd mcp-server
npm install
```

## 2. Add to Your MCP Client Config
Point your MCP client at `mcp-server/index.mjs`:

```json
{
  "mcpServers": {
    "theorydaw": {
      "command": "node",
      "args": ["/ABSOLUTE/PATH/TO/adaptive-game-daw/mcp-server/index.mjs"]
    }
  }
}
```

*(Optional: set `THEORYDAW_MCP_PORT` env var if you want a port other than `4321`.)*

## 3. Connect Your Browser Tab
1. Open TheoryDAW (either locally or at `https://smileywiley.github.io/adaptive-game-daw/`).
2. Click the **`MCP`** button in the top Transport Bar — it turns green (**`MCP Live`**) when connected to `ws://localhost:4321`.
3. Ask your AI assistant things like:
   - *"Check my song's key and chords, then lay out a Daft Punk French House drum groove with ghost snares and 25% swing."*
   - *"Add a Voices / Choir stem and write a slow 4-bar harmony pad over my current chords."*
   - *"Write a punchy syncopated bassline that locks with the kick drum."*

## Available MCP Tools
- `get_daw_state` — Reads BPM, time signature, key/scale, swing, chords, drum lanes, and all stems/notes
- `set_stem_notes` — Replaces or appends MIDI notes (with per-note velocity) on any stem
- `set_chords` — Sets the bar-by-bar chord progression
- `set_groove_settings` — Sets BPM, key, scale, and swing (`0..0.6`)
- `add_custom_stem` — Adds a new vertical stem (`drums`, `voices`, `pad`, `pulse`, `bass`, `lead`)
- `apply_dynamics` — Applies `humanize`, `accent_groove`, `ramp_up`, `fade_out`, or `reset`
- `control_playback` — `play`, `pause`, or `stop`
