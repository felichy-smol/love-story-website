function initWinter(kisses, names) {
  const $ = id => document.getElementById(id);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const dialog = $('winterDialog'), body = $('winterBody');
  const mascots = document.querySelector('.mascots');
  let open = false, toastTimer, letterTimer, cuddleTimer, starTimer, steamTimer;
  function preference(key, value) {
    try {
      if (value !== undefined) localStorage.setItem('winter-' + key, value);
      return localStorage.getItem('winter-' + key);
    } catch { return null; }
  }
  const audio = winterAudio($('music'), preference);
  const album = initAlbum(active => audio.setOpen(open && !active));
  function toast(message) {
    clearTimeout(toastTimer);
    $('winterToast').textContent = message;
    toastTimer = setTimeout(() => { $('winterToast').textContent = ''; }, 3500);
  }
  function show(title, text, note = false) {
    $('winterTitle').textContent = title;
    body.textContent = text;
    dialog.classList.toggle('note', note);
    dialog.showModal();
  }
  function button(parent, text, click) {
    const b = document.createElement('button');
    b.textContent = text;
    b.onclick = click;
    parent.append(b);
    return b;
  }
  $('closeWinter').onclick = () => dialog.close();
  dialog.addEventListener('close', () => {
    $('letter').classList.remove('open');
    cancelHold();
    body.replaceChildren();
  });
  const letter = "one day i'll be there to make you coffee in the morning.\n" +
    "and probably reheat it for you three times too.\n" +
    "merry christmas, my love ♡";
  $('letter').onclick = () => {
    if ($('letter').classList.contains('open')) return;
    audio.chime();
    $('letter').classList.add('open');
    letterTimer = setTimeout(() => {
      if (open && !dialog.open) show('☕', letter, true);
      else $('letter').classList.remove('open');
    }, reduced.matches ? 0 : 320);
  };
  const lines = ['already???', "baby it's been 2 minutes", 'at this point just marry the microwave', "okay fine, i'll heat it up for you ♡"];
  let cups = 0;
  function hotCoffee() {
    clearTimeout(steamTimer);
    $('coffee').classList.remove('cold');
    steamTimer = setTimeout(() => $('coffee').classList.add('cold'), 30000);
  }
  $('coffee').onclick = () => {
    hotCoffee();
    $('coffeeLine').textContent = lines[cups++ % lines.length];
    audio.chime(true);
  };

  function particle(parent, text, x, y, frames, duration) {
    const p = document.createElement('span');
    p.className = 'particle-winter';
    p.setAttribute('aria-hidden', 'true');
    p.textContent = text;
    p.style.left = x + 'px';
    p.style.top = y + 'px';
    parent.append(p);
    const animation = p.animate(frames, {duration, easing:'ease-out'});
    animation.onfinish = () => p.remove();
  }
  function hearts(el, count = 12) {
    if (reduced.matches) return;
    const {left, top, width} = el.getBoundingClientRect();
    for (let i = 0; i < count; i++) {
      const dx = (Math.random() - .5) * 230;
      particle(dialog.open ? dialog : document.body, '♥', left + width/2 - 12, top,
        [{transform:'scale(.4)'}, {transform:`translate(${dx}px,-${80+Math.random()*180}px)`,opacity:0}],
        750 + Math.random() * 750);
    }
  }
  function snowball(from, to) {
    if (reduced.matches) return toast('snowball fight! ❄');
    const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
    const dx = b.left + b.width/2 - a.left - a.width/2;
    particle(document.body, '⚪', a.left+a.width/2-12, a.top+a.height*.55, [
      {transform:'scale(.65)'}, {transform:`translate(${dx/2}px,-76px) scale(.8)`},
      {transform:`translate(${dx}px,-12px) scale(.7)`},
      {transform:`translate(${dx}px,-12px) scale(2)`, opacity:0}
    ], 760);
  }
  $('gengar').onclick = () => snowball($('gengar'), $('clefairy'));
  $('clefairy').onclick = () => snowball($('clefairy'), $('gengar'));
  $('together').onclick = () => {
    clearTimeout(cuddleTimer);
    mascots.classList.add('close-up');
    hearts($('together'));
    cuddleTimer = setTimeout(() => mascots.classList.remove('close-up'), 2600);
  };
  const wishes = [
    'i wish i could steal a sip of your coffee right now.',
    'i still smile at my phone when i see your name.',
    'if you were here i’d be warming my hands in your hoodie.',
    'you caught a star! that’s worth at least three kisses ♡'
  ];
  let wish = Math.floor(Math.random() * wishes.length);
  function shoot() {
    if (!open || document.hidden || dialog.open || $('albumDialog').open || document.body.classList.contains('playing-chess') || document.querySelector('.modal-overlay.active')) return;
    const star = $('shootingStar');
    star.hidden = false;
    starTimer = setTimeout(() => { star.hidden = true; }, 6000);
  }
  $('shootingStar').onclick = () => {
    $('shootingStar').hidden = true;
    toast(wishes[wish++ % wishes.length]);
  };
  setInterval(shoot, 42000);

  let holdFrame, holdStart;
  function cancelHold() {
    cancelAnimationFrame(holdFrame);
    holdStart = null;
    $('hold')?.style.removeProperty('--progress');
  }
  $('miss').onclick = () => {
    show('come here ♡', '');
    const hold = button(body, 'hold for a hug', null);
    hold.id = 'hold';
    function tick(now) {
      const ratio = Math.min(1, (now - holdStart) / 1600);
      hold.style.setProperty('--progress', `${100*ratio}%`);
      if (ratio < 1) {
        holdFrame = requestAnimationFrame(tick);
      } else {
        hearts(hold, 28);
        holdStart = null;
        $('winterTitle').textContent = 'got you ♡';
        body.textContent = "i miss you too. and when i finally get to hug you, you’re gonna have to pry me off.";
      }
    }
    function start() {
      if (holdStart != null) return;
      holdStart = performance.now();
      holdFrame = requestAnimationFrame(tick);
    }
    hold.onpointerdown = e => {
      if (e.button !== 0) return;
      hold.setPointerCapture(e.pointerId);
      start();
    };
    hold.onpointerup = hold.onpointercancel = hold.onlostpointercapture = hold.onblur = cancelHold;
    hold.oncontextmenu = e => e.preventDefault();
    hold.onkeydown = e => {
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); start(); }
    };
    hold.onkeyup = e => { if (e.key === ' ' || e.key === 'Enter') cancelHold(); };
  };
  window.addEventListener('blur', cancelHold);
  function calendar() {
    const now = new Date(), hour = now.getHours();
    const christmas = now.getMonth() === 11 && now.getDate() === 25;
    $('greeting').textContent = christmas ? 'merry christmas, my love ♡' :
      hour < 5 || hour >= 22 ? "why are you still awake, miss ma’am?" :
      hour < 12 ? 'good morning sleepyhead, go make your coffee.' :
      hour < 18 ? 'have you eaten yet???' : 'come get cozy with me ♡';
    $('christmasGift').hidden = !christmas;
    document.body.classList.toggle('christmas-day', open && christmas);
  }
  $('christmasGift').onclick = () => {
    audio.chime();
    show('merry christmas, baby ♡', "i wish i could be there in my pajamas, stealing half your blanket and asking for five more minutes.\n\nsave me a spot next to you next Christmas?", true);
  };
  setInterval(calendar, 30000);
  document.addEventListener('visibilitychange', calendar);

  // Two shared inboxes. Acknowledging a batch never clears newer kisses.
  let role = preference('person');
  if (!['0','1'].includes(role)) role = null;
  let inboxRef, listener, latest = null;
  function renderInbox() {
    const inbox = $('inbox');
    inbox.replaceChildren();
    $('identity').textContent = role === null ? 'pick your name to check for kisses' : `here as ${names()[role]} · switch`;
    if (!latest || role === null) return;
    const total = latest.total || 0;
    const count = total - (latest.seen || 0);
    if (count > 0) {
      inbox.textContent = `${names()[1-role]} sent you ${count} ${count === 1 ? 'kiss' : 'kisses'} ♡`;
      const seenRef = inboxRef.child('seen');
      button(inbox, 'got them!', () => {
        seenRef.transaction(old => Math.max(old || 0, total)).catch(() => toast('couldn’t mark those as read'));
      });
    }
  }
  function disconnect() {
    if (inboxRef) inboxRef.off('value', listener);
    inboxRef = latest = null;
    renderInbox();
  }
  function connect() {
    disconnect();
    if (role === null) return;
    inboxRef = kisses.child('person' + role);
    listener = snapshot => {
      latest = snapshot.val();
      renderInbox();
    };
    inboxRef.on('value', listener, () => toast('couldn’t open the kiss inbox'));
  }
  function send() {
    const receiver = 1-role;
    const name = names()[receiver];
    $('kiss').disabled = true;
    $('kiss').textContent = 'sending…';
    kisses.child('person' + receiver + '/total').transaction(n => (n || 0) + 1)
      .then(() => {
        if (!open) return;
        hearts($('kiss'));
        toast(`kiss sent to ${name} ♡`);
      })
      .catch(() => toast('couldn’t send that kiss. try again?'))
      .finally(() => {
        $('kiss').disabled = false;
        $('kiss').textContent = '♥ send a kiss';
      });
  }
  function choose(sendAfter) {
    show('who’s here?', 'pick your name on this browser for chess and kisses.\n');
    names().forEach((name, i) => button(body, name, () => {
      role = String(i);
      preference('person', role);
      document.dispatchEvent(new Event('personchanged'));
      dialog.close();
      connect();
      if (sendAfter) send();
    }));
  }
  $('identity').onclick = () => choose(false);
  $('kiss').onclick = () => role === null ? choose(true) : send();
  document.addEventListener('namesupdated', renderInbox);
  let firstStar;
  return {
    person: () => role,
    pickPerson: () => choose(false),
    restore: album.restore,
    open(password) {
      open = true;
      if (password) album.unlock(password);
      calendar();
      hotCoffee();
      audio.setOpen(true);
      connect();
      firstStar = setTimeout(shoot, 8500);
    },
    close() {
      open = false;
      album.lock();
      dialog.close();
      clearTimeout(letterTimer);
      clearTimeout(firstStar);
      clearTimeout(starTimer);
      $('shootingStar').hidden = true;
      $('letter').classList.remove('open');
      audio.setOpen(false);
      disconnect();
      calendar();
    }
  };
}
