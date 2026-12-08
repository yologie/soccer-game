// Final Menit 90 — WebAudio synth sounds, no audio files.
// One job: whistles, kick thumps, crowd swells, all generated in code.

/** Create the sound board. It stays silent until the first user gesture. */
export function createAudio() {
  const board = {
    ctx: null,
    master: null,
    _noise: null,
  };

  /** Unlock the AudioContext on a gesture; a no-op when audio is unavailable. */
  board.unlock = function unlock() {
    if (board.ctx) {
      if (board.ctx.state === 'suspended') board.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      board.ctx = new AC();
      board.master = board.ctx.createGain();
      board.master.gain.value = 0.5;
      board.master.connect(board.ctx.destination);
    } catch {
      board.ctx = null;
    }
  };

  function tone(freq, dur, type, vol, slideTo) {
    if (!board.ctx || !board.master) return;
    try {
      const t = board.ctx.currentTime;
      const osc = board.ctx.createOscillator();
      const gain = board.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(gain);
      gain.connect(board.master);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch { /* a failed blip never stops the game */ }
  }

  function noiseBurst(dur, vol, filterFreq) {
    if (!board.ctx || !board.master) return;
    try {
      if (!board._noise) {
        const len = board.ctx.sampleRate * 1.5;
        const buf = board.ctx.createBuffer(1, len, board.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
        board._noise = buf;
      }
      const t = board.ctx.currentTime;
      const src = board.ctx.createBufferSource();
      src.buffer = board._noise;
      src.loop = true;
      const filter = board.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = filterFreq;
      filter.Q.value = 0.8;
      const gain = board.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(vol, t + 0.15);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(board.master);
      src.start(t);
      src.stop(t + dur + 0.02);
    } catch { /* a failed swell never stops the game */ }
  }

  /** A boot hitting the ball: low thump. */
  board.kick = function kick(power) {
    tone(150, 0.12, 'sine', 0.25 + power * 0.45, 55);
    noiseBurst(0.08, 0.12, 900);
  };

  /** A short pass: soft tick. */
  board.pass = function pass() {
    tone(420, 0.07, 'triangle', 0.18, 300);
  };

  /** The referee's whistle: `blasts` short peeps, each with a pea-trill wobble. */
  board.whistle = function whistle(blasts) {
    const n = blasts || 1;
    for (let i = 0; i < n; i += 1) {
      setTimeout(() => {
        if (!board.ctx || !board.master) return;
        try {
          const t = board.ctx.currentTime;
          const osc = board.ctx.createOscillator();
          const gain = board.ctx.createGain();
          const lfo = board.ctx.createOscillator();
          const lfoGain = board.ctx.createGain();
          osc.type = 'square';
          osc.frequency.value = 2350;
          lfo.type = 'sine';
          lfo.frequency.value = 32; // the pea rattling inside the whistle
          lfoGain.gain.value = 180;
          lfo.connect(lfoGain);
          lfoGain.connect(osc.frequency);
          gain.gain.setValueAtTime(0.10, t);
          gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
          osc.connect(gain);
          gain.connect(board.master);
          osc.start(t);
          lfo.start(t);
          osc.stop(t + 0.3);
          lfo.stop(t + 0.3);
        } catch { /* a failed peep never stops the game */ }
      }, i * 340);
    }
  };

  /** The crowd erupts: a filtered-noise swell that rises and falls. */
  board.cheer = function cheer() {
    noiseBurst(2.2, 0.5, 1100);
    noiseBurst(1.4, 0.3, 700);
  };

  /** A save: a gasp, then applause-ish noise. */
  board.save = function save() {
    noiseBurst(0.9, 0.35, 1600);
    tone(880, 0.15, 'sine', 0.1, 660);
  };

  /** Woodwork: a hollow knock. */
  board.post = function post() {
    tone(190, 0.18, 'square', 0.2, 120);
  };

  /** UI click. */
  board.click = function click() {
    tone(660, 0.05, 'triangle', 0.12);
  };

  return board;
}
