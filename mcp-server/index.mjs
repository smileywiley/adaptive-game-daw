#!/usr/bin/env node
/**
 * TheoryDAW Local MCP Server + WebSocket Bridge
 *
 * Bridges an MCP client (Antigravity, Claude Desktop, Cursor) over stdio
 * to a live TheoryDAW browser tab connected via ws://localhost:4321.
 */
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { WebSocketServer } from 'ws';
import { z } from 'zod';

const WS_PORT = Number(process.env.THEORYDAW_MCP_PORT || 4321);

/** @type {import('ws').WebSocket | null} */
let activeClient = null;
let reqSeq = 0;

/** @type {Map<string, { resolve: (val: unknown) => void; reject: (err: Error) => void; timer: NodeJS.Timeout }>} */
const pendingRequests = new Map();

const wss = new WebSocketServer({ host: '127.0.0.1', port: WS_PORT });

wss.on('connection', (ws) => {
  activeClient = ws;
  console.error(`[TheoryDAW MCP] Browser connected on ws://localhost:${WS_PORT}`);

  ws.on('message', (data) => {
    try {
      const msg = JSON.parse(String(data));
      if (msg.type === 'response' && msg.requestId) {
        const pending = pendingRequests.get(msg.requestId);
        if (!pending) return;
        clearTimeout(pending.timer);
        pendingRequests.delete(msg.requestId);
        if (msg.ok) {
          pending.resolve(msg.result);
        } else {
          pending.reject(new Error(msg.error || 'Unknown DAW bridge error'));
        }
      }
    } catch {
      // Ignore malformed messages
    }
  });

  ws.on('close', () => {
    if (activeClient === ws) {
      activeClient = null;
      console.error('[TheoryDAW MCP] Browser disconnected');
    }
  });
});

wss.on('error', (err) => {
  console.error(`[TheoryDAW MCP] WebSocket error on port ${WS_PORT}:`, err.message);
});

/** Sends a command to the connected TheoryDAW browser tab and awaits its JSON response. */
function sendDawCommand(action, params = {}) {
  if (!activeClient || activeClient.readyState !== 1) {
    return Promise.reject(
      new Error(
        `No TheoryDAW browser tab is connected on ws://localhost:${WS_PORT}. Open TheoryDAW and click the "MCP" button in the top Transport Bar to connect.`,
      ),
    );
  }

  const requestId = `req_${++reqSeq}_${Date.now()}`;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pendingRequests.delete(requestId);
      reject(new Error(`Timed out waiting for TheoryDAW response to "${action}".`));
    }, 8000);

    pendingRequests.set(requestId, { resolve, reject, timer });
    activeClient.send(JSON.stringify({ type: 'command', requestId, action, params }));
  });
}

const server = new McpServer({
  name: 'theorydaw-mcp',
  version: '1.0.0',
});

server.tool(
  'get_daw_state',
  'Reads the live TheoryDAW project state: BPM, time signature, active section bars, key/scale, swing, chords, drum lane MIDI map, and all stems with their notes.',
  {},
  async () => {
    const state = await sendDawCommand('get_daw_state');
    return { content: [{ type: 'text', text: JSON.stringify(state, null, 2) }] };
  },
);

server.tool(
  'set_stem_notes',
  'Writes notes directly onto a TheoryDAW stem (drum or melodic) with full velocity support. Standard drum MIDI lanes: 36=Kick, 38=Snare, 39=Clap/Rim, 42=Closed Hat, 45=Perc, 46=Open Hat, 49=Crash/FX. Core stem IDs: 01_Ambient_Pad, 02_Rhythm_Pulse, 03_Bass, 04_Percussion, 05_Lead_Melody (or any custom_stem:* ID from get_daw_state).',
  {
    stemId: z
      .string()
      .describe('Target stem ID (e.g. "04_Percussion", "03_Bass", "05_Lead_Melody", or a custom stem ID)'),
    mode: z
      .enum(['replace', 'append'])
      .default('replace')
      .describe('Whether to replace existing notes on the stem or append to them'),
    notes: z
      .array(
        z.object({
          midi: z.number().int().min(24).max(108).describe('MIDI note number (drums: 36,38,39,42,45,46,49)'),
          startBeat: z.number().min(0).describe('Start position in quarter-note beats (0 = Bar 1 Beat 1)'),
          durationBeats: z.number().min(0.125).default(0.25).describe('Duration in quarter-note beats'),
          velocity: z.number().min(0.1).max(1).default(0.85).describe('Hit strength 0.1..1.0 (ghost notes ~0.2, accents ~0.95)'),
        }),
      )
      .describe('Array of MIDI notes to place on the stem'),
  },
  async ({ stemId, mode, notes }) => {
    const res = await sendDawCommand('set_stem_notes', { stemId, mode, notes });
    return { content: [{ type: 'text', text: JSON.stringify(res, null, 2) }] };
  },
);

