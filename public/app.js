import { initializeApp } from '/vendor/firebase-app.js';
import {
  GoogleAuthProvider, connectAuthEmulator, createUserWithEmailAndPassword, getAuth,
  onAuthStateChanged, sendEmailVerification, sendPasswordResetEmail,
  signInWithEmailAndPassword, signInWithPopup, signOut,
} from '/vendor/firebase-auth.js';
import { shrinkImage } from './images.js';
import { setupContacts } from './contacts.js';
import { setupProperties } from './properties.js';
import { setupShare } from './share.js';
import { $ } from './ui.js';
import { setupZones } from './zones.js';

// Pantallas con sesión y la sección del menú que marcan.
const SECTIONS = {
  list: 'nav-list', property: 'nav-list', share: 'nav-list',
  contacts: 'nav-contacts', contact: 'nav-contacts', search: 'nav-contacts',
  zones: 'nav-zones', zone: 'nav-zones', profile: 'nav-profile',
};
const VIEWS = ['login', 'verify', 'blocked', ...Object.keys(SECTIONS)];
const FIELDS = ['nombre', 'whatsapp', 'logo', 'colores', 'zonas'];
const DEFAULT_COLORS = { principal: '#1f4e5f', secundario: '#d98e32' };
const MAX_LOGO_CHARS = 300_000;

let auth;
let creating = false;
let logo = '';
let savedProfile = null;
// Adentro = con sesión y perfil leído. Recién ahí valen las direcciones con #.
let inside = false;
let routeCount = 0;

const AUTH_ERRORS = {
  'auth/email-already-in-use': 'Ese mail ya tiene cuenta. Tocá "Ya tengo cuenta" o entrá con Google.',
  'auth/invalid-credential': 'El mail o la contraseña no coinciden.',
  'auth/wrong-password': 'El mail o la contraseña no coinciden.',
  'auth/user-not-found': 'El mail o la contraseña no coinciden.',
  'auth/invalid-email': 'Revisá el mail.',
  'auth/weak-password': 'Usá una contraseña de 6 caracteres o más.',
  'auth/too-many-requests': 'Hubo muchos intentos. Esperá unos minutos.',
  'auth/network-request-failed': 'No hay conexión. Probá de nuevo.',
  'auth/popup-blocked': 'El navegador bloqueó la ventana de Google. Permitila y probá de nuevo.',
  'auth/popup-closed-by-user': 'Cerraste la ventana de Google antes de terminar.',
};

function notify(message = '', bad = false) {
  // Vibración cortita al confirmar algo. En iPhone no existe y no pasa nada.
  if (message && !bad) navigator.vibrate?.(30);
  $('notice').textContent = message;
  $('notice').classList.toggle('bad', bad);
}

function show(view) {
  $('status').hidden = true;
  for (const name of VIEWS) $(`view-${name}`).hidden = name !== view;
  $('nav').hidden = !SECTIONS[view];
  for (const id of new Set(Object.values(SECTIONS))) $(id).ariaCurrent = SECTIONS[view] === id ? 'page' : null;
}

// Evita toques dobles y muestra cualquier error en pantalla.
async function run(button, action) {
  button.disabled = true;
  notify();
  try {
    await action();
  } catch (error) {
    if (!error.code?.startsWith('auth/') && !error.friendly) console.error(error);
    notify(error.friendly ?? AUTH_ERRORS[error.code] ?? 'Algo falló. Probá de nuevo.', true);
  } finally {
    button.disabled = false;
  }
}

async function api(method, path, body) {
  const token = await auth.currentUser.getIdToken();
  let response;
  try {
    const isFile = body instanceof Blob;
    response = await fetch(path, {
      method,
      headers: { Authorization: `Bearer ${token}`, ...(body && { 'Content-Type': isFile ? body.type : 'application/json' }) },
      body: body && !isFile ? JSON.stringify(body) : body,
    });
  } catch {
    throw Object.assign(new Error('sin conexión'), { friendly: 'No hay conexión. Probá de nuevo.' });
  }
  if (response.ok && ['application/pdf', 'image/jpeg'].includes(response.headers.get('content-type'))) return response.blob();
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw Object.assign(new Error(data.code), {
      apiCode: data.code, fields: data.errors, friendly: data.message ?? 'Algo falló. Probá de nuevo.',
    });
  }
  return data;
}

