import { initializeApp } from '/vendor/firebase-app.js';
import {
  GoogleAuthProvider, connectAuthEmulator, createUserWithEmailAndPassword, getAuth,
  onAuthStateChanged, sendEmailVerification, sendPasswordResetEmail,
  signInWithEmailAndPassword, signInWithPopup, signOut,
} from '/vendor/firebase-auth.js';

const $ = (id) => document.getElementById(id);
const VIEWS = ['login', 'verify', 'blocked', 'profile'];
const FIELDS = ['nombre', 'matricula', 'whatsapp', 'logo', 'colores', 'zonas'];
const DEFAULT_COLORS = { principal: '#1f4e5f', secundario: '#d98e32' };
const MAX_LOGO_CHARS = 300_000;

let auth;
let creating = false;
let logo = '';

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
  $('notice').textContent = message;
  $('notice').classList.toggle('bad', bad);
}

function show(view) {
  $('status').hidden = true;
  for (const name of VIEWS) $(`view-${name}`).hidden = name !== view;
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

async function api(method, body) {
  const token = await auth.currentUser.getIdToken();
  let response;
  try {
    response = await fetch('/api/profile', {
      method,
      headers: { Authorization: `Bearer ${token}`, ...(body && { 'Content-Type': 'application/json' }) },
      body: body && JSON.stringify(body),
    });
  } catch {
    throw Object.assign(new Error('sin conexión'), { friendly: 'No hay conexión. Probá de nuevo.' });
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw Object.assign(new Error(data.code), {
      apiCode: data.code, fields: data.errors, friendly: data.message ?? 'Algo falló. Probá de nuevo.',
    });
  }
  return data.profile;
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
  $('nombre').value = profile?.nombre ?? '';
  $('matricula').value = profile?.matricula ?? '';
  $('whatsapp').value = profile?.whatsapp ? `+${profile.whatsapp}` : '';
  $('color-principal').value = profile?.colores?.principal ?? DEFAULT_COLORS.principal;
  $('color-secundario').value = profile?.colores?.secundario ?? DEFAULT_COLORS.secundario;
  $('zonas').value = (profile?.zonas ?? []).join('\n');
  $('logo').value = '';
  setLogo(profile?.logo ?? '');
  showErrors();
}

async function openProfile() {
  const { currentUser } = auth;
  try {
    const profile = await api('GET');
    if (auth.currentUser !== currentUser) return;
    fillProfile(profile);
    show('profile');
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

async function shrinkLogo(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    for (const side of [512, 384, 256]) {
      const scale = Math.min(1, side / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
      // PNG conserva el fondo transparente.
      const data = canvas.toDataURL('image/png');
      if (data.length <= MAX_LOGO_CHARS) return data;
    }
  } finally {
    URL.revokeObjectURL(url);
  }
  throw new Error('logo muy pesado');
}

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
  await openProfile();
}));

$('verify-resend').addEventListener('click', (event) => run(event.currentTarget, async () => {
  await sendEmailVerification(auth.currentUser);
  notify('Te lo mandamos de nuevo. Fijate también en spam.');
}));

$('retry').addEventListener('click', (event) => run(event.currentTarget, openProfile));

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
      fillProfile(await api('PUT', {
        nombre: $('nombre').value,
        matricula: $('matricula').value,
        whatsapp: $('whatsapp').value,
        logo,
        colores: { principal: $('color-principal').value, secundario: $('color-secundario').value },
        zonas: $('zonas').value.split(/[\n,]/),
      }));
      notify('Perfil guardado.');
    } catch (error) {
      showErrors(error.fields);
      throw error;
    }
  });
});

try {
  const response = await fetch('/api/config');
  if (!response.ok) throw new Error(`config ${response.status}`);
  const config = await response.json();
  auth = getAuth(initializeApp(config.firebase));
  auth.languageCode = 'es';
  if (config.authEmulator) connectAuthEmulator(auth, `http://${config.authEmulator}`, { disableWarnings: true });
  onAuthStateChanged(auth, (user) => {
    if (user) {
      openProfile();
      return;
    }
    // Al salir no queda nada del perfil ni la contraseña en la pantalla.
    fillProfile(null);
    $('login-form').reset();
    setMode(false);
    show('login');
  });
} catch (error) {
  console.error(error);
  $('status').textContent = 'No se pudo abrir la app. Revisá la conexión y recargá.';
}
