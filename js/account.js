// Logging in, signing up, the account page (settings.js has the settings page), and logging a headset or PC in with the code the game shows.
import { firebaseConfig, accountsReady, microsoftReady } from './firebase-config.js';

const $ = id => document.getElementById(id);
const page = document.body.dataset.page;          // login, signup, account, settings or link
const SEEN = 'frimvo-signed-in';                  // so the home page can say "Account" without loading Firebase
const STAY = 'frimvo-stay';                       // 'no': logged out when the browser closes (settings, security)

let fb = null, auth = null, store = null;
const CODE = 'frimvo-code';                       // a code waiting while you log in here first
let pendingLink = null;                           // a Google/Microsoft login waiting to be joined to an older account
let busy = false;
let showSettings = null;                          // fills in the settings page (settings.js)

const MESSAGES = {
  'auth/invalid-email': "That email address doesn't look right.",
  'auth/missing-password': 'Type your password.',
  'auth/invalid-credential': 'Wrong email or password.',
  'auth/wrong-password': 'Wrong email or password.',
  'auth/user-not-found': 'Wrong email or password.',
  'auth/user-disabled': 'This account has been turned off.',
  'auth/email-already-in-use': 'There is already an account with this email. Log in instead.',
  'auth/weak-password': 'Pick a stronger password.',
  'auth/password-does-not-meet-requirements': 'Pick a stronger password.',
  'auth/too-many-requests': 'Too many tries. Wait a few minutes and try again.',
  'auth/network-request-failed': "Can't reach the login service. Check your internet and try again.",
  'auth/popup-blocked': 'Your browser blocked the login window. Allow pop-ups for this site and try again.',
  'auth/operation-not-allowed': "This way of logging in isn't turned on yet.",
  'auth/unauthorized-domain': "This website isn't allowed to log people in yet.",
  'auth/requires-recent-login': 'Log out and log in again first, then try again.',
  'auth/credential-already-in-use': 'That login already belongs to another FRIMVO account.',
  'auth/provider-already-linked': "That's connected already.",
  'auth/user-mismatch': 'That is a different account. Pick the one you use for FRIMVO.',
  'auth/user-token-expired': 'You were logged out. Log in again.',
  'permission-denied': "That code didn't work. Check the game for the newest one and try again.",
  'unavailable': "Can't reach FRIMVO's servers. Check your internet and try again.",
  'resource-exhausted': "FRIMVO's servers are full right now. Try again later.",
};
const QUIET = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled'];

function say(text, kind = 'bad') {
  const box = $('message');
  box.textContent = text;
  box.className = 'message ' + kind;
  box.hidden = !text;
}

function explain(error) {
  if (QUIET.includes(error.code)) return say('');
  console.error(error.code || error);
  say(MESSAGES[error.code] || 'Something went wrong. Try again in a moment.');
}

/** Runs one action at a time, with the buttons off while it's going. */
async function run(action) {
  if (busy || !auth) return;
  busy = true;
  document.body.classList.add('busy');
  const buttons = [...document.querySelectorAll('main button')].filter(b => !b.disabled);
  buttons.forEach(b => { b.disabled = true; });
  say('');
  try { await action(); } catch (error) { explain(error); } finally {
    busy = false;
    document.body.classList.remove('busy');
    buttons.forEach(b => { b.disabled = false; });
  }
}

function provider(name) {
  const p = name === 'google' ? new fb.GoogleAuthProvider() : new fb.OAuthProvider('microsoft.com');
  p.setCustomParameters({ prompt: 'select_account' });
  return p;
}

// after logging in: back to the headset's code if that's why you came, or your account
const toAccount = () => location.replace(sessionStorage.getItem(CODE) !== null ? 'link.html' : 'account.html');

async function continueWith(name) {
  try {
    await fb.signInWithPopup(auth, provider(name));
  } catch (error) {
    if (error.code !== 'auth/account-exists-with-different-credential') throw error;
    // the same email already has an account made another way: log in that way once and the two are joined
    pendingLink = (name === 'google' ? fb.GoogleAuthProvider : fb.OAuthProvider).credentialFromError(error);
    say(`You already have an account with this email. Log in the way you did before, and ${name === 'google' ? 'Google' : 'Microsoft'} will be added to it.`);
    return;
  }
  await joinPending();
  toAccount();
}

async function joinPending() {
  if (!pendingLink || !auth.currentUser) return;
  const credential = pendingLink;
  pendingLink = null;
  try { await fb.linkWithCredential(auth.currentUser, credential); } catch (error) { console.error(error.code || error); }
}

// ---------------------------------------------------------------- the pages