function showErrors(errors = {}) {
  for (const field of FIELDS) {
    $(`error-${field}`).textContent = errors[field] ?? '';
    $(field)?.setAttribute('aria-invalid', String(Boolean(errors[field])));
  }
  const first = FIELDS.find((field) => errors[field]);
  if (first) ($(first) ?? $('color-principal')).focus();
}

function setLogo(value) {
  logo = value;
  $('logo-preview').hidden = !value;
  if (value) $('logo-preview').src = value;
  else $('logo-preview').removeAttribute('src');
  $('logo-remove').hidden = !value;
}

function fillProfile(profile) {
  savedProfile = profile;
  $('nombre').value = profile?.nombre ?? '';
  $('whatsapp').value = profile?.whatsapp ? `+${profile.whatsapp}` : '';
  $('color-principal').value = profile?.colores?.principal ?? DEFAULT_COLORS.principal;
  $('color-secundario').value = profile?.colores?.secundario ?? DEFAULT_COLORS.secundario;
  $('zonas').value = (profile?.zonas ?? []).join('\n');
  $('logo').value = '';
  setLogo(profile?.logo ?? '');
  showErrors();
}

// Va a otra pantalla y espera a que abra: hasta entonces el botón que la pidió
// sigue desactivado y un segundo toque no guarda dos veces.
async function go(hash, notice) {
  history.pushState(null, '', `#${hash}`);
  await route(notice);
}

async function route(notice = '') {
  if (!inside) return;
  routeCount += 1;
  const current = routeCount;
  const isCurrent = () => inside && current === routeCount;
  notify();
  const hash = location.hash.slice(1);
  const section = sections.find(({ pattern }) => pattern.test(hash)) ?? properties;
  try {
    if (hash === 'perfil') show('profile');
    else await section.open(hash, isCurrent);
    if (!isCurrent()) return;
    window.scrollTo(0, 0);
    notify(notice);
  } catch (error) {
    if (!isCurrent()) return;
    show(section.home);
    const problem = error.friendly ?? AUTH_ERRORS[error.code] ?? 'Algo falló. Probá de nuevo.';
    notify(`${notice} ${problem}`.trim(), true);
  }
}

async function enter() {
  const { currentUser } = auth;
  try {
    const { profile } = await api('GET', '/api/profile');
    if (auth.currentUser !== currentUser) return;
    fillProfile(profile);
    inside = true;
    if (!profile) history.replaceState(null, '', '#perfil');
    await route();
  } catch (error) {
    if (auth.currentUser !== currentUser) return;
    if (error.apiCode === 'mail-sin-confirmar') {
      $('verify-email').textContent = currentUser.email;
      show('verify');
      return;
    }
    $('blocked-message').textContent = error.friendly ?? AUTH_ERRORS[error.code] ?? 'Algo falló. Probá de nuevo.';
    show('blocked');
  }
}

// PNG conserva el fondo transparente.
const shrinkLogo = (file) => shrinkImage(file, [[512], [384], [256]], (canvas) => {
  const data = canvas.toDataURL('image/png');
  return data.length <= MAX_LOGO_CHARS ? data : null;
});

function setMode(isCreating) {
  creating = isCreating;
  $('login-submit').textContent = creating ? 'Crear cuenta' : 'Entrar';
  $('toggle-mode').textContent = creating ? 'Ya tengo cuenta' : 'Crear cuenta';
  $('password').autocomplete = creating ? 'new-password' : 'current-password';
  $('forgot').hidden = creating;
}

$('toggle-mode').addEventListener('click', () => { notify(); setMode(!creating); });

$('google').addEventListener('click', (event) => run(event.currentTarget, () => (
  signInWithPopup(auth, new GoogleAuthProvider())
)));

