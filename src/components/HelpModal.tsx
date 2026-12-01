import React from 'react';
import {
  BookOpen,
  Boxes,
  Compass,
  Download,
  ExternalLink,
  GitBranch,
  GraduationCap,
  Music2,
  X,
} from 'lucide-react';
import { HelpTopic, useDawStore } from '../store/useDawStore';

interface TopicNavItem {
  id: HelpTopic;
  label: string;
  subtitle: string;
  icon: React.ReactNode;
}

const TOPICS: TopicNavItem[] = [
  {
    id: 'quickstart',
    label: 'Quick Start & Workflows',
    subtitle: '5-step song recipe & shortcuts',
    icon: <Compass className="w-4 h-4 text-amber-400" />,
  },
  {
    id: 'theory',
    label: 'Music Theory Guide',
    subtitle: 'Gold vs Teal, scales & chords',
    icon: <GraduationCap className="w-4 h-4 text-cyan-400" />,
  },
  {
    id: 'adaptive',
    label: 'Adaptive Music Flows',
    subtitle: 'Vertical, horizontal & stingers',
    icon: <GitBranch className="w-4 h-4 text-emerald-400" />,
  },
  {
    id: 'soundfonts',
    label: 'SoundFonts by Genre',
    subtitle: 'Popular free SF2 / SFZ picks',
    icon: <Music2 className="w-4 h-4 text-purple-400" />,
  },
  {
    id: 'export',
    label: 'Exporting Audio & MIDI',
    subtitle: 'Seamless WAV stems & MIDI',
    icon: <Download className="w-4 h-4 text-sky-400" />,
  },
  {
    id: 'unity',
    label: 'Unity Integration',
    subtitle: 'C# setup & trigger zones',
    icon: <Boxes className="w-4 h-4 text-rose-400" />,
  },
];

interface SoundFontPick {
  name: string;
  format: string;
  bestFor: string;
  notes: string;
  url?: string;
  linkLabel?: string;
}

const SOUNDFONT_DIRECTORIES: Array<{ label: string; desc: string; url: string }> = [
  {
    label: 'Musical Artifacts (.sf2)',
    desc: 'Largest free community archive of SoundFonts',
    url: 'https://musical-artifacts.com/artifacts?formats=sf2&tags=soundfont',
  },
  {
    label: 'SFZ Instruments Directory',
    desc: 'Open-source acoustic, piano, guitar & drum SFZs',
    url: 'https://sfzinstruments.github.io/',
  },
  {
    label: 'GeneralUser GS Official',
    desc: 'Clean, compact General MIDI starter pack',
    url: 'https://www.schristiancollins.com/soundfonts/',
  },
];

