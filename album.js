function initAlbum(onActive) {
  const $ = id => document.getElementById(id);
  const dialog = $('albumDialog'), form = $('albumUnlock'), deck = $('albumDeck');
  const player = $('albumAudio'), scrub = $('songSeek'), play = $('playSong');
  const songs = Array.from($('songs').children);
  const status = text => { $('albumStatus').textContent = text; };
  const clock = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2,'0')}`;
  let baseKey, selected = 0, loaded = -1, url, request;
  function remember(password) {
    // Keep only an in-memory non-exportable key. Never send or persist the password.
    baseKey = password && crypto.subtle?.importKey('raw', new TextEncoder().encode(password),
      'PBKDF2', false, ['deriveKey']);
  }
  function clearTrack() {
    request?.abort();
    player.pause();
    player.removeAttribute('src');
    player.load();
    if (url) URL.revokeObjectURL(url);
    url = null;
    loaded = -1;
    scrub.disabled = true;
    scrub.value = 0;
    $('elapsed').textContent = '0:00';
  }
  function controls() {
    const playing = !player.paused;
    dialog.classList.toggle('playing', playing);
    play.setAttribute('aria-label', playing ? 'Pause' : 'Play');
  }
  async function start() {
    try {
      await player.play();
      status('');
    } catch (error) {
      if (error.name !== 'AbortError') status('tap play to start ♡');
    }
  }
  async function load(index, autoplay) {
    clearTrack();
    selected = (index + songs.length) % songs.length;
    songs.forEach((s,i) => s.setAttribute('aria-current', String(i === selected)));
    $('length').textContent = clock(Number(songs[selected].dataset.seconds));
    const track = selected + 1;
    request = new AbortController();
    const {signal} = request;
    play.disabled = true;
    form.querySelector('button').disabled = true;
    status('unwrapping…');
    try {
      const response = await fetch(`album/${track}.bin`, {signal});
      if (!response.ok) throw new Error('Download failed');
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (signal.aborted) return;
      // File layout: 16-byte salt, 12-byte IV, ciphertext with GCM tag.
      const key = await crypto.subtle.deriveKey({
        name:'PBKDF2', hash:'SHA-256', iterations:600000, salt:bytes.subarray(0,16)
      }, await baseKey, {name:'AES-GCM', length:256}, false, ['decrypt']);
      const mp3 = await crypto.subtle.decrypt({
        name:'AES-GCM', iv:bytes.subarray(16,28), additionalData:Uint8Array.of(track)
      }, key, bytes.subarray(28));
      if (signal.aborted) return;
      form.hidden = true;
      deck.hidden = false;
      url = URL.createObjectURL(new Blob([mp3], {type:'audio/mpeg'}));
      loaded = selected;
      player.src = url;
      status('');
      if (autoplay) await start();
    } catch (error) {
      if (signal.aborted) return;
      if (error.name === 'OperationError') {
        baseKey = null;
        form.hidden = false;
        deck.hidden = true;
        status('that didn’t unlock the album. try our website password again.');
        $('albumPass').focus();
      } else {
        status('couldn’t load the song. check your connection and try again.');
      }
    } finally {
      if (!signal.aborted) {
        play.disabled = false;
        form.querySelector('button').disabled = false;
      }
    }
  }
  function toggle() {
    if (loaded !== selected) load(selected, true);
    else if (player.paused) start();
    else player.pause();
  }
  play.onclick = toggle;
  $('prevSong').onclick = () => load(selected - 1, true);
  $('nextSong').onclick = () => load(selected + 1, true);
  songs.forEach((button,i) => { button.onclick = () => i === selected ? toggle() : load(i,true); });
  player.onplay = player.onpause = controls;
  player.onloadedmetadata = () => {
    scrub.disabled = false;
    scrub.max = player.duration;
    $('length').textContent = clock(Math.round(player.duration));
  };
  player.ontimeupdate = () => {
    scrub.value = player.currentTime;
    $('elapsed').textContent = clock(player.currentTime);
  };
  scrub.oninput = () => { player.currentTime = Number(scrub.value); };
  player.onended = () => {
    if (selected < songs.length - 1) load(selected + 1, true);
    else status('one more time? ♡');
  };
  player.onerror = () => { if (url) status('couldn’t play this track on this device.'); };
  form.onsubmit = event => {
    event.preventDefault();
    remember($('albumPass').value);
    form.reset();
    load(selected, true);
  };
  $('unwrap').onclick = () => {
    onActive(true);
    status('');
    form.hidden = !!baseKey;
    form.querySelector('button').disabled = false;
    deck.hidden = !baseKey;
    dialog.showModal();
    if (!crypto.subtle) {
      form.hidden = true;
      status('open the website over HTTPS to listen.');
    } else if (baseKey) load(0, false);
    else $('albumPass').focus();
  };
  dialog.querySelector('.album-close').onclick = () => dialog.close();
  dialog.onclose = () => {
    clearTrack();
    form.reset();
    onActive(false);
  };
  return {
    unlock: remember,
    lock() {
      baseKey = null;
      dialog.close();
    }
  };
}
