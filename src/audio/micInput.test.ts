import { describe, expect, it } from 'vitest';
import {
  classifyDrumHitFromSpectrum,
  detectPitchYin,
  frequencyToMidiAndCents,
  resolveGridSlotPitch,
} from './micInput';

function makeSineBuffer(freq: number, sampleRate = 44100, length = 2048): Float32Array {
  const buf = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    buf[i] = Math.sin((2 * Math.PI * freq * i) / sampleRate) * 0.5;
  }
  return buf;
}

describe('micInput DSP engine', () => {
  it('detects fundamental pitch accurately via YIN across vocal/whistle range', () => {
    const sampleRate = 44100;
    const targets = [
      { freq: 110, expectedMidi: 45 }, // A2
      { freq: 261.63, expectedMidi: 60 }, // C4
      { freq: 440, expectedMidi: 69 }, // A4
      { freq: 659.25, expectedMidi: 76 }, // E5
    ];

    for (const { freq, expectedMidi } of targets) {
      const res = detectPitchYin(makeSineBuffer(freq, sampleRate), sampleRate);
      expect(res).not.toBeNull();
      expect(Math.abs(res!.frequency - freq)).toBeLessThan(2.5);
      expect(res!.clarity).toBeGreaterThan(0.9);
      const { midi, cents } = frequencyToMidiAndCents(res!.frequency);
      expect(midi).toBe(expectedMidi);
      expect(Math.abs(cents)).toBeLessThanOrEqual(8);
    }
  });

  it('returns null on silence', () => {
    const silence = new Float32Array(2048);
    expect(detectPitchYin(silence, 44100)).toBeNull();
  });

  it('classifies low, mid, and high spectral bursts into Kick (36), Snare (38), and Hat (42)', () => {
    const sampleRate = 44100;
    const fftSize = 2048;
    const binHz = sampleRate / fftSize;

    const makeBandSpectrum = (minHz: number, maxHz: number): Uint8Array => {
      const arr = new Uint8Array(fftSize / 2);
      for (let i = 1; i < arr.length; i++) {
        const hz = i * binHz;
        if (hz >= minHz && hz <= maxHz) arr[i] = 200;
      }
      return arr;
    };

    expect(classifyDrumHitFromSpectrum(makeBandSpectrum(70, 180), sampleRate, fftSize)).toBe(36);
    expect(classifyDrumHitFromSpectrum(makeBandSpectrum(600, 1800), sampleRate, fftSize)).toBe(38);
    expect(classifyDrumHitFromSpectrum(makeBandSpectrum(4500, 8500), sampleRate, fftSize)).toBe(42);
  });

  it('picks the dominant pitch per grid slot and ignores vocal transition scoops or silence', () => {
    // Simulated glide through D4 (62) and E4 (64) into held G4 (67)
    const glideSamples = [
      { midi: 62, weight: 0.03 },
      { midi: 64, weight: 0.04 },
      { midi: 67, weight: 0.12 },
      { midi: 67, weight: 0.15 },
      { midi: 67, weight: 0.14 },
      { midi: 67, weight: 0.13 },
    ];
    expect(resolveGridSlotPitch(glideSamples, 8)).toBe(67);
    // Mostly silent slot returns null
    expect(resolveGridSlotPitch([{ midi: 60, weight: 0.05 }, { midi: 60, weight: 0.05 }], 20)).toBeNull();
  });
});
