import React, { useEffect, useState } from 'react';
import { Gamepad2, GitBranch, Grid3X3, Layers, ListOrdered, Music4 } from 'lucide-react';
import { TransportBar } from './components/TransportBar';
import { MissingInstrumentsBanner } from './components/MissingInstrumentsBanner';
import { StemSidebar } from './components/StemSidebar';
import { SectionTabsBar } from './components/SectionTabsBar';
import { PianoRollToolbar } from './components/PianoRollToolbar';
import { TheoryCoachBar } from './components/TheoryCoachBar';
import { MicInputBar } from './components/MicInputBar';
import { PianoRollCanvas } from './components/PianoRollCanvas';
import { GameSimulatorPanel } from './components/GameSimulatorPanel';
import { InputDock } from './components/InputDock';
import { MobilePlayPads } from './components/MobilePlayPads';
import { MoodPresetModal } from './components/MoodPresetModal';
import { InstrumentImportModal } from './components/InstrumentImportModal';
import { DrumKitBuilderModal } from './components/DrumKitBuilderModal';
import { ExportModal } from './components/ExportModal';
import { FlowMapModal } from './components/FlowMapModal';
import { SequenceModal } from './components/SequenceModal';
import { HelpModal } from './components/HelpModal';
import { useQwertyInput } from './hooks/useQwertyInput';
import { useMidiInput } from './hooks/useMidiInput';
import { useDawStore } from './store/useDawStore';
import { hydrateCustomInstrumentsFromStorage } from './audio/customInstruments';
import { audioEngine } from './audio/audioEngine';

type MobileTab = 'grid' | 'stems' | 'pads' | 'flow';

export const App: React.FC = () => {
  // Mount hardware-free QWERTY controller & Mini USB MIDI keyboard listener
  useQwertyInput();
  useMidiInput();

  // Restore any imported .sf2 / .sfz / .wav files saved in browser IndexedDB
  useEffect(() => {
    void hydrateCustomInstrumentsFromStorage().then((restored) => {
      if (restored > 0) {
        const state = useDawStore.getState();
        audioEngine.refreshCustomVoices(state.project, state.getActiveSection());
      }
    });
  }, []);

  const [mobileTab, setMobileTab] = useState<MobileTab>('grid');
  const activeStemId = useDawStore((s) => s.activeStemId);
  const section = useDawStore((s) => s.getActiveSection());
  const setFlowMapOpen = useDawStore((s) => s.setFlowMapOpen);
  const setSequenceModalOpen = useDawStore((s) => s.setSequenceModalOpen);
  const activeStem = section.stems[activeStemId];

  return (
    <div className="h-[100dvh] w-screen flex flex-col bg-zinc-950 text-zinc-100 overflow-hidden">
      <TransportBar />
      <MissingInstrumentsBanner />

      {/* Main Studio Area: Full-screen tab on mobile (< md), side-by-side workspace on desktop (>= md) */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Stems Sidebar */}
        <div className={`${mobileTab === 'stems' ? 'flex w-full' : 'hidden'} md:flex md:w-auto min-h-0`}>
          <StemSidebar />
        </div>

        {/* Piano Roll Grid */}
        <main
          className={`${
            mobileTab === 'grid' ? 'flex' : 'hidden'
          } md:flex flex-1 flex-col min-w-0 min-h-0`}
        >
          <SectionTabsBar />
          <PianoRollToolbar />
          <TheoryCoachBar />
          <MicInputBar />
          <PianoRollCanvas />
        </main>

        {/* Mobile Touch Performance Pads (mobile-only tab) */}
        {mobileTab === 'pads' && (
          <div className="flex md:hidden flex-1 flex-col min-w-0 min-h-0">
            <MobilePlayPads />
          </div>
        )}

        {/* Mobile Flow / Simulator Tab (< md) */}
        {mobileTab === 'flow' && (
          <div className="flex md:hidden flex-1 flex-col min-w-0 min-h-0">
            <div className="px-3 py-2 bg-zinc-950 border-b border-zinc-800 flex items-center gap-2">
              <button
                onClick={() => setFlowMapOpen(true)}
                className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs font-semibold cursor-pointer"
              >
                <GitBranch className="w-3.5 h-3.5" />
                Flow Map
              </button>
              <button
                onClick={() => setSequenceModalOpen(true)}
                className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 text-xs font-semibold cursor-pointer"
              >
                <ListOrdered className="w-3.5 h-3.5" />
                Sequence
              </button>
            </div>
            <div className="flex-1 flex min-h-0 overflow-hidden">
              <GameSimulatorPanel forceOpenMobile />
            </div>
          </div>
        )}

        {/* Desktop Game Simulator Drawer (>= md) */}
        <div className="hidden md:flex min-h-0">
          <GameSimulatorPanel />
        </div>
      </div>

      {/* Desktop QWERTY / MIDI Input Dock (>= md) */}
      <InputDock />

      {/* Mobile Bottom Thumb Navigation Bar (< md) */}
      <nav className="flex md:hidden items-center justify-around bg-zinc-900 border-t border-zinc-800 px-1 py-1 shrink-0 select-none">
        {(
          [
            { id: 'grid', label: 'Grid', icon: <Grid3X3 className="w-4 h-4" /> },
            { id: 'stems', label: activeStem.shortLabel, icon: <Layers className="w-4 h-4" />, dot: activeStem.color },
            { id: 'pads', label: 'Play Pads', icon: <Music4 className="w-4 h-4" /> },
            { id: 'flow', label: 'Flow', icon: <Gamepad2 className="w-4 h-4" /> },
          ] as Array<{ id: MobileTab; label: string; icon: React.ReactNode; dot?: string }>
        ).map((tab) => {
          const isSelected = mobileTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setMobileTab(tab.id)}
              className={`flex-1 flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg text-[10px] font-semibold transition cursor-pointer ${
                isSelected
                  ? 'bg-amber-500/20 text-amber-300'
                  : 'text-zinc-400 active:bg-zinc-800'
              }`}
            >
              <span className="relative">
                {tab.icon}
                {tab.dot && (
                  <span
                    className="w-2 h-2 rounded-full absolute -top-0.5 -right-1.5 border border-zinc-900"
                    style={{ backgroundColor: tab.dot }}
                  />
                )}
              </span>
              <span className="truncate max-w-[72px]">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      <MoodPresetModal />
      <InstrumentImportModal />
      <DrumKitBuilderModal />
      <ExportModal />
      <FlowMapModal />
      <SequenceModal />
      <HelpModal />
    </div>
  );
};

export default App;