server.tool(
  'set_chords',
  'Updates the bar-by-bar chord progression for the active section. Pitch classes: C=0, C#/Db=1, D=2, D#/Eb=3, E=4, F=5, F#/Gb=6, G=7, G#/Ab=8, A=9, A#/Bb=10, B=11.',
  {
    chords: z.array(
      z.object({
        bar: z.number().int().min(0).describe('0-indexed bar number'),
        root: z.number().int().min(0).max(11).describe('Chord root pitch class 0..11'),
        quality: z
          .enum(['maj', 'min', 'dim', 'aug', 'dom7', 'min7', 'maj7', 'sus2', 'sus4', 'power'])
          .describe('Chord quality'),
        romanNumeral: z.string().default('i').describe('Roman numeral label like "i", "VI", "VII", "V7"'),
      }),
    ),
  },
  async ({ chords }) => {
    const res = await sendDawCommand('set_chords', { chords });
    return { content: [{ type: 'text', text: JSON.stringify(res, null, 2) }] };
  },
);

server.tool(
  'set_groove_settings',
  'Updates project BPM, active section key/scale, and swing groove amount (0..0.6).',
  {
    bpm: z.number().int().min(40).max(220).optional().describe('Tempo in BPM'),
    keyRoot: z.number().int().min(0).max(11).optional().describe('Scale root pitch class 0..11'),
    scaleId: z
      .enum([
        'major',
        'natural_minor',
        'dorian',
        'phrygian',
        'phrygian_dominant',
        'mixolydian',
        'locrian',
        'harmonic_minor',
      ])
      .optional()
      .describe('Scale/mode ID'),
    swing: z.number().min(0).max(0.6).optional().describe('Swing groove amount (0 = straight, 0.25 = funky, 0.5 = heavy)'),
  },
  async (params) => {
    const res = await sendDawCommand('set_groove_settings', params);
    return { content: [{ type: 'text', text: JSON.stringify(res, null, 2) }] };
  },
);

server.tool(
  'add_custom_stem',
  'Adds a new custom vertical stem to the song (e.g. extra percussion, choir/voices, strings, arp, sub bass, or counter-melody).',
  {
    role: z.enum(['drums', 'voices', 'pad', 'pulse', 'bass', 'lead']).describe('Musical role of the new stem'),
    name: z.string().optional().describe('Optional custom display name (e.g. "Top Percussion", "Vocal Choir")'),
  },
  async (params) => {
    const res = await sendDawCommand('add_custom_stem', params);
    return { content: [{ type: 'text', text: JSON.stringify(res, null, 2) }] };
  },
);

server.tool(
  'apply_dynamics',
  'Applies a 1-click velocity/dynamics curve to a stem (humanize, accent_groove, ramp_up, fade_out, or reset).',
  {
    stemId: z.string().describe('Target stem ID'),
    preset: z.enum(['humanize', 'accent_groove', 'ramp_up', 'fade_out', 'reset']),
  },
  async (params) => {
    const res = await sendDawCommand('apply_dynamics', params);
    return { content: [{ type: 'text', text: JSON.stringify(res, null, 2) }] };
  },
);

server.tool(
  'control_playback',
  'Controls live playback in the connected TheoryDAW browser tab (play, pause, or stop).',
  {
    command: z.enum(['play', 'pause', 'stop']),
  },
  async (params) => {
    const res = await sendDawCommand('control_playback', params);
    return { content: [{ type: 'text', text: JSON.stringify(res, null, 2) }] };
  },
);

const transport = new StdioServerTransport();
await server.connect(transport);
console.error(`[TheoryDAW MCP] Ready (stdio MCP + ws://localhost:${WS_PORT})`);
