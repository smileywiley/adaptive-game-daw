import { useDawStore } from '../store/useDawStore';
import {
  ChordQuality,
  DRUM_LANES,
  getSectionStemIds,
  getStemRole,
  InstrumentPresetId,
  PitchClass,
  ScaleId,
  StemId,
  StemRole,
} from '../types/daw';
import { formatChordName, formatPitchClassForScale, getBeatsPerBar, SCALES } from '../theory/musicTheory';

export type McpConnectionStatus = 'disconnected' | 'connecting' | 'connected';

interface McpCommandMessage {
  type: 'command';
  requestId: string;
  action: string;
  params?: Record<string, unknown>;
}

const DEFAULT_WS_URL = 'ws://localhost:4321';

class DawMcpBridge {
  private ws: WebSocket | null = null;
  private status: McpConnectionStatus = 'disconnected';
  private enabled = false;
  private reconnectTimer: number | null = null;
  private wsUrl = DEFAULT_WS_URL;
  private listeners = new Set<(status: McpConnectionStatus) => void>();

  getStatus(): McpConnectionStatus {
    return this.status;
  }

  subscribe(fn: (status: McpConnectionStatus) => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private setStatus(next: McpConnectionStatus): void {
    if (this.status === next) return;
    this.status = next;
    this.listeners.forEach((fn) => fn(next));
  }

  connect(url = DEFAULT_WS_URL): void {
    this.wsUrl = url;
    this.enabled = true;
    this.clearReconnect();
    this.openSocket();
  }

  disconnect(): void {
    this.enabled = false;
    this.clearReconnect();
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore
      }
      this.ws = null;
    }
    this.setStatus('disconnected');
  }

  toggle(): void {
    if (this.enabled) {
      this.disconnect();
    } else {
      this.connect(this.wsUrl);
    }
  }

  private clearReconnect(): void {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private scheduleReconnect(): void {
    if (!this.enabled) return;
    this.clearReconnect();
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (this.enabled) this.openSocket();
    }, 3000);
  }

  private openSocket(): void {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    this.setStatus('connecting');
    try {
      const socket = new WebSocket(this.wsUrl);
      this.ws = socket;

      socket.onopen = () => {
        this.setStatus('connected');
        this.sendJson({ type: 'hello', state: this.buildStateSnapshot() });
      };

      socket.onmessage = (evt) => {
        try {
          const msg = JSON.parse(String(evt.data)) as McpCommandMessage;
          if (msg.type === 'command' && msg.requestId && msg.action) {
            void this.handleCommand(msg);
          }
        } catch {
          // Ignore malformed messages
        }
      };

      socket.onerror = () => {
        // onclose will handle status and reconnect
      };

      socket.onclose = () => {
        if (this.ws === socket) {
          this.ws = null;
        }
        if (this.enabled) {
          this.setStatus('connecting');
          this.scheduleReconnect();
        } else {
          this.setStatus('disconnected');
        }
      };
    } catch {
      if (this.enabled) {
        this.setStatus('connecting');
        this.scheduleReconnect();
      } else {
        this.setStatus('disconnected');
      }
    }
  }

  private sendJson(payload: unknown): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  private buildStateSnapshot() {
    const store = useDawStore.getState();
    const { project, activeStemId, isPlaying } = store;
    const section = store.getActiveSection();
    const beatsPerBar = getBeatsPerBar(project.timeSignature);
    const stemIds = getSectionStemIds(section);

    return {
      projectName: project.name,
      bpm: project.bpm,
      timeSignature: project.timeSignature,
      beatsPerBar,
      isPlaying,
      activeSectionId: section.id,
      activeSectionName: section.name,
      bars: section.bars,
      totalBeats: section.bars * beatsPerBar,
      keyRoot: section.root,
      keyName: formatPitchClassForScale(section.root, section.root, section.scaleId),
      scaleId: section.scaleId,
      scaleName: SCALES[section.scaleId]?.name ?? section.scaleId,
      swing: section.swing ?? 0,
      activeStemId,
      drumLanes: DRUM_LANES.map((l) => ({ midi: l.midi, name: l.name, shortName: l.shortName })),
      chords: section.chords.map((c) => ({
        bar: c.bar,
        root: c.root,
        quality: c.quality,
        romanNumeral: c.romanNumeral,
        label: formatChordName(c, section.root, section.scaleId),
      })),
      stems: stemIds.map((id) => {
        const st = section.stems[id];
        return {
          id: st.id,
          name: st.name,
          role: getStemRole(st),
          isDrum: st.isDrum,
          instrumentId: st.instrumentId,
          muted: st.muted,
          solo: st.solo,
          volumeDb: st.volumeDb,
          noteCount: st.notes.length,
          notes: st.notes.map((n) => ({
            midi: n.midi,
            startBeat: n.startBeat,
            durationBeats: n.durationBeats,
            velocity: n.velocity,
          })),
        };
      }),
    };
  }

  private async handleCommand(msg: McpCommandMessage): Promise<void> {
    const store = useDawStore.getState();
    const p = msg.params ?? {};

    try {
      let result: unknown = { ok: true };

      switch (msg.action) {
        case 'get_daw_state': {
          result = this.buildStateSnapshot();
          break;
        }

        case 'set_stem_notes': {
          const stemId = (typeof p.stemId === 'string' ? p.stemId : store.activeStemId) as StemId;
          const mode = p.mode === 'append' ? 'append' : 'replace';
          const rawNotes = Array.isArray(p.notes) ? p.notes : [];
          const cleanNotes = rawNotes
            .filter(
              (n): n is { midi: number; startBeat: number; durationBeats?: number; velocity?: number } =>
                typeof n === 'object' &&
                n !== null &&
                typeof (n as { midi?: unknown }).midi === 'number' &&
                typeof (n as { startBeat?: unknown }).startBeat === 'number',
            )
            .map((n) => ({
              midi: Math.max(24, Math.min(108, Math.round(n.midi))),
              startBeat: Math.max(0, Number(n.startBeat)),
              durationBeats: Math.max(0.125, Number(n.durationBeats ?? 0.25)),
              velocity: Math.max(0.1, Math.min(1, Number(n.velocity ?? 0.85))),
            }));

          if (mode === 'replace') {
            store.clearStemNotes(stemId);
          }
          const created = store.addNotes(stemId, cleanNotes);
          store.setActiveStem(stemId);
          result = { ok: true, stemId, mode, noteCount: created.length };
          break;
        }

        case 'set_chords': {
          const chords = Array.isArray(p.chords) ? p.chords : [];
          let updated = 0;
          for (const c of chords) {
            if (
              typeof c === 'object' &&
              c !== null &&
              typeof (c as { bar?: unknown }).bar === 'number' &&
              typeof (c as { root?: unknown }).root === 'number'
            ) {
              const bar = Math.floor((c as { bar: number }).bar);
              const root = ((((c as { root: number }).root % 12) + 12) % 12) as PitchClass;
              const quality = ((c as { quality?: string }).quality ?? 'min') as ChordQuality;
              const romanNumeral = String((c as { romanNumeral?: string }).romanNumeral ?? 'i');
              const tensionLevel =
                quality === 'dim' || quality === 'aug' || quality === 'dom7'
                  ? 'high'
                  : quality === 'sus2' || quality === 'sus4' || quality === 'min7' || quality === 'maj7'
                    ? 'medium'
                    : 'low';
              store.setBarChord(bar, {
                root,
                quality,
                romanNumeral,
                tensionLevel,
                vibeLabel: 'MCP Chord',
              });
              updated++;
            }
          }
          result = { ok: true, updatedBars: updated };
          break;
        }

        case 'set_groove_settings': {
          const section = store.getActiveSection();
          if (typeof p.bpm === 'number') {
            store.setBpm(Math.max(40, Math.min(220, Math.round(p.bpm))));
          }
          if (typeof p.keyRoot === 'number' || typeof p.scaleId === 'string') {
            const nextRoot =
              typeof p.keyRoot === 'number'
                ? ((((p.keyRoot % 12) + 12) % 12) as PitchClass)
                : section.root;
            const nextScale =
              typeof p.scaleId === 'string' && p.scaleId in SCALES
                ? (p.scaleId as ScaleId)
                : section.scaleId;
            store.setKeyAndScale(nextRoot, nextScale);
          }
          if (typeof p.swing === 'number') {
            store.setSectionSwing(Math.max(0, Math.min(0.6, p.swing)));
          }
          result = { ok: true, state: this.buildStateSnapshot() };
          break;
        }

        case 'add_custom_stem': {
          const role = (typeof p.role === 'string' ? p.role : 'drums') as StemRole;
          const isDrum = role === 'drums';
          const defaults: Record<
            StemRole,
            { name: string; shortLabel: string; color: string; instrumentId: InstrumentPresetId }
          > = {
            drums: { name: 'Extra Drums', shortLabel: 'DRM', color: '#fb7185', instrumentId: 'industrial_drum_kit' },
            voices: { name: 'Voices / Choir', shortLabel: 'VOX', color: '#e879f9', instrumentId: 'dark_analog_pad' },
            pad: { name: 'Strings / Pad', shortLabel: 'STR', color: '#60a5fa', instrumentId: 'dark_analog_pad' },
            pulse: { name: 'Arp / Synth', shortLabel: 'ARP', color: '#34d399', instrumentId: 'stranger_arp_synth' },
            bass: { name: 'Sub Bass', shortLabel: 'SUB', color: '#fbbf24', instrumentId: 'carpenter_pulse_bass' },
            lead: { name: 'Counter-Melody', shortLabel: 'LD2', color: '#38bdf8', instrumentId: 'dystopian_brass_lead' },
          };
          const def = defaults[role] ?? defaults.lead;
          store.addCustomStem({
            name: typeof p.name === 'string' && p.name.trim() ? p.name.trim() : def.name,
            shortLabel: def.shortLabel,
            color: def.color,
            role,
            isDrum,
            instrumentId: def.instrumentId,
          });
          result = { ok: true, activeStemId: useDawStore.getState().activeStemId };
          break;
        }

        case 'apply_dynamics': {
          const stemId = (typeof p.stemId === 'string' ? p.stemId : store.activeStemId) as StemId;
          const preset = (typeof p.preset === 'string' ? p.preset : 'accent_groove') as
            | 'humanize'
            | 'accent_groove'
            | 'ramp_up'
            | 'fade_out'
            | 'reset';
          store.applyDynamicsPreset(stemId, null, preset);
          result = { ok: true, stemId, preset };
          break;
        }

        case 'control_playback': {
          const cmd = String(p.command ?? 'stop');
          if (cmd === 'play') {
            if (!useDawStore.getState().isPlaying) await store.togglePlay();
          } else if (cmd === 'pause') {
            store.pausePlayback();
          } else {
            store.stopPlayback();
          }
          result = { ok: true, command: cmd };
          break;
        }

        default:
          throw new Error(`Unknown action: ${msg.action}`);
      }

      this.sendJson({ type: 'response', requestId: msg.requestId, ok: true, result });
    } catch (err) {
      this.sendJson({
        type: 'response',
        requestId: msg.requestId,
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
}

export const mcpBridge = new DawMcpBridge();
