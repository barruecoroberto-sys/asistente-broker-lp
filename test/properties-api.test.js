import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { deleteApp, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import photos from '../netlify/functions/photos.mjs';
import properties from '../netlify/functions/properties.mjs';
import { startLocalBlobs } from '../scripts/local-blobs.js';

const projectId = 'demo-asistente-broker';
const { FIREBASE_AUTH_EMULATOR_HOST: authHost } = process.env;
if (!authHost) throw new Error('Correr con "npm test": necesita Firebase simulado.');
process.env.FIREBASE_PROJECT_ID = projectId;
process.env.ALLOWED_EMAILS = 'ana@example.com,beto@example.com';

const firebase = initializeApp({ projectId });
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
let ana, beto, stopBlobs;

async function signUp(email) {
  await getAuth().createUser({ email, password: 'secreta1', emailVerified: true });
  const response = await fetch(
    `http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'secreta1', returnSecureToken: true }) },
  );
  return (await response.json()).idToken;
}

const request = (path, method, token, body) => new Request(`http://localhost${path}`, {
  method, body, headers: token ? { authorization: `Bearer ${token}` } : {},
});
async function call(method, token, id = '', payload) {
  const response = await properties(request(`/api/properties${id && `/${id}`}`, method, token, payload && JSON.stringify(payload)));
  return { status: response.status, body: await response.json() };
}
async function upload(token, body = jpeg) {
  const response = await photos(request('/api/photos', 'POST', token, body));
  return { status: response.status, ...(await response.json()) };
}
const view = (id, token) => photos(request(`/api/photos/${id}`, 'GET', token));

const casa = {
  direccion: 'Calle 10 1234', barrio: 'City Bell', tipo: 'casa', operacion: 'venta', precio: '120.000', moneda: 'USD', estado: 'disponible',
};

before(async () => {
  stopBlobs = await startLocalBlobs();
  [ana, beto] = await Promise.all(['ana@example.com', 'beto@example.com'].map(signUp));
});
after(async () => { await stopBlobs(); await deleteApp(firebase); });

test('sin sesión no se listan, crean ni suben fotos', async () => {
  assert.equal((await call('GET')).status, 401);
  assert.equal((await call('POST', null, '', casa)).status, 401);
  assert.equal((await upload(null)).status, 401);
});

test('crea, lista, edita y borra; las fotos quitadas dejan de existir', async () => {
  const [a, b] = [(await upload(ana)).id, (await upload(ana)).id];
  const created = await call('POST', ana, '', { ...casa, fotos: [a, b] });
  assert.equal(created.status, 201);
  const { id } = created.body.property;

  const second = (await call('POST', ana, '', { ...casa, direccion: 'Calle 7 500' })).body.property;
  assert.deepEqual((await call('GET', ana)).body.properties, [second, created.body.property]);

  const photo = await view(a);
  assert.equal(photo.headers.get('content-type'), 'image/jpeg');
  assert.deepEqual(Buffer.from(await photo.arrayBuffer()), jpeg);

  const edited = await call('PUT', ana, id, { ...casa, precio: 99000, fotos: [b] });
  assert.equal(edited.body.property.precio, 99000);
  assert.equal((await view(a)).status, 404);
  assert.equal((await view(b)).status, 200);

  assert.equal((await call('DELETE', ana, id)).status, 200);
  assert.equal((await view(b)).status, 404);
  assert.deepEqual((await call('GET', ana)).body.properties, [second]);
});

test('un broker no ve ni toca lo de otro', async () => {
  const foto = (await upload(ana)).id;
  const { id } = (await call('POST', ana, '', { ...casa, fotos: [foto] })).body.property;
  assert.deepEqual((await call('GET', beto)).body.properties, []);
  assert.equal((await call('PUT', beto, id, casa)).status, 404);
  assert.equal((await call('DELETE', beto, id)).status, 404);
  assert.ok((await call('POST', beto, '', { ...casa, fotos: [foto] })).body.errors.fotos);
  assert.equal((await view(foto)).status, 200);
});

test('la foto de una propiedad pausada la ve solo su broker', async () => {
  const foto = (await upload(ana)).id;
  const statuses = async () => [(await view(foto)).status, (await view(foto, beto)).status, (await view(foto, ana)).status];
  assert.deepEqual(await statuses(), [404, 404, 200], 'subida y sin guardar');

  const { id } = (await call('POST', ana, '', { ...casa, fotos: [foto] })).body.property;
  for (const [estado, expected] of Object.entries({
    disponible: [200, 200, 200], reservada: [200, 200, 200], pausada: [404, 404, 200], cerrada: [200, 200, 200],
  })) {
    assert.equal((await call('PUT', ana, id, { ...casa, estado, fotos: [foto] })).status, 200);
    assert.deepEqual(await statuses(), expected, estado);
  }
  assert.match((await view(foto)).headers.get('cache-control'), /^private/);

  await call('PUT', ana, id, { ...casa, estado: 'pausada', fotos: [foto] });
  assert.equal((await view(foto, 'falso')).status, 401);
  assert.equal((await view(foto, ana)).headers.get('cache-control'), 'no-store');
});

test('rechaza datos, fotos y direcciones inválidos', async () => {
  assert.ok((await call('POST', ana, '', { ...casa, barrio: '' })).body.errors.barrio);
  assert.equal((await upload(ana, Buffer.from('<svg/>'))).status, 400);
  assert.equal((await upload(ana, Buffer.concat([jpeg, Buffer.alloc(2 * 1024 * 1024)]))).status, 400);
  assert.equal((await view('cualquiera')).status, 404);
  assert.equal((await call('PUT', ana, '', casa)).status, 404);
  assert.equal((await call('PUT', ana, 'x', casa)).status, 404);
  assert.equal((await call('GET', ana, 'x')).status, 404);
});
