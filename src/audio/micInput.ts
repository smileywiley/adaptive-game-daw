/**
 * Browser-native Web Audio microphone pitch detection (YIN) & drum transient/beatbox engine.
 * Zero external dependencies — works offline on desktop and mobile browsers.
 */

export interface PitchDetectionResult {
  frequency: number;
  clarity: number; // 0..1 (higher = cleaner periodic pitch)
}

export interface MidiAndCents {
  midi: number;
  cents: number; // -50..+50
}

/**
 * YIN fundamental frequency estimator (de Cheveigné & Kawahara, 2002).
 * Accurately tracks humming, singing, and whistling from ~65 Hz (C2) to ~1400 Hz (F6).
 */
export function detectPitchYin(
  buffer: Float32Array,
  sampleRate: number,
  minHz = 65,
  maxHz = 1400,
  threshold = 0.22,
): PitchDetectionResult | null {
  const halfLen = Math.floor(buffer.length / 2);
  const minTau = Math.max(2, Math.floor(sampleRate / maxHz));
  const maxTau = Math.min(halfLen - 1, Math.floor(sampleRate / minHz));
  if (maxTau <= minTau) return null;

  // Remove DC offset (common on phone & USB mics) so autocorrelation isn't skewed
  let mean = 0;
  for (let i = 0; i < buffer.length; i++) mean += buffer[i];
  mean /= buffer.length;

  const centered = new Float32Array(buffer.length);
  for (let i = 0; i < buffer.length; i++) centered[i] = buffer[i] - mean;

  // Step 1 & 2: Difference function d(tau) MUST start at tau = 1 so CMNDF runningSum is accurate
  const diff = new Float32Array(maxTau + 1);
  for (let tau = 1; tau <= maxTau; tau++) {
    let sum = 0;
    for (let i = 0; i < halfLen; i++) {
      const delta = centered[i] - centered[i + tau];
      sum += delta * delta;
    }
    diff[tau] = sum;
  }

  // Step 3: Cumulative mean normalized difference function (CMNDF)
  const cmndf = new Float32Array(maxTau + 1);
  cmndf[0] = 1;
  let runningSum = 0;
  for (let tau = 1; tau <= maxTau; tau++) {
    runningSum += diff[tau];
    cmndf[tau] = runningSum > 0 ? (diff[tau] * tau) / runningSum : 1;
  }

  // Step 4: Find first local minimum below threshold
  let bestTau = -1;
  for (let tau = minTau; tau <= maxTau; tau++) {
    if (cmndf[tau] < threshold) {
      while (tau + 1 <= maxTau && cmndf[tau + 1] < cmndf[tau]) {
        tau++;
      }
      bestTau = tau;
      break;
    }
  }

  // Fallback: global minimum if still reasonably periodic (handles breathy humming)
  if (bestTau === -1) {
    let minVal = 1;
    for (let tau = minTau; tau <= maxTau; tau++) {
      if (cmndf[tau] < minVal) {
        minVal = cmndf[tau];
        bestTau = tau;
      }
    }
    if (bestTau === -1 || minVal > 0.42) return null;
  }

  // Step 5: Parabolic interpolation around bestTau for sub-sample precision
  let betterTau = bestTau;
  if (bestTau > minTau && bestTau < maxTau) {
    const s0 = cmndf[bestTau - 1];
    const s1 = cmndf[bestTau];
    const s2 = cmndf[bestTau + 1];
    const denom = 2 * (2 * s1 - s2 - s0);
    if (Math.abs(denom) > 1e-6) {
      betterTau = bestTau + (s2 - s0) / denom;
    }
  }

  const frequency = sampleRate / betterTau;
  if (!Number.isFinite(frequency) || frequency < minHz || frequency > maxHz) {
    return null;
  }

  const clarity = Math.max(0, Math.min(1, 1 - cmndf[bestTau]));
  return { frequency, clarity };
}

/** Converts a frequency in Hz to nearest MIDI note (A4 = 440 Hz = MIDI 69) and cents offset. */
export function frequencyToMidiAndCents(freq: number): MidiAndCents {
  const exactMidi = 69 + 12 * Math.log2(freq / 440);
  const midi = Math.round(exactMidi);
  const cents = Math.round((exactMidi - midi) * 100);
  return { midi, cents };
}

export interface GridSlotPitchSample {
  midi: number;
  weight: number; // clarity * rms
}

/**
 * Picks the single dominant MIDI pitch inside a grid slot (1/4, 1/8, or 1/16 beat)
 * using clarity-and-loudness weighted voting, ignoring brief vocal glides/scoops.
 * Returns null if the slot was mostly silent.
 */
export function resolveGridSlotPitch(
  samples: GridSlotPitchSample[],
  totalFrames: number,
): number | null {
  if (samples.length < 2) return null;
  if (totalFrames > 0 && samples.length / totalFrames < 0.22) return null;

  const scores = new Map<number, number>();
  for (const s of samples) {
    scores.set(s.midi, (scores.get(s.midi) ?? 0) + Math.max(0.0001, s.weight));
  }

  let bestMidi: number | null = null;
  let bestScore = -1;
  for (const [midi, score] of scores.entries()) {
    if (score > bestScore) {
      bestScore = score;
      bestMidi = midi;
    }
  }
  return bestMidi;
}

