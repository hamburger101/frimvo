// The settings page: account, security and privacy. account.js loads it and hands over its helpers.
export function setUp({ $, say, run, provider, eraseGame, deviceItem, microsoftReady, SEEN, STAY, fb, auth, store }) {
  const waysOf = user => user.providerData.map(p => p.providerId);
  const day = t => t ? new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  const time = t => t ? new Date(t).toLocaleString(undefined, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : '';
  const NAMES = { 'google.com': 'google', 'microsoft.com': 'microsoft' };

  /** Prove it's you: your password, or the Google/Microsoft window. */
  async function proveIt(password) {
    const user = auth.currentUser, ways = waysOf(user);
    if (ways.includes('password')) await fb.reauthenticateWithCredential(user, fb.EmailAuthProvider.credential(user.email, password));
    else await fb.reauthenticateWithPopup(user, provider(NAMES[ways[0]] || 'google'));
  }

  // ---- forms that open under their row
  function close(id) {
    const form = $(id);
    form.hidden = true;
    form.reset();
    form.querySelectorAll('[data-show]').forEach(b => { $(b.dataset.show).type = 'password'; b.textContent = 'Show'; b.setAttribute('aria-pressed', 'false'); });
    document.querySelector(`[data-open="${id}"]`).setAttribute('aria-expanded', 'false');
  }
  document.querySelectorAll('[data-open]').forEach(b => {
    b.setAttribute('aria-expanded', 'false');
    b.addEventListener('click', () => {
      const id = b.dataset.open, open = $(id).hidden;
      say('');
      document.querySelectorAll('[data-open]').forEach(o => close(o.dataset.open));
      if (!open) return;
      $(id).hidden = false;
      b.setAttribute('aria-expanded', 'true');
      [...$(id).querySelectorAll('input')].find(i => i.offsetParent)?.focus();
    });
  });
  document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => { say(''); close(b.dataset.close); }));
  document.querySelectorAll('[data-show]').forEach(b => b.addEventListener('click', () => {
    const input = $(b.dataset.show), show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    b.textContent = show ? 'Hide' : 'Show';
    b.setAttribute('aria-pressed', String(show));
  }));

  // ---- what the page says
  function show() {
    const user = auth.currentUser;
    if (!user) return;
    const ways = waysOf(user), hasPassword = ways.includes('password');
    $('email-now').textContent = user.email || 'No email';
    $('email-state').textContent = user.emailVerified ? 'Confirmed' : 'Not confirmed yet';
    $('email-state').classList.toggle('bad', !user.emailVerified);
    $('resend').hidden = user.emailVerified || !user.email;
    $('email-change').hidden = !hasPassword;             // (without a password the email is the one Google gives)
    for (const [id, name] of Object.entries(NAMES)) {
      const linked = user.providerData.find(p => p.providerId === id);
      $(name + '-state').textContent = linked ? linked.email || 'Connected' : 'Not connected';
      $(name + '-connect').hidden = !!linked;
      $(name + '-disconnect').hidden = !linked || ways.length < 2;   // never the only way in
    }
    $('microsoft-row').hidden = !microsoftReady && !ways.includes('microsoft.com');
    $('password-state').textContent = hasPassword ? 'You can log in with your email and password.' : "You don't have one. You log in with " + (ways.includes('google.com') ? 'Google.' : 'Microsoft.');
    $('password-change').textContent = hasPassword ? 'Change' : 'Set one';
    $('password-save').textContent = hasPassword ? 'Change password' : 'Set password';
    $('old-password-row').hidden = !hasPassword;
    $('password-user').value = user.email || '';
    $('password-note').textContent = hasPassword ? 'This also logs you out of the website on every other browser. Your headset and PC stay logged in.' : 'First you log in again, to prove it\'s you.';
    $('delete-password-row').hidden = !hasPassword;
    $('last-login').textContent = time(user.metadata.lastSignInTime);
    $('made').textContent = user.metadata.creationTime ? 'Account made on ' + day(user.metadata.creationTime) : '';
    $('settings').hidden = false;
  }

  async function showDevices() {
    const found = await fb.getDocs(fb.query(fb.collection(store, 'devices'), fb.where('owner', '==', auth.currentUser.uid)));
    const list = $('devices');
    const count = () => { $('no-devices').hidden = list.children.length > 0; $('logout-devices').hidden = list.children.length < 2; };
    list.replaceChildren(...found.docs.map(d => deviceItem(d, count)));
    count();
  }

  // ---- account
  $('resend').addEventListener('click', () => run(async () => {
    await fb.sendEmailVerification(auth.currentUser);
    say('Sent. Open the link in the email, then reload this page. Check your spam folder too.', 'good');
  }));

  $('email-form').addEventListener('submit', event => {
    event.preventDefault();
    const email = $('new-email').value.trim(), password = $('email-password').value;
    if (!email || !$('new-email').checkValidity()) { say("That email address doesn't look right."); return $('new-email').focus(); }
    if (email.toLowerCase() === (auth.currentUser.email || '').toLowerCase()) { say('That is already your email.'); return $('new-email').focus(); }
    if (!password) { say('Type your password.'); return $('email-password').focus(); }
    run(async () => {
      await proveIt(password);
      await fb.verifyBeforeUpdateEmail(auth.currentUser, email);
      close('email-form');
      say(`We sent a link to ${email}. Your email changes when you open it.`, 'good');
    });
  });

  for (const [id, name] of Object.entries(NAMES)) {
    const label = name === 'google' ? 'Google' : 'Microsoft';
    $(name + '-connect').addEventListener('click', () => run(async () => {
      await fb.linkWithPopup(auth.currentUser, provider(name));
      show();
      say(`${label} is connected. You can log in with it from now on.`, 'good');
    }));
    $(name + '-disconnect').addEventListener('click', () => run(async () => {
      if (waysOf(auth.currentUser).length < 2) return;
      await fb.unlink(auth.currentUser, id);
      show();
      say(`${label} is disconnected.`, 'good');
    }));
  }

  // ---- security
  $('password-form').addEventListener('submit', event => {
    event.preventDefault();
    const user = auth.currentUser, has = waysOf(user).includes('password');
    const old = $('old-password').value, fresh = $('new-password').value;
    if (has && !old) { say('Type the password you have now.'); return $('old-password').focus(); }
    if (fresh.length < 8) { say('Use at least 8 characters for your new password.'); return $('new-password').focus(); }
    if (fresh !== $('new-password-again').value) { say("The two new passwords don't match."); return $('new-password-again').focus(); }
    if (has && fresh === old) { say('Pick a password different from the one you have now.'); return $('new-password').focus(); }
    run(async () => {
      await proveIt(old);
      if (has) await fb.updatePassword(user, fresh);
      else await fb.linkWithCredential(user, fb.EmailAuthProvider.credential(user.email, fresh));
      close('password-form');
      show();
      say(has ? 'Your password is changed.' : 'Your password is set. You can log in with your email too now.', 'good');
    });
  });

  $('logout-devices').addEventListener('click', () => run(async () => {
    const found = await fb.getDocs(fb.query(fb.collection(store, 'devices'), fb.where('owner', '==', auth.currentUser.uid)));
    const batch = fb.writeBatch(store);
    found.forEach(d => batch.delete(d.ref));
    await batch.commit();
    await showDevices();
    say('All logged out. They ask for a new code within a minute or so.', 'good');
  }));

  $('stay').checked = localStorage.getItem(STAY) !== 'no';
  $('stay').addEventListener('change', () => run(async () => {
    const stay = $('stay').checked;
    try { await fb.setPersistence(auth, stay ? fb.browserLocalPersistence : fb.browserSessionPersistence); }
    catch (error) { $('stay').checked = !stay; throw error; }
    if (stay) localStorage.removeItem(STAY); else localStorage.setItem(STAY, 'no');
    (stay ? sessionStorage : localStorage).removeItem(SEEN);
    (stay ? localStorage : sessionStorage).setItem(SEEN, '1');
    say(stay ? 'You stay logged in on this browser.' : "You're logged out here when you close the browser.", 'good');
  }));

  $('logout').addEventListener('click', () => run(async () => { await fb.signOut(auth); location.replace('login.html'); }));

  // ---- privacy
  $('download-data').addEventListener('click', () => run(async () => {
    const user = auth.currentUser;
    const save = await fb.getDoc(fb.doc(store, 'saves', user.uid));
    const devices = await fb.getDocs(fb.query(fb.collection(store, 'devices'), fb.where('owner', '==', user.uid)));
    let game = null;
    if (save.exists()) {
      const { data, ...rest } = save.data();
      game = { ...rest, progress: data };
      try { game.progress = JSON.parse(data); } catch { /* as it's saved, then */ }
    }
    const plain = (key, value) => value && typeof value.toDate === 'function' ? value.toDate().toISOString() : value;
    const all = {
      made: new Date(),
      account: { id: user.uid, email: user.email, emailConfirmed: user.emailVerified, name: user.displayName, logsInWith: user.providerData.map(p => ({ way: p.providerId, email: p.email })),
        created: user.metadata.creationTime, lastLogin: user.metadata.lastSignInTime },
      game,
      devices: devices.docs.map(d => ({ id: d.id, ...d.data() })),
    };
    // (dates from the database turn into text before JSON gets to them)
    const tidy = v => Array.isArray(v) ? v.map(tidy) : v && typeof v === 'object' && !(v instanceof Date) ? (typeof v.toDate === 'function' ? plain('', v) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, tidy(x)]))) : v;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([JSON.stringify(tidy(all), null, 2)], { type: 'application/json' }));
    link.download = 'frimvo-my-data.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    say('Downloaded as frimvo-my-data.json.', 'good');
  }));

  $('delete-form').addEventListener('submit', event => {
    event.preventDefault();
    const user = auth.currentUser;
    if (waysOf(user).includes('password') && !$('delete-password').value) { say('Type your password.'); return $('delete-password').focus(); }
    run(async () => {
      await proveIt($('delete-password').value);
      await eraseGame(user);
      await fb.deleteUser(user);
      localStorage.removeItem(SEEN);
      sessionStorage.removeItem(SEEN);
      location.replace('index.html');
    });
  });

  return () => {
    show();
    showDevices().catch(error => { console.error(error.code || error); $('devices-failed').hidden = false; });
    if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
  };
}
