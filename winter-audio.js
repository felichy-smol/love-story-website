// A quiet arrangement of the traditional carol Silent Night.
function winterAudio(button, preference) {
  const score = [
    [48,67,0,0,69,67,0], [48,64], [48,67,0,0,69,67,0], [48,64],
    [43,74,0,0,0,74], [43,71], [48,72,0,0,0,72], [48,67],
    [41,69,0,0,0,69], [41,72,0,0,71,69], [48,67,0,0,69,67], [48,64],
    [41,69,0,0,0,69], [41,72,0,0,71,69], [48,67,0,0,69,67], [48,64],
    [43,74,0,0,0,74], [43,77,0,0,74,71], [48,72], [48,76],
    [48,72,0,67,0,64], [43,67,0,0,65,62], [48,60], [48], [0], [0]
  ];
  let context, output, timer, bar = 0, next = 0, unlocked = false;
  let enabled = preference('sound') !== 'off';
  const beat = .36;

  function tone(hz, when, volume, decay, harmonics) {
    harmonics.forEach(([ratio, strength], i) => {
      const osc = context.createOscillator(), gain = context.createGain();
      osc.frequency.value = hz * ratio;
      gain.gain.setValueAtTime(0, when);
      gain.gain.linearRampToValueAtTime(volume * strength, when + .013);
      const end = when + decay / (1 + i * .38);
      gain.gain.exponentialRampToValueAtTime(.00001, end);
      osc.connect(gain).connect(output);
      osc.start(when);
      osc.stop(end + .02);
    });
  }
  function key(note, time, volume) {
    tone(440 * 2 ** ((note - 69) / 12), time, volume, 3.8,
      [[1,1],[2.001,.37],[3.006,.14],[4.01,.07],[6.02,.04]]);
  }
  function schedule() {
    if (context.state !== 'running') return;
    if (next < context.currentTime) next = context.currentTime + .06;
    while (next < context.currentTime + .6) {
      const [bass, ...melody] = score[bar];
      if (bass) {
        key(bass, next, .045);
        key(bass + 7, next + beat * 2, .025);
        key(bass + 16, next + beat * 4, .022);
      }
      melody.forEach((note,i) => { if (note) key(note, next + beat * i, .06); });
      next += 6 * beat;
      bar = (bar + 1) % score.length;
    }
  }
  function update() {
    const playing = enabled && unlocked && context?.state === 'running';
    button.setAttribute('aria-pressed', String(!!playing));
    button.title = playing ? 'mute music and sounds' : 'play Christmas music';
    clearInterval(timer);
    if (playing) {
      schedule();
      timer = setInterval(schedule, 300);
    }
  }
  function sync() {
    if (!enabled || !unlocked || document.hidden) {
      if (context) context.suspend().catch(() => {});
    } else {
      try {
        if (!context) {
          context = new AudioContext();
          output = context.createGain();
          output.connect(context.destination);
          context.onstatechange = update;
        }
        if (context.state !== 'running') context.resume().catch(update);
      } catch {
        button.hidden = true;
      }
    }
    update();
  }
  // Returning visitors may need a gesture before the browser permits playback.
  function resume(event) {
    if (unlocked && enabled && context?.state !== 'running' && !button.contains(event.target)) sync();
  }
  document.addEventListener('pointerdown', resume);
  document.addEventListener('keydown', resume);
  document.addEventListener('visibilitychange', sync);
  button.onclick = () => {
    enabled = button.getAttribute('aria-pressed') !== 'true';
    preference('sound', enabled ? 'on' : 'off');
    sync();
  };
  return {
    setOpen(value) { unlocked = value; sync(); },
    chime(coffee = false) {
      if (!enabled || !unlocked || !context) return;
      const notes = coffee ? [1180] : [1318,1760,2093,2637];
      notes.forEach((hz,i) => tone(hz, context.currentTime + i * .105,
        coffee ? .045 : .022, coffee ? 1.6 : .88, [[1,1],[2.33,.35],[3.74,.22]]));
    }
  };
}
