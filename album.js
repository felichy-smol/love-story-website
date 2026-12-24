function initAlbum(onActive) {
  const $ = id => document.getElementById(id);
  const dialog = $('albumDialog');
  const player = $('albumAudio'), scrub = $('songSeek'), play = $('playSong');
  const songs = Array.from($('songs').children);
  const status = text => { $('albumStatus').textContent = text; };
  const clock = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2,'0')}`;
  let albumKey, selected = 0, loaded = -1, url, request;
  // Public salt from the header of this album's three encrypted files.
  const salt = 'sBPWyKpe58UtjgTdnNkQvw==';
  async function derive(password) {
    const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password),
      'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({
      name:'PBKDF2', hash:'SHA-256', iterations:600000,
      salt:Uint8Array.from(atob(salt), ch => ch.charCodeAt(0))
    }, material, {name:'AES-GCM', length:256}, false, ['decrypt']);
  }
  // Store only the non-exportable album key, never the website password.
  // If storage is unavailable, the in-memory key still works until reload.
  function keyStore(action, key) {
    return new Promise((resolve,reject) => {
      const db = indexedDB.open('love-story-album',1);
      db.onupgradeneeded = () => db.result.createObjectStore('keys');
      db.onerror = db.onblocked = () => reject(db.error);
      db.onsuccess = () => {
        const tx = db.result.transaction('keys', action === 'read' ? 'readonly' : 'readwrite');
        const keys = tx.objectStore('keys');
        const operation = action === 'read' ? keys.get(salt) :
          action === 'save' ? keys.put(key,salt) : keys.clear();
        tx.oncomplete = () => resolve(operation.result);
        tx.onabort = () => reject(tx.error);
        db.result.close();
      };
    }).catch(() => null);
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
    status('unwrapping…');
    try {
      const response = await fetch(`album/${track}.bin`, {signal});
      if (!response.ok) throw new Error('Download failed');
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (signal.aborted) return;
      // File layout: 16-byte salt, 12-byte IV, ciphertext with GCM tag.
      const key = await albumKey;
      if (!key || signal.aborted) return;
      const mp3 = await crypto.subtle.decrypt({
        name:'AES-GCM', iv:bytes.subarray(16,28), additionalData:Uint8Array.of(track)
      }, key, bytes.subarray(28));
      if (signal.aborted) return;
      url = URL.createObjectURL(new Blob([mp3], {type:'audio/mpeg'}));
      loaded = selected;
      player.src = url;
      status('');
      if (autoplay) await start();
    } catch (error) {
      if (signal.aborted) return;
      if (error.name === 'OperationError') {
        status('couldn’t open this track. lock the site and sign back in.');
      } else {
        status('couldn’t load the song. check your connection and try again.');
      }
    } finally {
      if (!signal.aborted) {
        play.disabled = false;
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
  $('unwrap').onclick = () => {
    onActive(true);
    status('');
    dialog.showModal();
    if (!crypto.subtle) {
      status('open the website over HTTPS to listen.');
    } else load(0, false);
  };
  dialog.querySelector('.album-close').onclick = () => dialog.close();
  dialog.onclose = () => {
    clearTrack();
    onActive(false);
  };
  return {
    async restore() {
      const saved = await keyStore('read');
      if (albumKey || !saved || saved.extractable || saved.algorithm?.name !== 'AES-GCM') return false;
      albumKey = Promise.resolve(saved);
      return true;
    },
    unlock(password) {
      const pending = derive(password).catch(() => null);
      albumKey = pending;
      pending.then(key => {
        if (key && albumKey === pending) keyStore('save',key);
      });
    },
    lock() {
      albumKey = null;
      keyStore('clear');
      clearTrack();
      dialog.close();
    }
  };
}
