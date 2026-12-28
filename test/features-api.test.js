// F3 a F9 contra Firebase simulado.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { deleteApp, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import contacts from '../netlify/functions/contacts.mjs';
import pages from '../netlify/functions/pages.mjs';
import properties from '../netlify/functions/properties.mjs';
import reports from '../netlify/functions/reports.mjs';
import searches from '../netlify/functions/searches.mjs';
import valor from '../netlify/functions/valor.mjs';
import zones from '../netlify/functions/zones.mjs';

const projectId = 'demo-asistente-broker';
const { FIREBASE_AUTH_EMULATOR_HOST: authHost } = process.env;
if (!authHost) throw new Error('Correr con "npm test": necesita Firebase simulado.');
process.env.FIREBASE_PROJECT_ID = projectId;
process.env.ALLOWED_EMAILS = 'caro@example.com,dani@example.com';

const firebase = initializeApp({ projectId });
const apis = { contacts, properties, reports, searches, zones };
let caro, dani;

async function signUp(email) {
  const { uid } = await getAuth().createUser({ email, password: 'secreta1', emailVerified: true });
  const response = await fetch(
    `http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'secreta1', returnSecureToken: true }) },
  );
  await getFirestore().collection('users').doc(uid).set({
    nombre: `Inmobiliaria <b>${email[0]}</b>`, matricula: '1234', logo: '', whatsapp: '5492215551234', zonas: [], colores: { principal: '#1f4e5f', secundario: '#d98e32' },
  });
  return { uid, token: (await response.json()).idToken };
}

async function call(user, method, api, id, payload) {
  const response = await apis[api](new Request(`http://localhost/api/${api}${id ? `/${id}` : ''}`, {
    method, body: payload && JSON.stringify(payload), headers: user ? { authorization: `Bearer ${user.token}` } : {},
  }));
  const pdf = response.headers.get('content-type') === 'application/pdf';
  return { status: response.status, body: pdf ? Buffer.from(await response.arrayBuffer()) : await response.json() };
}
async function visit(handler, path, form) {
  const response = await handler(new Request(`http://localhost${path}`, form ? { method: 'POST', body: new URLSearchParams(form) } : {}));
  return { status: response.status, html: await response.text() };
}
const newProperty = async (user, changes) => (await call(user, 'POST', 'properties', '', {
  direccion: 'Calle 10 1234', barrio: 'City Bell', tipo: 'casa', operacion: 'venta', precio: '120.000', moneda: 'USD', estado: 'disponible', ...changes,
})).body.property.id;
const newContact = async (user, changes) => (await call(user, 'POST', 'contacts', '', { nombre: 'Marta Pérez', tipo: 'comprador', ...changes })).body.item.id;

before(async () => { [caro, dani] = await Promise.all(['caro@example.com', 'dani@example.com'].map(signUp)); });
after(async () => {
  await Promise.all([caro, dani].map(async ({ uid }) => {
    await getFirestore().recursiveDelete(getFirestore().collection('users').doc(uid));
    await getAuth().deleteUser(uid);
  }));
  await deleteApp(firebase);
});

test('sin sesión no se entra a nada privado', async () => {
  for (const api of Object.keys(apis)) assert.equal((await call(null, 'GET', api)).status, 401, api);
});

test('F3: la página muestra la propiedad, escapa el texto y respeta la pausa', async () => {
  const id = await newProperty(caro, { descripcion: '<script>alert(1)</script>' });
  const page = await visit(pages, `/p/${caro.uid}/${id}`);
  assert.equal(page.status, 200);
  assert.match(page.html, /Casa en venta en City Bell/);
  assert.match(page.html, /USD 120\.000/);
  assert.match(page.html, /https:\/\/wa\.me\/5492215551234\?text=/);
  assert.doesNotMatch(page.html, /<script>|<b>c<\/b>/);
  assert.equal((await visit(pages, `/p/${dani.uid}/${id}`)).status, 404);
  const paused = await newProperty(caro, { estado: 'pausada' });
  assert.equal((await visit(pages, `/p/${caro.uid}/${paused}`)).status, 404);
  assert.equal((await visit(pages, '/p/no/existe')).status, 404);
});