$('login-form').addEventListener('submit', (event) => {
  event.preventDefault();
  run($('login-submit'), async () => {
    const email = $('email').value.trim();
    const password = $('password').value;
    if (creating) {
      const { user } = await createUserWithEmailAndPassword(auth, email, password);
      await sendEmailVerification(user);
    } else {
      await signInWithEmailAndPassword(auth, email, password);
    }
  });
});

$('forgot').addEventListener('click', (event) => run(event.currentTarget, async () => {
  const email = $('email').value.trim();
  if (!email || !$('email').checkValidity()) {
    $('email').focus();
    throw Object.assign(new Error('falta mail'), { friendly: 'Escribí tu mail arriba y volvé a tocar.' });
  }
  try {
    await sendPasswordResetEmail(auth, email);
  } catch (error) {
    if (error.code !== 'auth/user-not-found') throw error;
  }
  notify('Si ese mail tiene cuenta, te mandamos un enlace para cambiar la contraseña.');
}));

$('verify-done').addEventListener('click', (event) => run(event.currentTarget, async () => {
  await auth.currentUser.reload();
  if (!auth.currentUser.emailVerified) {
    throw Object.assign(new Error('sin confirmar'), { friendly: 'Todavía no figura confirmado. Abrí el enlace del mail.' });
  }
  await auth.currentUser.getIdToken(true);
  await enter();
}));

$('verify-resend').addEventListener('click', (event) => run(event.currentTarget, async () => {
  await sendEmailVerification(auth.currentUser);
  notify('Te lo mandamos de nuevo. Fijate también en spam.');
}));

$('retry').addEventListener('click', (event) => run(event.currentTarget, enter));

for (const button of document.querySelectorAll('[data-logout]')) {
  button.addEventListener('click', () => run(button, () => signOut(auth)));
}

$('logo').addEventListener('change', async (event) => {
  const [file] = event.target.files;
  if (!file) return;
  $('save').disabled = true;
  $('error-logo').textContent = '';
  try {
    setLogo(await shrinkLogo(file));
  } catch {
    $('error-logo').textContent = 'No pudimos usar esa imagen. Probá con un PNG o JPG.';
  } finally {
    event.target.value = '';
    $('save').disabled = false;
  }
});

$('logo-remove').addEventListener('click', () => { setLogo(''); $('logo').focus(); });

$('profile-form').addEventListener('submit', (event) => {
  event.preventDefault();
  run($('save'), async () => {
    showErrors();
    try {
      const { profile } = await api('PUT', '/api/profile', {
        nombre: $('nombre').value,
        whatsapp: $('whatsapp').value,
        logo,
        colores: { principal: $('color-principal').value, secundario: $('color-secundario').value },
        zonas: $('zonas').value.split(/[\n,]/),
      });
      fillProfile(profile);
      notify('Perfil guardado.');
    } catch (error) {
      showErrors(error.fields);
      throw error;
    }
  });
});

const tools = { api, run, show, go, getSession: () => ({ profile: savedProfile, userId: auth.currentUser.uid }) };
const properties = setupProperties(tools);
// Gana la primera que coincide con la dirección.
const sections = [setupShare(tools), setupContacts(tools), setupZones(tools), properties];
window.addEventListener('hashchange', () => route());

try {
  const response = await fetch('/api/config');
  if (!response.ok) throw new Error(`config ${response.status}`);
  const config = await response.json();
  auth = getAuth(initializeApp(config.firebase));
  auth.languageCode = 'es';
  if (config.authEmulator) connectAuthEmulator(auth, `http://${config.authEmulator}`, { disableWarnings: true });
  onAuthStateChanged(auth, (user) => {
    if (user) {
      enter();
      return;
    }
    // Al salir se recarga: no queda ningún dato del broker en la pantalla.
    if (inside) {
      history.replaceState(null, '', location.pathname);
      location.reload();
      return;
    }
    $('login-form').reset();
    setMode(false);
    show('login');
  });
} catch (error) {
  console.error(error);
  $('status').textContent = 'No se pudo abrir la app. Revisá la conexión y recargá.';
}