/**
 * Classifies a percussive onset into 3 beatbox/drum buckets based on FFT band energy:
 * - Low dominant (60–280 Hz: "buh", desk thump) -> Kick (36)
 * - Mid dominant (300–2500 Hz: "kuh", "pah", hand clap) -> Snare (38)
 * - High dominant (3200–10000 Hz: "tss", "chh", metallic tap) -> Closed Hat (42)
 */
export function classifyDrumHitFromSpectrum(
  freqData: Uint8Array,
  sampleRate: number,
  fftSize: number,
): 36 | 38 | 42 {
  const binHz = sampleRate / fftSize;
  let lowSum = 0;
  let lowCount = 0;
  let midSum = 0;
  let midCount = 0;
  let highSum = 0;
  let highCount = 0;

  for (let i = 1; i < freqData.length; i++) {
    const hz = i * binHz;
    const val = freqData[i];
    if (hz >= 55 && hz <= 280) {
      lowSum += val;
      lowCount++;
    } else if (hz > 280 && hz <= 2600) {
      midSum += val;
      midCount++;
    } else if (hz > 3000 && hz <= 10500) {
      highSum += val;
      highCount++;
    }
  }

  const lowAvg = lowCount > 0 ? lowSum / lowCount : 0;
  const midAvg = midCount > 0 ? midSum / midCount : 0;
  const highAvg = highCount > 0 ? highSum / highCount : 0;

  // Weight high band slightly since vocal "tss" has less raw dB than low "buh"
  const highWeighted = highAvg * 1.45;
  const lowWeighted = lowAvg * 1.15;

  if (highWeighted >= lowWeighted && highWeighted >= midAvg && highAvg > 18) {
    return 42; // Closed Hat
  }
  if (lowWeighted >= midAvg * 1.08) {
    return 36; // Kick
  }
  return 38; // Snare / Clap
}

export interface MicFrameData {
  rms: number; // 0..1 normalized loudness
  pitch: PitchDetectionResult | null;
  midi: number | null;
  cents: number;
  onset: boolean;
  beatboxMidi: 36 | 38 | 42;
}

export interface MicListenerHandle {
  stop: () => void;
  setThreshold: (rmsGate: number) => void;
}

/**
 * Starts a dedicated Web Audio microphone listener using a separate AudioContext
 * so it never interferes with Tone.js playback on desktop or mobile browsers.
 */
export async function startMicListener(
  onFrame: (frame: MicFrameData) => void,
  initialGate = 0.012,
): Promise<MicListenerHandle> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    throw new Error('Microphone access is not supported in this browser.');
  }

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: true,
      },
    });
  } catch {
    // Fallback for browsers/devices that reject advanced audio constraints
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  }

  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new AudioCtx();
  if (audioCtx.state === 'suspended') {
    await audioCtx.resume();
  }

  const source = audioCtx.createMediaStreamSource(stream);
  const analyser = audioCtx.createAnalyser();
  analyser.fftSize = 2048;
  analyser.smoothingTimeConstant = 0.2;
  source.connect(analyser);

  const timeBuf = new Float32Array(analyser.fftSize);
  const freqBuf = new Uint8Array(analyser.frequencyBinCount);

  let rmsGate = initialGate;
  let prevRms = 0;
  let lastOnsetMs = 0;
  let rafId = 0;
  let stopped = false;

  const tick = () => {
    if (stopped) return;
    analyser.getFloatTimeDomainData(timeBuf);
    analyser.getByteFrequencyData(freqBuf);

    // Compute DC-centered RMS loudness
    let mean = 0;
    for (let i = 0; i < timeBuf.length; i++) mean += timeBuf[i];
    mean /= timeBuf.length;
    let sumSq = 0;
    for (let i = 0; i < timeBuf.length; i++) {
      const s = timeBuf[i] - mean;
      sumSq += s * s;
    }
    const rms = Math.sqrt(sumSq / timeBuf.length);

    // Transient / drum onset detection with 95ms refractory cooldown
    const nowMs = performance.now();
    const onsetThreshold = Math.max(rmsGate * 1.15, 0.012);
    const isRisingEdge = rms > onsetThreshold && rms > prevRms * 1.38 + 0.004;
    const onset = isRisingEdge && nowMs - lastOnsetMs >= 95;
    if (onset) {
      lastOnsetMs = nowMs;
    }
    prevRms = prevRms * 0.65 + rms * 0.35;

    let pitch: PitchDetectionResult | null = null;
    let midi: number | null = null;
    let cents = 0;

    if (rms >= rmsGate) {
      pitch = detectPitchYin(timeBuf, audioCtx.sampleRate);
      if (pitch && pitch.clarity >= 0.58) {
        const mc = frequencyToMidiAndCents(pitch.frequency);
        midi = mc.midi;
        cents = mc.cents;
      }
    }

    const beatboxMidi = onset
      ? classifyDrumHitFromSpectrum(freqBuf, audioCtx.sampleRate, analyser.fftSize)
      : 36;

    onFrame({ rms, pitch, midi, cents, onset, beatboxMidi });
    rafId = requestAnimationFrame(tick);
  };

  rafId = requestAnimationFrame(tick);

  return {
    setThreshold: (nextGate: number) => {
      rmsGate = Math.max(0.002, Math.min(0.2, nextGate));
    },
    stop: () => {
      stopped = true;
      cancelAnimationFrame(rafId);
      try {
        source.disconnect();
      } catch {
        // Ignore
      }
      stream.getTracks().forEach((t) => t.stop());
      void audioCtx.close().catch(() => {});
    },
  };
}