test('F5: contactos, cada broker con los suyos', async () => {
  const bad = await call(caro, 'POST', 'contacts', '', { nombre: '', tipo: 'vecino', whatsapp: '12', ultimoContacto: '2026-02-31' });
  assert.deepEqual(Object.keys(bad.body.errors).sort(), ['nombre', 'tipo', 'ultimoContacto', 'whatsapp']);
  const id = await newContact(caro, { whatsapp: '221 555-1234', notas: 'Busca patio' });
  const saved = await call(caro, 'PUT', 'contacts', id, { nombre: 'Marta', tipo: 'dueno', whatsapp: '+5492215551234', ultimoContacto: '2026-12-28' });
  assert.deepEqual(saved.body.item, { id, nombre: 'Marta', tipo: 'dueno', whatsapp: '5492215551234', notas: '', ultimoContacto: '2026-12-28' });
  assert.deepEqual((await call(dani, 'GET', 'contacts')).body.items, []);
  assert.equal((await call(dani, 'PUT', 'contacts', id, { nombre: 'X', tipo: 'dueno' })).status, 404);
  assert.equal((await call(dani, 'DELETE', 'contacts', id)).status, 404);
  assert.equal((await call(caro, 'DELETE', 'contacts', id)).status, 200);
});

test('F4: la búsqueda lleva de 3 a 8 propiedades propias', async () => {
  const contactId = await newContact(caro);
  const ids = await Promise.all(['Uno 1', 'Dos 2', 'Tres 3'].map((direccion) => newProperty(caro, { direccion })));
  assert.equal((await call(caro, 'POST', 'searches', '', { contactId, propiedades: ids.slice(1) })).status, 400);
  assert.equal((await call(dani, 'POST', 'searches', '', { contactId, propiedades: ids })).status, 400);
  const { body } = await call(caro, 'POST', 'searches', '', { contactId, propiedades: ids });
  const path = `/b/${caro.uid}/${body.item.id}`;
  let page = await visit(pages, path);
  assert.match(page.html, /Propiedades para Marta/);
  assert.doesNotMatch(page.html, /Pérez/);
  assert.ok(page.html.indexOf('Uno 1') < page.html.indexOf('Tres 3'));
  await call(caro, 'DELETE', 'properties', ids[0]);
  page = await visit(pages, path);
  assert.equal(page.status, 200);
  assert.doesNotMatch(page.html, /Uno 1/);
  await call(caro, 'DELETE', 'searches', body.item.id);
  assert.equal((await visit(pages, path)).status, 404);
});

test('F7: la calculadora estima y guarda al dueño una sola vez', async () => {
  assert.equal((await visit(valor, `/valor/${dani.uid}`)).status, 404);
  const saved = await call(dani, 'POST', 'zones', '', { zona: 'Villa Elisa', precios: { casa: { min: '1.000', max: '1.500' } } });
  assert.equal(saved.body.item.id, 'villa-elisa');
  assert.equal((await call(dani, 'POST', 'zones', '', { zona: 'X', precios: { casa: { min: 9, max: 5 } } })).status, 400);
  assert.match((await visit(valor, `/valor/${dani.uid}`)).html, /Villa Elisa/);

  const form = { zona: 'villa-elisa', tipo: 'casa', m2: '120', nombre: 'Raúl', whatsapp: '221 444-1234' };
  const wrong = await visit(valor, `/valor/${dani.uid}`, { ...form, m2: '', whatsapp: '' });
  assert.equal(wrong.status, 400);
  assert.match(wrong.html, /value="Raúl"/);
  const result = await visit(valor, `/valor/${dani.uid}`, form);
  assert.match(result.html, /USD 120\.000 a 180\.000/);
  assert.match(result.html, /No es una tasación/);
  await visit(valor, `/valor/${dani.uid}`, { ...form, m2: '130' });
  await visit(valor, `/valor/${dani.uid}`, { ...form, whatsapp: '221 444-9999', web: 'spam' });
  const { items } = (await call(dani, 'GET', 'contacts')).body;
  assert.equal(items.length, 1);
  assert.equal(items[0].tipo, 'dueno');
  assert.match(items[0].notas, /130 m².*\n.*120 m²/s);
});

test('F8 y F9: los informes salen en PDF y solo para su broker', async () => {
  const propertyId = await newProperty(caro);
  const contactId = await newContact(caro, { tipo: 'dueno' });
  const data = { propertyId, contactId, desde: '2026-12-21', hasta: '2026-12-28', consultas: '8', visitas: '0', comentarios: 'Lindo 🌳 patio' };
  assert.equal((await call(caro, 'POST', 'reports', '', { ...data, hasta: '2026-12-01' })).status, 400);
  assert.equal((await call(dani, 'POST', 'reports', '', data)).status, 400);
  const { id } = (await call(caro, 'POST', 'reports', '', data)).body.item;
  assert.equal((await call(caro, 'GET', 'reports', id)).body.subarray(0, 5).toString(), '%PDF-');
  assert.equal((await call(dani, 'GET', 'reports', id)).status, 404);
  await call(caro, 'POST', 'zones', '', { zona: 'City Bell', precios: { casa: { min: 1100, max: 1600 } } });
  assert.equal((await call(caro, 'GET', 'zones', 'city-bell')).body.subarray(0, 5).toString(), '%PDF-');
  assert.equal((await call(dani, 'GET', 'zones', 'city-bell')).status, 404);
});
