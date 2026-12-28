// Páginas que ven los compradores, sin sesión:
// /p/{broker}/{propiedad} y /b/{broker}/{busqueda}.
import { getFirebase } from '../../src/firebase.js';
import { details, formatPrice, headline } from '../../src/format.js';
import { html, missingPage, pageResponse, readBroker, whatsappUrl } from '../../src/html.js';
import { ESTADOS } from '../../src/property.js';
import { isDocId } from '../../src/records.js';

const photoUrl = (origin, id) => `${origin}/api/photos/${id}`;
const propertyUrl = (origin, userId, id) => `${origin}/p/${userId}/${id}`;
const status = ({ estado }) => estado !== 'disponible' && html`<p class="status">${ESTADOS[estado]}</p>`;

function propertyPage({ profile, property, url, origin }) {
  const title = headline(property);
  const facts = details(property);
  const [cover] = property.fotos;
  return pageResponse(profile, {
    title: `${title}, ${formatPrice(property)}`,
    description: [property.direccion, ...facts].join(', '),
    image: cover && photoUrl(origin, cover),
    index: true,
  }, html`
    ${property.fotos.length > 0 && html`<ul class="gallery" tabindex="0" aria-label="Fotos">
      ${property.fotos.map((id, i) => html`<li><img src="${photoUrl(origin, id)}" alt="Foto ${i + 1} de ${property.fotos.length}" ${i ? html`loading="lazy"` : ''}></li>`)}
    </ul>`}
    ${status(property)}
    <h1>${title}</h1>
    <p class="price">${formatPrice(property)}</p>
    <p>${property.direccion}</p>
    ${facts.length > 0 && html`<ul class="facts">${facts.map((fact) => html`<li>${fact}</li>`)}</ul>`}
    ${property.descripcion && html`<h2>Descripción</h2><p class="description">${property.descripcion}</p>`}
    <a class="cta" href="${whatsappUrl(profile.whatsapp, `Hola, me interesa esta propiedad: ${property.direccion}. ${url}`)}">Consultar por WhatsApp</a>`);
}

function searchPage({ profile, userId, properties, name, url, origin }) {
  const title = name ? `Propiedades para ${name}` : 'Propiedades para vos';
  return pageResponse(profile, {
    title, description: `Selección de ${profile.nombre}`, image: properties[0].fotos[0] && photoUrl(origin, properties[0].fotos[0]),
  }, html`
    <h1>${title}</h1>
    <ul class="cards">${properties.map((property) => html`<li><a href="${propertyUrl(origin, userId, property.id)}">
      ${property.fotos[0] && html`<img src="${photoUrl(origin, property.fotos[0])}" alt="" loading="lazy">`}
      ${status(property)}
      <h2>${headline(property)}</h2>
      <p class="price">${formatPrice(property)}</p>
      <p>${[property.direccion, ...details(property)].join(', ')}</p>
      <p class="more">Ver fotos y detalles</p>
    </a></li>`)}</ul>
    <a class="cta" href="${whatsappUrl(profile.whatsapp, `Hola, vi las propiedades que me mandaste: ${url}`)}">Consultar por WhatsApp</a>`);
}

export default async (request) => {
  try {
    const { origin, pathname } = new URL(request.url);
    const [, kind, userId, id] = pathname.split('/');
    const { db } = getFirebase();
    const broker = isDocId(id) && await readBroker(db, userId);
    if (!broker) return missingPage();
    const { user, profile } = broker;
    const url = `${origin}${pathname}`;
    const visible = (doc) => doc.exists && doc.data().estado !== 'pausada';

    if (kind === 'p') {
      const doc = await user.collection('properties').doc(id).get();
      return visible(doc) ? propertyPage({ profile, property: doc.data(), url, origin }) : missingPage();
    }

    const search = await user.collection('searches').doc(id).get();
    if (!search.exists) return missingPage();
    const { contactId, propiedades } = search.data();
    const [contact, ...docs] = await db.getAll(user.collection('contacts').doc(contactId), ...propiedades.map((item) => user.collection('properties').doc(item)));
    const properties = docs.filter(visible).map((doc) => ({ ...doc.data(), id: doc.id }));
    if (!properties.length) return missingPage();
    // Solo el nombre de pila: el enlace se puede reenviar.
    return searchPage({ profile, userId, properties, name: contact.data()?.nombre.split(/\s+/)[0], url, origin });
  } catch (error) {
    console.error(error);
    return missingPage('Algo falló. Probá de nuevo en un rato.');
  }
};

export const config = { path: ['/p/:broker/:id', '/b/:broker/:id'], method: 'GET' };
