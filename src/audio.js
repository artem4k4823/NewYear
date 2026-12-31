// Pure Web Audio API dreamy celesta / antique music-box synthesizer.
// Zero external audio files — works offline & on GitHub Pages!

const NOTE_FREQ = {
  Bb2: 116.54,
  C3: 130.81,
  D3: 146.83,
  E3: 164.81,
  F3: 174.61,
  G3: 196.0,
  A3: 220.0,
  Bb3: 233.08,
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  F4: 349.23,
  G4: 392.0,
  A4: 440.0,
  Bb4: 466.16,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  F5: 698.46,
  G5: 783.99,
  A5: 880.0,
  Bb5: 932.33,
  C6: 1046.5,
  D6: 1174.66,
  E6: 1318.51,
  F6: 1396.91,
  G6: 1567.98,
};

// Serene waltz-time (6/8) "Silent Night" arrangement in warm F major.
// Step unit = 1 eighth note (~0.35s for a calm, lullaby-like tempo).
function buildScore() {
  const events = [];
  const add = (step, note, dur, vel, voice) => {
    events.push({ step, note, dur, vel, voice });
  };

  const addBar = (barIndex, melody, arp) => {
    const base = barIndex * 6;
    for (const [offset, note, dur, vel = 0.88] of melody) {
      add(base + offset, note, dur, vel, 'melody');
    }
    for (const [offset, note, dur, vel = 0.34] of arp) {
      add(base + offset, note, dur, vel, 'harmony');
    }
  };

  const arpF = [
    [0, 'F3', 5.5, 0.32],
    [2, 'C4', 4.0, 0.24],
    [4, 'A4', 2.8, 0.22],
  ];
  const arpFClose = [
    [0, 'F3', 5.5, 0.32],
    [2, 'C4', 4.0, 0.24],
    [4, 'F4', 2.8, 0.20],
  ];
  const arpC7 = [
    [0, 'C3', 5.5, 0.30],
    [2, 'Bb3', 4.0, 0.24],
    [4, 'E4', 2.8, 0.22],
  ];
  const arpBb = [
    [0, 'Bb2', 5.5, 0.30],
    [2, 'F3', 4.0, 0.24],
    [4, 'D4', 2.8, 0.22],
  ];
  const arpC7End = [
    [0, 'C3', 5.5, 0.30],
    [2, 'G3', 4.0, 0.22],
    [4, 'Bb3', 2.8, 0.22],
  ];

  // Phrase 1: Silent night, holy night
  addBar(0, [[0, 'C5', 3.4, 0.86], [3, 'D5', 1.4, 0.72], [4, 'C5', 2.4, 0.80]], arpF);
  addBar(1, [[0, 'A4', 5.6, 0.78]], arpFClose);

  // Phrase 2: All is calm, all is bright
  addBar(2, [[0, 'C5', 3.4, 0.88], [3, 'D5', 1.4, 0.74], [4, 'C5', 2.4, 0.80]], arpF);
  addBar(3, [[0, 'A4', 5.6, 0.78]], arpFClose);

  // Phrase 3: Round yon virgin, mother and child
  addBar(4, [[0, 'G5', 4.2, 0.90], [4, 'G5', 2.3, 0.78]], arpC7);
  addBar(5, [[0, 'E5', 5.6, 0.82]], arpC7);
  addBar(6, [[0, 'F5', 4.2, 0.88], [4, 'F5', 2.3, 0.76]], arpF);
  addBar(7, [[0, 'C5', 5.6, 0.80]], arpF);

  // Phrase 4: Holy infant so tender and mild
  addBar(8, [[0, 'D5', 4.2, 0.86], [4, 'D5', 2.3, 0.76]], arpBb);
  addBar(9, [[0, 'F5', 3.2, 0.90], [3, 'E5', 1.3, 0.76], [4, 'D5', 2.4, 0.82]], arpBb);
  addBar(10, [[0, 'C5', 3.4, 0.86], [3, 'D5', 1.4, 0.72], [4, 'C5', 2.4, 0.80]], arpF);
  addBar(11, [[0, 'A4', 5.6, 0.78]], arpFClose);

  // Phrase 5: Sleep in heavenly peace
  addBar(12, [[0, 'D5', 4.2, 0.86], [4, 'D5', 2.3, 0.76]], arpBb);
  addBar(13, [[0, 'F5', 3.2, 0.90], [3, 'E5', 1.3, 0.76], [4, 'D5', 2.4, 0.82]], arpBb);
  addBar(14, [[0, 'C5', 3.4, 0.86], [3, 'D5', 1.4, 0.72], [4, 'C5', 2.4, 0.80]], arpF);
  addBar(15, [[0, 'A4', 5.6, 0.78]], arpFClose);

  // Phrase 6: Sleep in heavenly...
  addBar(16, [[0, 'G5', 4.2, 0.92], [4, 'G5', 2.3, 0.80]], arpC7);
  addBar(17, [[0, 'Bb5', 3.4, 0.95], [3, 'G5', 1.4, 0.78], [4, 'E5', 2.4, 0.82]], arpC7);
  addBar(18, [[0, 'F5', 5.8, 0.88]], arpF);
  addBar(19, [[0, 'A5', 5.6, 0.84]], arpF);

  // Phrase 7: ...peace (gentle music-box cadence + sparkle flourish)
  addBar(20, [[0, 'F5', 3.2, 0.84], [3, 'C5', 1.4, 0.70], [4, 'A4', 2.4, 0.74]], arpF);
  addBar(21, [[0, 'C5', 3.2, 0.78], [3, 'Bb4', 1.4, 0.66], [4, 'G4', 2.6, 0.68]], arpC7End);
  addBar(22, [[0, 'F4', 6.5, 0.76]], [
    [0, 'F3', 6.5, 0.30],
    [1.5, 'C4', 5.2, 0.22],
    [3.0, 'A4', 4.5, 0.22],
  ]);
  addBar(23, [
    [0.5, 'C5', 3.8, 0.44],
    [1.5, 'F5', 3.8, 0.46],
    [2.5, 'A5', 4.0, 0.48],
    [3.5, 'C6', 4.5, 0.42],
  ], []);

  events.sort((a, b) => a.step - b.step);
  return { events, totalSteps: 24 * 6 };
}