function setUpForms() {
  document.querySelector('[data-provider=microsoft]').hidden = !microsoftReady;
  for (const b of document.querySelectorAll('[data-provider]')) b.addEventListener('click', () => run(() => continueWith(b.dataset.provider)));
  for (const b of document.querySelectorAll('[data-show]')) b.addEventListener('click', () => {
    const input = $(b.dataset.show), show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    b.textContent = show ? 'Hide' : 'Show';
    b.setAttribute('aria-pressed', String(show));
  });

  $('form').addEventListener('submit', event => {
    event.preventDefault();
    const email = $('email').value.trim(), password = $('password').value;
    if (!email) { say('Type your email.'); return $('email').focus(); }
    if (!$('email').checkValidity()) { say(MESSAGES['auth/invalid-email']); return $('email').focus(); }
    if (!password) { say('Type your password.'); return $('password').focus(); }
    if (page === 'signup') {
      if (password.length < 8) { say('Use at least 8 characters for your password.'); return $('password').focus(); }
      if (password !== $('again').value) { say("The two passwords don't match."); return $('again').focus(); }
    }
    run(async () => {
      if (page === 'signup') {
        const { user } = await fb.createUserWithEmailAndPassword(auth, email, password);
        try { await fb.sendEmailVerification(user); } catch (error) { console.error(error.code || error); }
      } else {
        await fb.signInWithEmailAndPassword(auth, email, password);
        await joinPending();
      }
      toAccount();
    });
  });

  if ($('forgot')) $('forgot').addEventListener('click', () => {
    const email = $('email').value.trim();
    if (!email || !$('email').checkValidity()) { say('Type your email above first, then press "Forgot password?" again.'); return $('email').focus(); }
    run(async () => {
      try { await fb.sendPasswordResetEmail(auth, email); } catch (error) { if (error.code !== 'auth/user-not-found') throw error; }
      say('If that email has an account, a link to set a new password is on its way. Check your spam folder too.', 'good');
    });
  });
}

const WAYS = { password: 'Email and password', 'google.com': 'Google', 'microsoft.com': 'Microsoft' };

function showAccount(user) {
  const ways = user.providerData.map(p => p.providerId);
  $('who').textContent = user.displayName || user.email || 'Your account';
  $('who-email').textContent = user.displayName && user.email ? user.email : '';
  $('ways').textContent = ways.map(w => WAYS[w] || w).join(', ');
  $('verify').hidden = user.emailVerified || !ways.includes('password');
  $('account').hidden = false;
}

const KINDS = { QUEST: 'Quest headset', PC: 'PC' };

/** One logged in headset or PC, with its Log out button. */
function deviceItem(d, changed) {
  const li = document.createElement('li'), what = document.createElement('span'), out = document.createElement('button');
  const day = d.data().at?.toDate().toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  what.textContent = `${KINDS[d.data().kind] || 'Device'}${day ? ', since ' + day : ''}`;
  out.type = 'button'; out.className = 'text-button'; out.textContent = 'Log out';
  out.setAttribute('aria-label', `Log out ${what.textContent}`);
  out.addEventListener('click', () => run(async () => {
    await fb.deleteDoc(d.ref);
    li.remove();
    changed();
    say('Logged out. That device will ask for a new code within a minute or so.', 'good');
  }));
  li.append(what, out);
  return li;
}

/** Your player name and coins, and the headsets and PCs logged in to this account. */
async function showGame(user) {
  const devices = await fb.getDocs(fb.query(fb.collection(store, 'devices'), fb.where('owner', '==', user.uid)));
  const save = await fb.getDoc(fb.doc(store, 'saves', user.uid));
  let game = {};
  try { if (save.exists()) game = JSON.parse(save.data().data); } catch (error) { console.error(error); }
  $('player').textContent = game['frimvo.name'] || 'Not played yet';
  $('coins').textContent = game['frimvo.coins'] ?? '-';
  const list = $('devices');
  list.replaceChildren(...devices.docs.map(d => deviceItem(d, () => { $('no-devices').hidden = list.children.length > 0; })));
  $('no-devices').hidden = devices.size > 0;
  $('game').hidden = false;
}

/** Erases the progress, the player ID and the device logins of an account, all or nothing. */
async function eraseGame(user) {
  const devices = await fb.getDocs(fb.query(fb.collection(store, 'devices'), fb.where('owner', '==', user.uid)));
  const save = await fb.getDoc(fb.doc(store, 'saves', user.uid));
  const batch = fb.writeBatch(store);
  devices.forEach(d => batch.delete(d.ref));
  if (save.exists()) {
    batch.delete(fb.doc(store, 'playerIds', save.data().playerId));
    batch.delete(save.ref);
  }
  await batch.commit();
}

// ---------------------------------------------------------------- the code from the game

let withGoogle = false;                           // opened by the game's CONTINUE WITH GOOGLE button (link.html#CODE-google)

const cleanCode = text => text.toUpperCase().replace(/[^A-Z0-9]/g, '');