const SOUNDFONT_GENRES: Array<{ genre: string; badge: string; picks: SoundFontPick[] }> = [
  {
    genre: 'Retro / 16-Bit / Chiptune',
    badge: 'bg-purple-500/20 text-purple-200 border-purple-500/40',
    picks: [
      {
        name: 'Chrono Trigger / SNES GM SoundFonts',
        format: '.sf2',
        bestFor: 'JRPG towns, overworlds & nostalgic boss themes',
        notes: 'Classic 16-bit strings, flute, slap bass, and orchestral hits.',
        url: 'https://musical-artifacts.com/artifacts?formats=sf2&q=snes',
        linkLabel: 'Browse SNES SF2s',
      },
      {
        name: 'EarthBound / Mother 3 / GBA SoundFonts',
        format: '.sf2',
        bestFor: 'Quirky indie RPGs & upbeat platformers',
        notes: 'Punchy lo-fi drums, warm organs, and expressive leads.',
        url: 'https://musical-artifacts.com/artifacts?formats=sf2&q=gba',
        linkLabel: 'Browse GBA SF2s',
      },
      {
        name: 'Nintendo 64 / Ocarina of Time SF2',
        format: '.sf2',
        bestFor: '3D adventure, mystery & fantasy dungeons',
        notes: 'Iconic ocarina, harp, choir pads, and timpani.',
        url: 'https://musical-artifacts.com/artifacts?formats=sf2&q=n64',
        linkLabel: 'Browse N64 SF2s',
      },
      {
        name: 'Mega Drive / Genesis FM SF2',
        format: '.sf2',
        bestFor: 'Fast action, cyberpunk & arcade shooters',
        notes: 'Metallic FM synth bass, crisp brass stabs, and gritty snares.',
        url: 'https://musical-artifacts.com/artifacts?formats=sf2&q=genesis',
        linkLabel: 'Browse Genesis SF2s',
      },
    ],
  },
  {
    genre: 'Orchestral / Fantasy RPG',
    badge: 'bg-amber-500/20 text-amber-200 border-amber-500/40',
    picks: [
      {
        name: 'FluidR3 GM (General MIDI)',
        format: '.sf2',
        bestFor: 'All-around game prototyping (128+ instruments)',
        notes: 'Great starter pack — pianos, strings, brass, guitars, and drum kits in one file.',
        url: 'https://musical-artifacts.com/artifacts/738',
        linkLabel: 'Musical Artifacts',
      },
      {
        name: 'GeneralUser GS',
        format: '.sf2',
        bestFor: 'Balanced General MIDI at a smaller file size',
        notes: 'Very clean, well-leveled orchestral and acoustic patches (~30 MB).',
        url: 'https://www.schristiancollins.com/soundfonts/',
        linkLabel: 'Official Site',
      },
      {
        name: 'SGM v2.01 (Shan’s GM)',
        format: '.sf2',
        bestFor: 'Lush JRPG & dramatic fantasy soundtracks',
        notes: 'Richer, fuller strings, choirs, and cinematic percussion.',
        url: 'https://musical-artifacts.com/artifacts/3506',
        linkLabel: 'Musical Artifacts',
      },
      {
        name: 'VSCO 2 Community Edition',
        format: '.sfz (.zip)',
        bestFor: 'Realistic orchestral stems (strings, brass, winds)',
        notes: 'Zip an .sfz + its samples folder together and drop it into Instruments.',
        url: 'https://versilian-studios.com/vsco-community/',
        linkLabel: 'Official Site',
      },
    ],
  },
  {
    genre: 'Cozy / Acoustic / Indie',
    badge: 'bg-emerald-500/20 text-emerald-200 border-emerald-500/40',
    picks: [
      {
        name: 'Salamander Grand Piano',
        format: '.sfz (.zip)',
        bestFor: 'Emotional menus, cozy towns & piano themes',
        notes: 'Warm, expressive acoustic grand piano.',
        url: 'https://sfzinstruments.github.io/pianos/salamander/',
        linkLabel: 'SFZ Instruments',
      },
      {
        name: 'Nylon / Steel Acoustic Guitar & Celtic Harp SF2',
        format: '.sf2',
        bestFor: 'Tavern, camp, farming & exploration themes',
        notes: 'Pairs great with the built-in Acoustic/Plucked bank (Guitar, Banjo, Ukulele).',
        url: 'https://musical-artifacts.com/artifacts?formats=sf2&q=acoustic+guitar',
        linkLabel: 'Browse Guitar SF2s',
      },
      {
        name: 'Rhodes / Wurlitzer Electric Piano SF2',
        format: '.sf2',
        bestFor: 'Lo-fi, puzzle games, chill menus & dialogue',
        notes: 'Try with maj7 and m7 Chord Flavors for instant cozy warmth.',
        url: 'https://musical-artifacts.com/artifacts?formats=sf2&q=rhodes',
        linkLabel: 'Browse Rhodes SF2s',
      },
    ],
  },
  {
    genre: 'Dark Synth / Cyberpunk / Sci-Fi',
    badge: 'bg-cyan-500/20 text-cyan-200 border-cyan-500/40',
    picks: [
      {
        name: 'Built-In Dark Analog / Cyberpunk Bank',
        format: 'Built-in',
        bestFor: 'Stealth, sci-fi horror & synthwave action',
        notes: 'Zero download needed — Carpenter Pulse Bass, Analog Brass, Cyber Arps.',
      },
      {
        name: 'TR-808 / TR-909 / LinnDrum Kits',
        format: '.sf2 / .wav',
        bestFor: 'Synthwave, electronic & neon combat beats',
        notes: 'Drop individual .wav kicks/snares or load a drum kit SF2 on Percussion.',
        url: 'https://musical-artifacts.com/artifacts?formats=sf2&q=808',
        linkLabel: 'Browse 808/909 Kits',
      },
    ],
  },
  {
    genre: 'French House / Electro-Funk (Daft Punk & Justice)',
    badge: 'bg-fuchsia-500/20 text-fuchsia-200 border-fuchsia-500/40',
    picks: [
      {
        name: 'Live HQ’s TR-909 Drum Kit',
        format: '.sf2',
        bestFor: 'Punchy 4-on-the-floor French House kicks, claps & hats',
        notes: 'The backbone of Discovery & Cross. Pair with 118–124 BPM and Bouncy/Boss groove.',
        url: 'https://www.musical-artifacts.com/artifacts/2732',
        linkLabel: 'Musical Artifacts',
      },
      {
        name: 'Moog Disco Bass & HS TB-303',
        format: '.sf2',
        bestFor: 'Fat disco grooves & squelchy acid basslines',
        notes: 'Great for Homework / Discovery synth bass hooks on the Bass stem.',
        url: 'https://musical-artifacts.com/artifacts/1651',
        linkLabel: 'Moog Disco Bass',
      },
      {
        name: 'The Slap Basses 2025 (Funk Slap Bass)',
        format: '.sf2',
        bestFor: 'Voyager / Something About Us / DVNO funk basslines',
        notes: 'Try in Dorian or Natural Minor with m7 and maj7 Chord Flavors.',
        url: 'https://musical-artifacts.com/artifacts/7443',
        linkLabel: 'Musical Artifacts',
      },
      {
        name: 'E3Kay’s Roland Juno-60 v2.0',
        format: '.sf2',
        bestFor: 'Glossy 80s analog pads, strings & brassy synth stabs',
        notes: 'Classic chorused analog warmth for Pad & Pulse layers.',
        url: 'https://musical-artifacts.com/artifacts/1172',
        linkLabel: 'Musical Artifacts',
      },
      {
        name: 'Lith’s Realistic Clavinet & DX7 FullTines',
        format: '.sf2',
        bestFor: 'Percussive funk chord stabs & shimmering 80s FM keys',
        notes: 'Ideal for rhythmic funk riffs and disco-electro chords.',
        url: 'https://musical-artifacts.com/artifacts/2347',
        linkLabel: 'Realistic Clavinet',
      },
      {
        name: 'Daft Punk Style Synth',
        format: '.sf2',
        bestFor: 'French Touch synth leads & bright disco arps',
        notes: 'Public-domain synth lead; stack with built-in Analog Brass for Justice-style drops.',
        url: 'https://www.musical-artifacts.com/artifacts/5574',
        linkLabel: 'Musical Artifacts',
      },
    ],
  },
  {
    genre: 'Rock / Boss Fight / Action',
    badge: 'bg-rose-500/20 text-rose-200 border-rose-500/40',
    picks: [
      {
        name: 'Overdriven / Distortion Electric Guitar SF2',
        format: '.sf2',
        bestFor: 'Boss battles, racing & high-energy combat',
        notes: 'Combine with the Power (5) Chord Flavor and Boss Auto-Fill groove.',
        url: 'https://musical-artifacts.com/artifacts?formats=sf2&q=distortion+guitar',
        linkLabel: 'Browse Rock Guitar SF2s',
      },
      {
        name: 'Acoustic Rock / Metal Drum Kits',
        format: '.sf2 / .sfz',
        bestFor: 'Punchy live-sounding combat percussion',
        notes: 'Look for GM-mapped kits (Kick=C1/36, Snare=D1/38, Hats=F#1/42).',
        url: 'https://sfzinstruments.github.io/drums/',
        linkLabel: 'SFZ Drum Directory',
      },
    ],
  },
];