function createImpulseResponse(ctx, duration = 2.6, decay = 2.7) {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * duration);
  const buffer = ctx.createBuffer(2, length, rate);
  const preDelaySamples = Math.floor(rate * 0.018);

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let smooth = 0;
    for (let i = 0; i < length; i++) {
      if (i < preDelaySamples) {
        data[i] = 0;
        continue;
      }
      const t = (i - preDelaySamples) / (length - preDelaySamples);
      const env = Math.pow(1.0 - t, decay) * Math.min(1.0, (i - preDelaySamples) / (rate * 0.012));
      const white = Math.random() * 2 - 1;
      // Gentle warm lowpass damping over time
      const coeff = 0.22 + 0.58 * t;
      smooth = smooth * coeff + white * (1.0 - coeff);
      data[i] = smooth * env * 0.55;
    }
  }
  return buffer;
}

export function createMusicBox() {
  const score = buildScore();
  const stepSeconds = 0.355;

  let ctx = null;
  let masterGain = null;
  let compressor = null;
  let dryGain = null;
  let reverbGain = null;
  let convolver = null;
  let delayNode = null;
  let delayFeedback = null;
  let delayFilter = null;
  let delayWet = null;
  let noiseBuffer = null;

  let playing = false;
  let disposed = false;
  let schedulerId = null;
  let nextEventIdx = 0;
  let cycleStartTime = 0;

  function ensureContext() {
    if (disposed) return null;
    if (ctx) return ctx;

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    ctx = new AudioCtx();

    compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.knee.value = 18;
    compressor.ratio.value = 3.2;
    compressor.attack.value = 0.008;
    compressor.release.value = 0.24;

    masterGain = ctx.createGain();
    masterGain.gain.value = 0.44;

    dryGain = ctx.createGain();
    dryGain.gain.value = 0.78;

    reverbGain = ctx.createGain();
    reverbGain.gain.value = 0.38;

    convolver = ctx.createConvolver();
    convolver.buffer = createImpulseResponse(ctx, 2.7, 2.6);

    delayNode = ctx.createDelay(1.0);
    delayNode.delayTime.value = 0.355;
    delayFeedback = ctx.createGain();
    delayFeedback.gain.value = 0.24;
    delayFilter = ctx.createBiquadFilter();
    delayFilter.type = 'lowpass';
    delayFilter.frequency.value = 2600;
    delayWet = ctx.createGain();
    delayWet.gain.value = 0.16;

    // Routing: voices -> dryGain / convolver / delay -> master -> compressor -> destination
    dryGain.connect(masterGain);

    convolver.connect(reverbGain);
    reverbGain.connect(masterGain);

    delayNode.connect(delayFilter);
    delayFilter.connect(delayFeedback);
    delayFeedback.connect(delayNode);
    delayFilter.connect(delayWet);
    delayWet.connect(masterGain);

    masterGain.connect(compressor);
    compressor.connect(ctx.destination);

    // Pre-build short soft noise buffer for gentle firework sparkles
    const nLen = Math.floor(ctx.sampleRate * 0.65);
    noiseBuffer = ctx.createBuffer(1, nLen, ctx.sampleRate);
    const nData = noiseBuffer.getChannelData(0);
    for (let i = 0; i < nLen; i++) {
      nData[i] = (Math.random() * 2 - 1) * Math.pow(1.0 - i / nLen, 1.8);
    }

    return ctx;
  }

  function resumeContext() {
    const audioCtx = ensureContext();
    if (!audioCtx) return null;
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function routeVoice(node, sendReverb = 0.65, sendDelay = 0.35, cleanupAt = null) {
    if (!ctx) return;
    const tempNodes = [];
    node.connect(dryGain);
    if (sendReverb > 0) {
      const rSend = ctx.createGain();
      rSend.gain.value = sendReverb;
      node.connect(rSend);
      rSend.connect(convolver);
      tempNodes.push(rSend);
    }
    if (sendDelay > 0) {
      const dSend = ctx.createGain();
      dSend.gain.value = sendDelay;
      node.connect(dSend);
      dSend.connect(delayNode);
      tempNodes.push(dSend);
    }
    if (cleanupAt !== null && tempNodes.length > 0) {
      const ms = Math.max(150, (cleanupAt - ctx.currentTime + 0.15) * 1000);
      window.setTimeout(() => {
        try {
          node.disconnect();
          for (const tn of tempNodes) tn.disconnect();
        } catch {
          // Safe cleanup on disposed context
        }
      }, ms);
    }
  }

  function playMusicBoxNote(noteName, when, durationSec, velocity = 0.75, isHarmony = false) {
    if (!ctx || disposed) return;
    const baseFreq = NOTE_FREQ[noteName];
    if (!baseFreq) return;

    const jitterDetune = (Math.random() - 0.5) * 3.0;
    const vel = velocity * (0.94 + Math.random() * 0.12);
    const decay = Math.max(0.55, durationSec * (isHarmony ? 1.55 : 1.38));

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, when);
    env.gain.linearRampToValueAtTime(vel * 0.24, when + 0.008);
    env.gain.exponentialRampToValueAtTime(vel * 0.095, when + Math.min(0.18, decay * 0.22));
    env.gain.exponentialRampToValueAtTime(0.0001, when + decay);

    // Subtle warm lowpass so tone sounds like celesta/antique music box, never harsh
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(isHarmony ? 2400 : 4200, when);
    filter.frequency.exponentialRampToValueAtTime(isHarmony ? 1100 : 1800, when + decay * 0.85);

    // Fundamental sine
    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(baseFreq, when);
    osc1.detune.setValueAtTime(jitterDetune, when);

    // Warm second harmonic overtone
    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(baseFreq * 2.0, when);
    osc2.detune.setValueAtTime(-jitterDetune * 0.6, when);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(isHarmony ? 0.10 : 0.16, when);
    g2.gain.exponentialRampToValueAtTime(0.0001, when + decay * 0.55);

    // Delicate metallic music-box tine ping attack
    const oscPing = ctx.createOscillator();
    oscPing.type = 'sine';
    oscPing.frequency.setValueAtTime(baseFreq * (isHarmony ? 3.0 : 4.01), when);
    const gPing = ctx.createGain();
    gPing.gain.setValueAtTime(isHarmony ? 0.05 : 0.13, when);
    gPing.gain.exponentialRampToValueAtTime(0.0001, when + (isHarmony ? 0.08 : 0.14));

    osc1.connect(filter);
    osc2.connect(g2);
    g2.connect(filter);
    oscPing.connect(gPing);
    gPing.connect(filter);

    const stopTime = when + decay + 0.08;
    filter.connect(env);
    routeVoice(env, isHarmony ? 0.55 : 0.72, isHarmony ? 0.15 : 0.34, stopTime);

    osc1.start(when);
    osc2.start(when);
    oscPing.start(when);
    osc1.stop(stopTime);
    osc2.stop(stopTime);
    oscPing.stop(stopTime);
  }

  function scheduleTick() {
    if (!playing || !ctx || disposed) return;
    if (ctx.state !== 'running') return;

    const lookAhead = 0.48;
    const now = ctx.currentTime;

    while (true) {
      const ev = score.events[nextEventIdx];
      const eventTime = cycleStartTime + ev.step * stepSeconds;
      if (eventTime > now + lookAhead) break;

      if (eventTime >= now - 0.06) {
        const playAt = Math.max(now + 0.01, eventTime);
        playMusicBoxNote(
          ev.note,
          playAt,
          ev.dur * stepSeconds,
          ev.vel,
          ev.voice === 'harmony'
        );
      }

      nextEventIdx += 1;
      if (nextEventIdx >= score.events.length) {
        nextEventIdx = 0;
        cycleStartTime += score.totalSteps * stepSeconds;
      }
    }
  }

  function startPlayback() {
    const audioCtx = resumeContext();
    if (!audioCtx || disposed) return;

    playing = true;
    const now = audioCtx.currentTime;
    // Slight warm lead-in so first note attacks cleanly
    if (cycleStartTime === 0 || cycleStartTime + score.totalSteps * stepSeconds < now) {
      cycleStartTime = now + 0.08;
      nextEventIdx = 0;
    }

    if (masterGain) {
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setValueAtTime(Math.max(masterGain.gain.value, 0.001), now);
      masterGain.gain.linearRampToValueAtTime(0.44, now + 0.25);
    }

    if (schedulerId === null) {
      schedulerId = window.setInterval(scheduleTick, 120);
    }
    scheduleTick();
  }

  function stopPlayback() {
    playing = false;
    if (schedulerId !== null) {
      window.clearInterval(schedulerId);
      schedulerId = null;
    }
    if (ctx && masterGain) {
      const now = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setValueAtTime(masterGain.gain.value, now);
      masterGain.gain.linearRampToValueAtTime(0.001, now + 0.28);
      // Reset cursor gracefully after fade-out
      cycleStartTime = 0;
      nextEventIdx = 0;
    }
  }

  function setEnabled(enabled) {
    if (enabled) {
      startPlayback();
    } else {
      stopPlayback();
    }
    return playing;
  }

  function toggle() {
    return setEnabled(!playing);
  }

  function isPlaying() {
    return playing;
  }

  function playChime() {
    const audioCtx = resumeContext();
    if (!audioCtx || disposed) return;

    const now = audioCtx.currentTime + 0.02;
    // Ensure audible even if music box loop is paused
    if (!playing && masterGain) {
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setValueAtTime(0.44, now);
    }

    const chimeNotes = ['F5', 'A5', 'C6', 'E6', 'G6'];
    chimeNotes.forEach((n, idx) => {
      playMusicBoxNote(n, now + idx * 0.068, 1.55 - idx * 0.1, 0.72 - idx * 0.04, false);
    });
  }

  function playFireworkPop() {
    const audioCtx = resumeContext();
    if (!audioCtx || disposed) return;

    const now = audioCtx.currentTime + 0.01;
    if (!playing && masterGain) {
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setValueAtTime(0.44, now);
    }

    // 1. Soft distant muffled bloom thump
    const thump = audioCtx.createOscillator();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(125 + Math.random() * 25, now);
    thump.frequency.exponentialRampToValueAtTime(38, now + 0.24);
    const thumpGain = audioCtx.createGain();
    thumpGain.gain.setValueAtTime(0.0001, now);
    thumpGain.gain.linearRampToValueAtTime(0.14, now + 0.012);
    thumpGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    thump.connect(thumpGain);
    routeVoice(thumpGain, 0.52, 0.0, now + 0.4);
    thump.start(now);
    thump.stop(now + 0.32);

    // 2. Gentle filtered air puff
    if (noiseBuffer) {
      const noise = audioCtx.createBufferSource();
      noise.buffer = noiseBuffer;
      const bp = audioCtx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(950 + Math.random() * 450, now);
      bp.Q.value = 0.85;
      const nGain = audioCtx.createGain();
      nGain.gain.setValueAtTime(0.0001, now);
      nGain.gain.linearRampToValueAtTime(0.11, now + 0.02);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
      noise.connect(bp);
      bp.connect(nGain);
      routeVoice(nGain, 0.65, 0.15, now + 0.55);
      noise.start(now);
      noise.stop(now + 0.46);
    }

    // 3. Delicate fairy-sparkle crackles
    const sparkles = 4 + Math.floor(Math.random() * 3);
    for (let i = 0; i < sparkles; i++) {
      const at = now + 0.06 + Math.random() * 0.34;
      const osc = audioCtx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(2100 + Math.random() * 2600, at);
      const sg = audioCtx.createGain();
      sg.gain.setValueAtTime(0.0001, at);
      sg.gain.linearRampToValueAtTime(0.032 + Math.random() * 0.02, at + 0.006);
      sg.gain.exponentialRampToValueAtTime(0.0001, at + 0.085 + Math.random() * 0.06);
      osc.connect(sg);
      routeVoice(sg, 0.6, 0.25, at + 0.25);
      osc.start(at);
      osc.stop(at + 0.18);
    }
  }

  function dispose() {
    disposed = true;
    playing = false;
    if (schedulerId !== null) {
      window.clearInterval(schedulerId);
      schedulerId = null;
    }
    if (ctx) {
      try {
        ctx.close();
      } catch {
        // Ignore close errors on already-closed contexts
      }
      ctx = null;
    }
  }

  return {
    toggle,
    setEnabled,
    isPlaying,
    playChime,
    playFireworkPop,
    dispose,
  };
}
