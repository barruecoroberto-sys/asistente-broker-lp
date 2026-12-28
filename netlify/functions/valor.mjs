// "¿Cuánto vale tu casa?": /valor/{broker}. Sin sesión, la completa un dueño.
import { getFirebase } from '../../src/firebase.js';
import { formatNumber } from '../../src/format.js';
import { html, missingPage, pageResponse, readBroker, whatsappUrl } from '../../src/html.js';
import { TIPOS, parseNumber } from '../../src/property.js';
import { estimate, today, validateContact } from '../../src/records.js';

const TITLE = '¿Cuánto vale tu casa?';
const meta = (profile) => ({ title: TITLE, description: `Estimación orientativa de ${profile.nombre}`, index: true });

function formPage(profile, zones, values = {}, errors = {}) {
  const tipos = Object.keys(TIPOS).filter((tipo) => zones.some((zone) => zone.precios[tipo]));
  const problem = (field) => errors[field] && html`<p class="error" id="error-${field}">${errors[field]}</p>`;
  const invalid = (field) => errors[field] && html` aria-invalid="true" aria-describedby="error-${field}"`;
  const options = (list, selected) => list.map(([value, label]) => html`<option value="${value}"${value === selected ? html` selected` : ''}>${label}</option>`);
  return pageResponse(profile, { ...meta(profile), status: Object.keys(errors).length ? 400 : 200 }, html`
    <h1>${TITLE}</h1>
    <p>Completá estos datos y mirá un valor orientativo según los precios publicados en tu zona.</p>
    <form method="post">
      <label for="zona">Zona</label>
      <select id="zona" name="zona"${invalid('zona')}>${options(zones.map(({ id, zona }) => [id, zona]), values.zona)}</select>
      ${problem('zona')}
      <label for="tipo">Tipo</label>
      <select id="tipo" name="tipo"${invalid('tipo')}>${options(tipos.map((tipo) => [tipo, TIPOS[tipo]]), values.tipo)}</select>
      ${problem('tipo')}
      <label for="m2">Superficie (m²)</label>
      <input id="m2" name="m2" inputmode="decimal" required value="${values.m2}"${invalid('m2')}>
      ${problem('m2')}
      <label for="nombre">Tu nombre</label>
      <input id="nombre" name="nombre" autocomplete="name" maxlength="100" required value="${values.nombre}"${invalid('nombre')}>
      ${problem('nombre')}
      <label for="whatsapp">Tu WhatsApp</label>
      <input id="whatsapp" name="whatsapp" type="tel" autocomplete="tel" placeholder="221 555-1234" required value="${values.whatsapp}"${invalid('whatsapp')}>
      ${problem('whatsapp')}
      <div class="trap" aria-hidden="true"><label for="web">No completar</label><input id="web" name="web" tabindex="-1" autocomplete="off"></div>
      <button type="submit" class="cta">Ver el valor</button>
      <p class="small">Al enviar, ${profile.nombre} recibe tus datos para contactarte.</p>
    </form>`);
}

function resultPage(profile, range, summary) {
  return pageResponse(profile, { ...meta(profile), index: false }, html`
    <h1>${range ? 'Valor orientativo' : 'Recibimos tus datos'}</h1>
    ${range
    ? html`<p class="price">USD ${formatNumber(range.min)} a ${formatNumber(range.max)}</p><p>${summary}</p><p class="small">Se calcula con precios publicados en la zona. No es una tasación.</p>`
    : html`<p>Todavía no tenemos un valor cargado para ${summary}. ${profile.nombre} te va a contactar.</p>`}
    <a class="cta" href="${whatsappUrl(profile.whatsapp, `Hola, usé la calculadora: ${summary}. Quiero una tasación.`)}">Pedir una tasación por WhatsApp</a>`);
}

// Si el dueño ya estaba, se suma la nota en vez de repetir el contacto.
async function saveContact(user, contact) {
  const contacts = user.collection('contacts');
  const same = (await contacts.where('whatsapp', '==', contact.whatsapp).limit(1).get()).docs[0];
  if (!same) return contacts.add(contact);
  const notas = [contact.notas, same.data().notas].filter(Boolean).join('\n').slice(0, 5000);
  return same.ref.update({ notas, ultimoContacto: contact.ultimoContacto });
}

export default async (request) => {
  try {
    const { db } = getFirebase();
    const broker = await readBroker(db, new URL(request.url).pathname.split('/')[2]);
    if (!broker) return missingPage();
    const { user, profile } = broker;
    const zones = (await user.collection('zonePrices').get()).docs.map((doc) => ({ ...doc.data(), id: doc.id }))
      .sort((a, b) => a.zona.localeCompare(b.zona, 'es'));
    if (!zones.length) return missingPage();
    if (request.method === 'GET') return formPage(profile, zones);

    const form = await request.formData();
    const values = Object.fromEntries(['zona', 'tipo', 'm2', 'nombre', 'whatsapp'].map((key) => [key, String(form.get(key) ?? '')]));
    if (form.get('web')) return formPage(profile, zones); // Lo completan solo los robots.

    const zone = zones.find(({ id }) => id === values.zona);
    const m2 = parseNumber(values.m2);
    const errors = { ...validateContact({ ...values, tipo: 'dueno' }).errors };
    if (!values.whatsapp.trim()) errors.whatsapp = 'Escribí tu WhatsApp.';
    if (!zone) errors.zona = 'Elegí la zona.';
    if (!Object.hasOwn(TIPOS, values.tipo)) errors.tipo = 'Elegí el tipo.';
    if (!(m2 > 0 && m2 <= 100000)) errors.m2 = 'Escribí los metros, por ejemplo 120.';
    if (Object.keys(errors).length) return formPage(profile, zones, values, errors);

    const range = estimate(zone, values.tipo, m2);
    const summary = `${values.tipo === 'otro' ? 'Propiedad' : TIPOS[values.tipo]} de ${formatNumber(m2)} m² en ${zone.zona}`;
    const shown = range ? `Se le mostró USD ${formatNumber(range.min)} a ${formatNumber(range.max)}.` : 'No había precios cargados.';
    await saveContact(user, validateContact({
      ...values, tipo: 'dueno', ultimoContacto: today(), notas: `Calculadora: ${summary}. ${shown}`,
    }).data);
    return resultPage(profile, range, summary);
  } catch (error) {
    console.error(error);
    return missingPage('Algo falló. Probá de nuevo en un rato.');
  }
};

export const config = {
  path: '/valor/:broker',
  method: ['GET', 'POST'],
  // Freno contra envíos automáticos: 20 por minuto desde una misma conexión.
  rateLimit: { windowSize: 60, windowLimit: 20, aggregateBy: ['ip', 'domain'] },
};