function setUpLink() {
  const [given, way] = location.hash.slice(1).split('-');
  const typed = cleanCode(given).slice(0, 6) || sessionStorage.getItem(CODE) || '';
  withGoogle = way === 'google' && typed.length === 6;
  $('code').value = typed;
  history.replaceState(null, '', location.pathname);
  $('code').addEventListener('input', () => { $('code').value = cleanCode($('code').value).slice(0, 6); });
  $('switch-account').addEventListener('click', () => run(async () => {
    sessionStorage.setItem(CODE, $('code').value);
    await fb.signOut(auth);
    location.replace('login.html');
  }));
  $('link-form').addEventListener('submit', event => {
    event.preventDefault();
    const code = cleanCode($('code').value);
    if (code.length !== 6) { say('Type the 6 letters and numbers shown in the game.'); return $('code').focus(); }
    run(() => linkGame(code));
  });
  if (withGoogle) {
    $('google-code').textContent = `${typed.slice(0, 3)} ${typed.slice(3)}`;
    $('google').hidden = false;
    $('google-go').addEventListener('click', () => run(async () => {
      sessionStorage.setItem(CODE, typed);        // if Google can't finish it here, the login page brings you back
      if (await googleHere()) await linkGame(typed);
    }));
    $('google-other').addEventListener('click', () => {
      if (busy) return;
      withGoogle = false;
      $('google').hidden = true;
      if (auth && auth.currentUser) showLink(auth.currentUser);
      else { sessionStorage.setItem(CODE, typed); location.replace('login.html'); }
    });
  }
}

/** Google's own window. False: this email already has an account made another way, so log in that way first. */
async function googleHere() {
  try { await fb.signInWithPopup(auth, provider('google')); return true; } catch (error) {
    if (error.code !== 'auth/account-exists-with-different-credential') throw error;
    say('You already have an account with this email. Press "Log in another way" and log in the way you did before.');
    return false;
  }
}

/** Ties the headset or PC showing this code to the account that's logged in here. */
async function linkGame(code) {
  const link = await fb.getDoc(fb.doc(store, 'links', code));
  if (!link.exists()) return say(MESSAGES['permission-denied']);
  const { device, kind } = link.data();
  await fb.setDoc(fb.doc(store, 'devices', device), { owner: auth.currentUser.uid, code, kind, at: fb.serverTimestamp() });
  sessionStorage.removeItem(CODE);
  $('link').hidden = $('google').hidden = true;
  $('done-kind').textContent = KINDS[kind] || 'device';
  $('done').hidden = false;
}

function showLink(user) {
  $('link-who').textContent = user.email || user.displayName || 'your account';
  $('link').hidden = false;
  if (!$('code').value) $('code').focus();
}

function setUpAccount() {
  sessionStorage.removeItem(CODE);
  $('logout').addEventListener('click', () => run(async () => { await fb.signOut(auth); location.replace('login.html'); }));
  $('resend').addEventListener('click', () => run(async () => {
    await fb.sendEmailVerification(auth.currentUser);
    say('Sent. Open the link in the email, then reload this page.', 'good');
  }));
}

async function start() {
  if (page === 'account') setUpAccount(); else if (page === 'link') setUpLink(); else if (page !== 'settings') setUpForms();
  if (!accountsReady) {
    say("Accounts aren't open yet.", 'note');
    document.querySelectorAll('main input, main button').forEach(e => { e.disabled = true; });
    return;
  }
  try {
    fb = await import('./firebase.js');
    const app = fb.initializeApp(firebaseConfig);
    auth = fb.getAuth(app);
    store = fb.getFirestore(app);
    // on a shared computer: this tab only, for logins made from here on
    if (localStorage.getItem(STAY) === 'no') await fb.setPersistence(auth, fb.browserSessionPersistence);
    if (page === 'settings') {
      const { setUp } = await import('./settings.js');
      showSettings = setUp({ $, say, run, provider, eraseGame, deviceItem, microsoftReady, SEEN, STAY, fb, auth, store });
    }
  } catch (error) {
    console.error(error);
    say("Can't reach the login service. Check your internet and reload the page.");
    return;
  }
  fb.onAuthStateChanged(auth, user => {
    const keep = localStorage.getItem(STAY) === 'no' ? sessionStorage : localStorage;
    if (user) keep.setItem(SEEN, '1'); else { localStorage.removeItem(SEEN); sessionStorage.removeItem(SEEN); }
    if (page === 'account') {
      if (user) { showAccount(user); showGame(user).catch(error => { console.error(error.code || error); $('game-failed').hidden = false; }); }
      else if (!busy) location.replace('login.html');
    } else if (page === 'settings') {
      if (user) showSettings(); else if (!busy) location.replace('login.html');
    } else if (page === 'link') {
      if (withGoogle) return;                    // its own button carries on
      if (user) showLink(user);
      else if (!busy) { sessionStorage.setItem(CODE, $('code').value); location.replace('login.html'); }
    }
    else if (user && !busy) toAccount();          // already logged in
  });
}

start();