export const HelpModal: React.FC = () => {
  const activeTopic = useDawStore((s) => s.helpModalTopic);
  const openHelpModal = useDawStore((s) => s.openHelpModal);

  if (!activeTopic) return null;

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={() => openHelpModal(null)}
    >
      <div
        className="bg-zinc-900 border border-zinc-700 rounded-xl shadow-2xl max-w-5xl w-full h-[84vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-zinc-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="text-base font-bold text-zinc-100">
                TheoryDAW Studio Guide
              </h2>
              <p className="text-xs text-zinc-400">
                Beginner-friendly workflows, music theory, adaptive game audio, SoundFonts &amp; Unity setup.
              </p>
            </div>
          </div>
          <button
            onClick={() => openHelpModal(null)}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 cursor-pointer"
            title="Close Guide"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body: Sidebar Nav + Content */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Left Topic Nav */}
          <nav className="w-56 shrink-0 border-r border-zinc-800 bg-zinc-950/70 p-2.5 space-y-1 overflow-y-auto">
            {TOPICS.map((t) => {
              const isSelected = activeTopic === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => openHelpModal(t.id)}
                  className={`w-full text-left px-2.5 py-2 rounded-lg border transition cursor-pointer flex items-start gap-2.5 ${
                    isSelected
                      ? 'bg-zinc-800/90 border-amber-500/60 text-zinc-100 shadow-sm'
                      : 'border-transparent text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
                  }`}
                >
                  <span className="mt-0.5 shrink-0">{t.icon}</span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">{t.label}</div>
                    <div className="text-[10px] text-zinc-500 truncate">{t.subtitle}</div>
                  </div>
                </button>
              );
            })}
          </nav>

          {/* Right Content Pane */}
          <div className="flex-1 overflow-y-auto p-5 space-y-5 bg-zinc-950/40 text-xs text-zinc-300 leading-relaxed">
            {activeTopic === 'quickstart' && (
              <>
                <div>
                  <h3 className="text-sm font-bold text-amber-300 mb-1">
                    5-Step Beginner Songwriting Workflow
                  </h3>
                  <p className="text-zinc-400">
                    You don’t need formal music training — follow these 5 steps to go from blank page to a full adaptive game track:
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {[
                    {
                      step: '1. Pick a Mood Preset',
                      body: 'Click the song title in the top-left to load a starter template (Cyberpunk Stealth, Cozy Town, Boss Battle, etc.) or start from a Blank Song.',
                    },
                    {
                      step: '2. Shape Your Chords',
                      body: 'Click any bar in the amber Chords row to audition chords, swap Chord Flavors (sus2, maj7, 5), or click Turnaround on the final bar so the loop flows back to Bar 1.',
                    },
                    {
                      step: '3. Auto-Fill & Customize',
                      body: 'Inside Choose Chord, pick a Groove (Balanced, Calm, Bouncy, Boss) and Auto-Fill Bass, Pads, or Drums — then draw or tweak notes on the piano roll.',
                    },
                    {
                      step: '4. Build States & Intensity',
                      body: 'Duplicate your loop into Alert or Combat states, adjust each stem’s Int≥ slider in the left sidebar, and test live transitions in the Game Simulator.',
                    },
                    {
                      step: '5. Record Live or Export',
                      body: 'Hit Rec (auto-starts a 1-bar count-in) to record with QWERTY, USB MIDI (like Arturia MiniLab MkII), or left piano keys — then click Export for Unity.',
                    },
                  ].map((item) => (
                    <div
                      key={item.step}
                      className="p-3 rounded-lg bg-zinc-900/90 border border-zinc-800 space-y-1"
                    >
                      <div className="font-bold text-zinc-100">{item.step}</div>
                      <p className="text-zinc-400 text-[11px]">{item.body}</p>
                    </div>
                  ))}
                </div>

                <div className="p-3.5 rounded-lg bg-zinc-900/90 border border-zinc-800 space-y-2">
                  <h4 className="font-bold text-zinc-100">Piano Roll &amp; Keyboard Shortcuts</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-[11px]">
                    <div><span className="font-mono text-amber-300">Click + Drag (empty cell)</span> — Preview pitch &amp; draw note on release</div>
                    <div><span className="font-mono text-amber-300">Drag existing note</span> — Move up/down or left/right with live pitch audition</div>
                    <div><span className="font-mono text-amber-300">Right-click / Quick-click (Pen)</span> — Delete note</div>
                    <div><span className="font-mono text-amber-300">Drag note right edge</span> — Resize note length</div>
                    <div><span className="font-mono text-amber-300">Select Mode + Drag empty</span> — Box-select multiple notes</div>
                    <div><span className="font-mono text-amber-300">Ctrl/Cmd + A / D / Esc</span> — Select All / Duplicate / Clear selection</div>
                    <div><span className="font-mono text-amber-300">↑ / ↓ (Shift + ↑ / ↓)</span> — Shift selection 1 step (or ±1 octave)</div>
                    <div><span className="font-mono text-amber-300">Drag Playhead Ruler</span> — Scrub yellow play bar (hold Alt for smooth)</div>
                    <div><span className="font-mono text-amber-300">A – ; / 1 – 8</span> — Play in-key notes / trigger diatonic chords</div>
                    <div><span className="font-mono text-amber-300">Spacebar / - / +</span> — Play/Pause / Shift QWERTY octave</div>
                  </div>
                </div>
              </>
            )}

            {activeTopic === 'theory' && (
              <>
                <div>
                  <h3 className="text-sm font-bold text-cyan-300 mb-1">
                    How Music Theory Is Built Into the Grid
                  </h3>
                  <p className="text-zinc-400">
                    Every row on the piano roll is color-coded per bar so you can see which notes sound stable, moving, or spicy before you even click.
                  </p>
                </div>

                {/* Color Key Cards */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/40 space-y-1">
                    <div className="flex items-center gap-2 font-bold text-amber-200">
                      <span className="w-3 h-3 rounded-sm bg-amber-400 inline-block" />
                      Gold (R / 3 / 5, + 7 on 7th chords)
                    </div>
                    <p className="text-[11px] text-zinc-300">
                      The exact notes inside the current bar’s chord (Root, 3rd, and 5th — plus a <strong className="text-amber-300">7</strong> badge whenever a bar uses a 4-note 7th chord like <span className="font-mono text-amber-300">G7</span>, <span className="font-mono text-amber-300">maj7</span>, or <span className="font-mono text-amber-300">m7</span> via <em>Chord Flavor</em> or <em>Turnaround</em>). Landing on gold notes on beat 1 always sounds grounded and locked in.
                    </p>
                  </div>
                  <div className="p-3 rounded-lg bg-cyan-500/10 border border-cyan-500/40 space-y-1">
                    <div className="flex items-center gap-2 font-bold text-cyan-200">
                      <span className="w-3 h-3 rounded-sm bg-cyan-400 inline-block" />
                      Teal — Stepping Stones
                    </div>
                    <p className="text-[11px] text-zinc-300">
                      The other notes in your song’s scale. Still 100% in-key! Use teal notes to walk smoothly between gold chord anchors (e.g., Gold → Teal → Gold).
                    </p>
                  </div>
                  <div className="p-3 rounded-lg bg-zinc-900 border border-zinc-700 space-y-1">
                    <div className="flex items-center gap-2 font-bold text-zinc-200">
                      <span className="w-3 h-3 rounded-sm bg-zinc-800 border border-zinc-500 inline-block" />
                      Dim — Out of Scale
                    </div>
                    <p className="text-[11px] text-zinc-400">
                      Notes outside your scale. Great for brief spooky/boss tension or chromatic slides, as long as you resolve back to gold or teal.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="p-3 rounded-lg bg-zinc-900/90 border border-zinc-800 space-y-1.5">
                    <div className="font-bold text-zinc-100">Guardrails &amp; Smart Helpers</div>
                    <ul className="list-disc pl-4 space-y-1 text-[11px] text-zinc-400">
                      <li><strong className="text-zinc-200">Scale-Lock:</strong> Keeps drawing, left piano keys, QWERTY, and USB MIDI white keys locked in-key. Hold <span className="font-mono text-amber-300">Alt</span> to bypass temporarily.</li>
                      <li><strong className="text-zinc-200">Fold to Scale:</strong> Hides all out-of-scale rows so every visible row sounds right.</li>
                      <li><strong className="text-zinc-200">Chord Flavors:</strong> Turn any chord into <span className="font-mono text-amber-300">sus2/sus4</span> (dreamy RPG), <span className="font-mono text-amber-300">maj7/m7</span> (cozy town), or <span className="font-mono text-amber-300">5</span> (rock/boss power chord).</li>
                      <li><strong className="text-zinc-200">Turnaround Helper:</strong> Suggests proven final-bar chords that pull your ear smoothly back into Bar 1.</li>
                      <li><strong className="text-zinc-200">Mix Health Coach:</strong> Flags off-key notes (with 1-click <em>Snap to Scale</em>) and warns if Pad chords crowd the Bass octave.</li>
                    </ul>
                  </div>

                  <div className="p-3 rounded-lg bg-zinc-900/90 border border-zinc-800 space-y-1.5">
                    <div className="font-bold text-zinc-100">Choosing a Scale by Game Mood</div>
                    <div className="space-y-1 text-[11px]">
                      <div><span className="font-semibold text-amber-300">Major:</span> Bright, heroic overworlds, cozy towns, victory</div>
                      <div><span className="font-semibold text-amber-300">Natural Minor:</span> Emotional stories, dungeons, bittersweet themes</div>
                      <div><span className="font-semibold text-amber-300">Dorian:</span> Mysterious sci-fi, cool stealth, adventurous caves</div>
                      <div><span className="font-semibold text-amber-300">Phrygian / Phrygian Dom:</span> Dark bosses, desert ruins, intense tension</div>
                      <div><span className="font-semibold text-amber-300">Mixolydian:</span> Upbeat action, road trips, retro platformers</div>
                      <div><span className="font-semibold text-amber-300">Harmonic Minor:</span> Gothic castles, vampires, dramatic villains (includes Augmented chords!)</div>
                      <div><span className="font-semibold text-amber-300">Locrian:</span> Horror, psychological dread, unstable ambushes</div>
                    </div>
                  </div>
                </div>
              </>
            )}

            {activeTopic === 'adaptive' && (
              <>
                <div>
                  <h3 className="text-sm font-bold text-emerald-300 mb-1">
                    Adaptive Game Music: Vertical vs. Horizontal
                  </h3>
                  <p className="text-zinc-400">
                    Game music reacts to the player in real time using two techniques — TheoryDAW supports both together.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-lg bg-emerald-500/10 border border-emerald-500/35 space-y-1.5">
                    <div className="font-bold text-emerald-200">
                      1. Vertical Layering (Intensity 0% → 100%)
                    </div>
                    <p className="text-[11px] text-zinc-300">
                      All 5 stems (Pad, Pulse, Bass, Percussion, Lead) stay locked in sync. Each stem’s <span className="font-mono text-emerald-300">Int≥</span> slider in the left sidebar sets when it fades in as game intensity rises:
                    </p>
                    <div className="text-[11px] font-mono bg-zinc-950/70 rounded p-2 text-zinc-300">
                      0% → Pad only (calm stealth)<br />
                      30% → + Bass &amp; Pulse (enemy nearby)<br />
                      60% → + Drums (spotted!)<br />
                      80% → + Lead Melody (full action!)
                    </div>
                    <p className="text-[10px] text-zinc-400">
                      Test it in the <strong>Game Simulator</strong> drawer by turning on <em>Vertical Intensity Layering</em> and dragging the Intensity slider.
                    </p>
                  </div>

                  <div className="p-3.5 rounded-lg bg-cyan-500/10 border border-cyan-500/35 space-y-1.5">
                    <div className="font-bold text-cyan-200">
                      2. Horizontal Branching (Game States)
                    </div>
                    <p className="text-[11px] text-zinc-300">
                      Create separate sections for different moments (e.g. <em>Intro</em>, <em>Exploration</em>, <em>Alert</em>, <em>Combat</em>, <em>Ending</em>) and control how transitions happen in the <strong>Flow Map</strong>:
                    </p>
                    <ul className="list-disc pl-4 space-y-1 text-[11px] text-zinc-300">
                      <li><strong>Enter On:</strong> Wait for <em>Next Beat</em>, <em>Next Bar</em>, <em>4-Bar Phrase</em>, or <em>End of Loop</em> so switches never feel off-beat.</li>
                      <li><strong>Fill Bridge:</strong> Plays a 1-bar drum buildup right before switching into that state.</li>
                      <li><strong>Keep Beat:</strong> Phase-locked swap (Banjo-Kazooie style) — switches instruments/arrangement on the exact same beat!</li>
                      <li><strong>After:</strong> Auto-flow when a section finishes (e.g., <em>Intro → Exploration</em>, or <em>Ending → Stop</em>).</li>
                    </ul>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="p-3 rounded-lg bg-zinc-900/90 border border-zinc-800 space-y-1">
                    <div className="font-bold text-amber-300">Flow Map vs. Song Sequence (Playlist)</div>
                    <p className="text-[11px] text-zinc-400">
                      Use <strong>Flow Map</strong> to configure interactive in-game rules (exported to Unity). Use <strong>Sequence</strong> when you want a fixed linear playlist that repeats states in order (e.g., <em>Exploration → Alert → Exploration → Combat</em>).
                    </p>
                  </div>
                  <div className="p-3 rounded-lg bg-purple-500/10 border border-purple-500/35 space-y-1">
                    <div className="font-bold text-purple-200">Pro Tip: Writing Clean Stingers</div>
                    <p className="text-[11px] text-zinc-300">
                      Stingers play <em>over</em> your active loop (auto-snapping to the next beat and gently ducking the loop by -9 dB). Keep stingers sparse — mute Bass &amp; Pads and stick to a short Lead motif + 1 Percussion hit!
                    </p>
                  </div>
                </div>
              </>
            )}

            {activeTopic === 'soundfonts' && (
              <>
                <div>
                  <h3 className="text-sm font-bold text-purple-300 mb-1">
                    Custom Instruments &amp; Popular Free SoundFonts
                  </h3>
                  <p className="text-zinc-400">
                    Click <strong>Instruments</strong> in the top bar to load <span className="font-mono text-zinc-200">.sf2</span> SoundFonts, <span className="font-mono text-zinc-200">.sfz</span> (<span className="font-mono text-zinc-200">.zip</span>) libraries, or <span className="font-mono text-zinc-200">.wav/.ogg</span> one-shots. Use the search box, compatibility badges, 1-bar stem preview, and <em>Apply to all states</em> checkbox to swap sounds fast.
                  </p>
                </div>

                {/* Trusted Free Directories */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {SOUNDFONT_DIRECTORIES.map((dir) => (
                    <a
                      key={dir.label}
                      href={dir.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2.5 rounded-lg bg-purple-500/10 hover:bg-purple-500/20 border border-purple-500/35 transition flex flex-col gap-0.5 group"
                    >
                      <span className="flex items-center justify-between gap-1 font-semibold text-purple-200 group-hover:text-purple-100">
                        {dir.label}
                        <ExternalLink className="w-3 h-3 shrink-0 opacity-75 group-hover:opacity-100" />
                      </span>
                      <span className="text-[10px] text-zinc-400">{dir.desc}</span>
                    </a>
                  ))}
                </div>

                <div className="space-y-3">
                  {SOUNDFONT_GENRES.map((group) => (
                    <div
                      key={group.genre}
                      className="rounded-lg bg-zinc-900/90 border border-zinc-800 p-3 space-y-2"
                    >
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase tracking-wider ${group.badge}`}
                      >
                        {group.genre}
                      </span>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        {group.picks.map((pick) => (
                          <div
                            key={pick.name}
                            className="p-2.5 rounded bg-zinc-950/80 border border-zinc-800/80 flex flex-col justify-between gap-1.5"
                          >
                            <div className="space-y-0.5">
                              <div className="flex items-center justify-between gap-2">
                                {pick.url ? (
                                  <a
                                    href={pick.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="font-semibold text-zinc-100 hover:text-purple-300 transition inline-flex items-center gap-1"
                                  >
                                    {pick.name}
                                    <ExternalLink className="w-3 h-3 shrink-0 text-purple-400" />
                                  </a>
                                ) : (
                                  <span className="font-semibold text-zinc-100">{pick.name}</span>
                                )}
                                <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-zinc-800 text-zinc-300 shrink-0">
                                  {pick.format}
                                </span>
                              </div>
                              <div className="text-[10px] text-amber-300/90">{pick.bestFor}</div>
                              <div className="text-[10px] text-zinc-400">{pick.notes}</div>
                            </div>
                            {pick.url && (
                              <div>
                                <a
                                  href={pick.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[10px] font-semibold text-purple-300 hover:text-purple-200 underline underline-offset-2"
                                >
                                  {pick.linkLabel ?? 'Download / Browse'}
                                  <ExternalLink className="w-2.5 h-2.5" />
                                </a>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}

            {activeTopic === 'export' && (
              <>
                <div>
                  <h3 className="text-sm font-bold text-sky-300 mb-1">
                    Exporting Seamless Audio, MIDI &amp; Project Backups
                  </h3>
                  <p className="text-zinc-400">
                    Click <strong>Export</strong> in the top-right to render a ready-to-use <span className="font-mono text-zinc-200">.zip</span> bundle directly in your browser.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-lg bg-zinc-900/90 border border-zinc-800 space-y-1.5">
                    <div className="font-bold text-zinc-100">Seamless 2-Pass Loopable .WAV Stems</div>
                    <p className="text-[11px] text-zinc-400">
                      For looping sections, TheoryDAW renders <strong>2 full passes</strong> offline and slices out the 2nd pass. That means reverb, delay, and synth release tails from the end of the loop wrap seamlessly into Beat 1 with <strong>zero click or gap</strong>!
                    </p>
                  </div>
                  <div className="p-3.5 rounded-lg bg-zinc-900/90 border border-zinc-800 space-y-1.5">
                    <div className="font-bold text-zinc-100">Standard .MID Files (for Desktop DAWs / VSTs)</div>
                    <p className="text-[11px] text-zinc-400">
                      Every section also exports a multi-track <span className="font-mono text-zinc-200">.mid</span> file with tempo &amp; time signature preserved — drag it into Reaper, Ableton, FL Studio, or Logic if you ever want to render with desktop VST plugins.
                    </p>
                  </div>
                  <div className="p-3.5 rounded-lg bg-zinc-900/90 border border-zinc-800 space-y-1.5">
                    <div className="font-bold text-zinc-100">music_manifest.json</div>
                    <p className="text-[11px] text-zinc-400">
                      Contains BPM, time signature, bar counts, every stem’s <span className="font-mono text-emerald-300">intensityMin/Max</span>, section roles (<span className="font-mono">intro / loop / outro / stinger</span>), <span className="font-mono">nextSection</span> auto-flow links, and transition quantization rules.
                    </p>
                  </div>
                  <div className="p-3.5 rounded-lg bg-zinc-900/90 border border-zinc-800 space-y-1.5">
                    <div className="font-bold text-zinc-100">Save / Load Project JSON</div>
                    <p className="text-[11px] text-zinc-400">
                      Your work auto-saves to browser storage after every edit, and you can use the <strong>Save / Load</strong> icon buttons in the top-right to back up or share <span className="font-mono">.json</span> project files.
                    </p>
                  </div>
                </div>
              </>
            )}

            {activeTopic === 'unity' && (
              <>
                <div>
                  <h3 className="text-sm font-bold text-rose-300 mb-1">
                    Unity 2022 LTS &amp; Unity 6 Setup Guide
                  </h3>
                  <p className="text-zinc-400">
                    The Export <span className="font-mono text-zinc-200">.zip</span> includes 3 drop-in C# scripts (<span className="font-mono text-zinc-200">AdaptiveMusicManifest.cs</span>, <span className="font-mono text-zinc-200">AdaptiveMusicManager.cs</span>, and <span className="font-mono text-zinc-200">AdaptiveMusicTriggerZone.cs</span>) with zero third-party dependencies.
                  </p>
                </div>

                <div className="p-3.5 rounded-lg bg-zinc-900/90 border border-zinc-800 space-y-2">
                  <div className="font-bold text-zinc-100">Quick 4-Step Setup</div>
                  <ol className="list-decimal pl-4 space-y-1.5 text-[11px] text-zinc-300">
                    <li>Unzip your export bundle into <span className="font-mono text-amber-300">Assets/Audio/AdaptiveMusic/</span> in your Unity project.</li>
                    <li>Create an empty GameObject named <span className="font-mono text-amber-300">AdaptiveMusicManager</span> and attach the <span className="font-mono text-amber-300">AdaptiveMusicManager</span> script.</li>
                    <li>Drag <span className="font-mono text-amber-300">music_manifest.json</span> into the <em>Manifest Json</em> slot, and drag your exported <span className="font-mono">.wav</span> stem clips into the <em>Audio Clips</em> list.</li>
                    <li>For no-code zone triggers, add <span className="font-mono text-amber-300">AdaptiveMusicTriggerZone</span> to any Collider (with <em>Is Trigger</em> checked) and pick the target State or Intensity!</li>
                  </ol>
                </div>

                <div className="p-3.5 rounded-lg bg-zinc-900/90 border border-zinc-800 space-y-2">
                  <div className="font-bold text-zinc-100">Driving Adaptive Music from C#</div>
                  <pre className="p-3 rounded-lg bg-zinc-950 border border-zinc-800 text-[11px] font-mono text-emerald-300 overflow-x-auto">{`// 1. Smoothly fade vertical stem layers (0.0 = calm, 1.0 = max intensity)
AdaptiveMusicManager.Instance.SetIntensity(0.75f);

// 2. Quantized horizontal switch (respects Next Beat / Next Bar / Keep Beat)
AdaptiveMusicManager.Instance.TransitionToState("Combat");

// 3. Fire a one-shot overlay stinger (e.g., item pickup, victory, spotted)
AdaptiveMusicManager.Instance.PlayStinger("Victory_Stinger");`}</pre>
                  <p className="text-[10px] text-zinc-400">
                    Tip: In Unity’s AudioClip import settings, set <strong>Load Type</strong> to <em>Decompress On Load</em> (or <em>Compressed In Memory</em>) and <strong>Vorbis</strong> compression for tight, sample-accurate stem sync.
                  </p>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
