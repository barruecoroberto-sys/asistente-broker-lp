import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { deleteApp, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import handler from '../netlify/functions/profile.mjs';

const projectId = 'demo-asistente-broker';
const { FIREBASE_AUTH_EMULATOR_HOST: authHost, FIRESTORE_EMULATOR_HOST: dbHost } = process.env;
if (!authHost || !dbHost) throw new Error('Correr con "npm test": necesita Firebase simulado.');

process.env.FIREBASE_PROJECT_ID = projectId;
process.env.ALLOWED_EMAILS = ' Uno@example.com, dos@example.com,sinconfirmar@example.com';
const firebase = initializeApp({ projectId });
const db = getFirestore();

async function signUp(email, emailVerified = true) {
  const { uid } = await getAuth().createUser({ email, password: 'secreta1', emailVerified });
  const response = await fetch(
    `http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'secreta1', returnSecureToken: true }) },
  );
  return { uid, token: (await response.json()).idToken };
}

async function call(method, token, payload) {
  const response = await handler(new Request('http://localhost/api/profile', {
    method,
    headers: token ? { authorization: `Bearer ${token}` } : {},
    body: payload && JSON.stringify(payload),
  }));
  return { status: response.status, body: await response.json() };
}

const perfil = {
  nombre: 'Broker Uno', matricula: '1234', whatsapp: '221 555-1234', logo: '',
  colores: { principal: '#112233', secundario: '#445566' }, zonas: ['City Bell'],
};

let uno, dos, ajeno, sinConfirmar;
before(async () => {
  await fetch(`http://${authHost}/emulator/v1/projects/${projectId}/accounts`, { method: 'DELETE' });
  await fetch(`http://${dbHost}/emulator/v1/projects/${projectId}/databases/(default)/documents`, { method: 'DELETE' });
  uno = await signUp('uno@example.com');
  dos = await signUp('dos@example.com');
  ajeno = await signUp('ajeno@example.com');
  sinConfirmar = await signUp('sinconfirmar@example.com', false);
});
after(() => deleteApp(firebase));

test('sin sesión o con un token falso no se entra', async () => {
  assert.equal((await call('GET')).status, 401);
  assert.equal((await call('PUT', null, perfil)).status, 401);
  assert.equal((await call('GET', 'falso')).status, 401);
});

test('un mail no autorizado o sin confirmar no entra', async () => {
  const blocked = await call('PUT', ajeno.token, perfil);
  assert.equal(blocked.status, 403);
  assert.equal(blocked.body.code, 'no-autorizado');
  assert.equal((await call('GET', sinConfirmar.token)).body.code, 'mail-sin-confirmar');
  assert.equal((await db.doc(`users/${ajeno.uid}`).get()).exists, false);
});

test('guarda el perfil, lo devuelve igual y no se mezcla con otro usuario', async () => {
  assert.equal((await call('GET', uno.token)).body.profile, null);
  const saved = await call('PUT', uno.token, { ...perfil, userId: dos.uid });
  assert.equal(saved.status, 200);

  const expected = { ...perfil, whatsapp: '5492215551234' };
  assert.deepEqual((await call('GET', uno.token)).body.profile, expected);
  assert.deepEqual((await db.doc(`users/${uno.uid}`).get()).data(), expected);
  assert.equal((await call('GET', dos.token)).body.profile, null);
});

test('datos inválidos: avisa el campo y no pisa lo guardado', async () => {
  const response = await call('PUT', uno.token, { ...perfil, nombre: '' });
  assert.equal(response.status, 400);
  assert.ok(response.body.errors.nombre);
  assert.equal((await call('GET', uno.token)).body.profile.nombre, 'Broker Uno');
});

test('el navegador no puede leer Firestore directo, ni su propio perfil', async () => {
  const response = await fetch(
    `http://${dbHost}/v1/projects/${projectId}/databases/(default)/documents/users/${uno.uid}`,
    { headers: { Authorization: `Bearer ${uno.token}` } },
  );
  assert.equal(response.status, 403);
});
