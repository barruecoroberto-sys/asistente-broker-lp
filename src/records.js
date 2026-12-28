import { normalizeWhatsapp } from './profile.js';
import { TIPOS, parseNumber } from './property.js';

const text = (value) => (typeof value === 'string' ? value.trim() : '');
const DOC_ID = /^[A-Za-z0-9]{20}$/;
export const isDocId = (value) => typeof value === 'string' && DOC_ID.test(value);

export const isDate = (value) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
};

export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format();

// "Villa Elisa" y "villa  elisa" son la misma zona.
export const zoneSlug = (value) => text(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const result = (data, errors) => (Object.keys(errors).length ? { errors } : { data });
const asObject = (body) => (body && typeof body === 'object' ? body : {});

function longText(input, field, errors, max = 5000) {
  const value = text(input[field]);
  if (value.length > max) errors[field] = `Usá hasta ${max} caracteres.`;
  return value;
}

export const CONTACT_TYPES = { comprador: 'Comprador', dueno: 'Dueño' };

export function validateContact(body) {
  const input = asObject(body);
  const errors = {};
  const nombre = longText(input, 'nombre', errors, 100);
  if (!nombre) errors.nombre = 'Escribí el nombre.';
  if (typeof input.tipo !== 'string' || !Object.hasOwn(CONTACT_TYPES, input.tipo)) errors.tipo = 'Elegí si es comprador o dueño.';
  const whatsapp = text(input.whatsapp) ? normalizeWhatsapp(input.whatsapp) : '';
  if (whatsapp === null) errors.whatsapp = 'Escribí un celular con característica, por ejemplo 221 555-1234.';
  const ultimoContacto = text(input.ultimoContacto);
  if (ultimoContacto && !isDate(ultimoContacto)) errors.ultimoContacto = 'Revisá la fecha.';
  const notas = longText(input, 'notas', errors);
  return result({ nombre, tipo: input.tipo, whatsapp, notas, ultimoContacto }, errors);
}

export function validateSearch(body) {
  const input = asObject(body);
  const errors = {};
  if (!isDocId(input.contactId)) errors.contactId = 'Elegí el comprador.';
  const propiedades = Array.isArray(input.propiedades) ? [...new Set(input.propiedades)] : [];
  if (propiedades.length < 3 || propiedades.length > 8 || !propiedades.every(isDocId)) {
    errors.propiedades = 'Elegí entre 3 y 8 propiedades.';
  }
  return result({ contactId: input.contactId, propiedades }, errors);
}

// Un rango en USD por m² para cada tipo de propiedad, o null si no se cargó.
export function validateZone(body) {
  const input = asObject(body);
  const errors = {};
  const zona = longText(input, 'zona', errors, 60);
  if (!zoneSlug(zona)) errors.zona = 'Escribí la zona.';
  const precios = {};
  for (const tipo of Object.keys(TIPOS)) {
    const range = asObject(asObject(input.precios)[tipo]);
    const [min, max] = [range.min, range.max].map((v) => (text(String(v ?? '')) ? parseNumber(v) : null));
    if (min === null && max === null) {
      precios[tipo] = null;
      continue;
    }
    if (!(min > 0) || !(max >= min) || max > 1e6) errors.precios = `Revisá ${TIPOS[tipo]}: van los dos valores, primero el menor.`;
    precios[tipo] = { min, max };
  }
  if (!errors.precios && !Object.values(precios).some(Boolean)) errors.precios = 'Cargá al menos un rango.';
  return result({ zona, precios }, errors);
}

export function validateReport(body) {
  const input = asObject(body);
  const errors = {};
  if (!isDocId(input.propertyId)) errors.propertyId = 'Elegí la propiedad.';
  const contactId = text(input.contactId);
  if (contactId && !isDocId(contactId)) errors.contactId = 'Elegí el dueño de la lista.';
  if (!isDate(input.desde)) errors.desde = 'Elegí desde qué día.';
  if (!isDate(input.hasta)) errors.hasta = 'Elegí hasta qué día.';
  else if (!errors.desde && input.hasta < input.desde) errors.hasta = 'Tiene que ser después del primer día.';
  const counts = {};
  for (const field of ['consultas', 'visitas']) {
    counts[field] = parseNumber(input[field]);
    if (!Number.isInteger(counts[field]) || counts[field] < 0 || counts[field] > 9999) errors[field] = 'Escribí un número, aunque sea 0.';
  }
  const comentarios = longText(input, 'comentarios', errors, 3000);
  const proximosPasos = longText(input, 'proximosPasos', errors, 3000);
  return result({
    propertyId: input.propertyId, contactId, desde: input.desde, hasta: input.hasta, ...counts, comentarios, proximosPasos,
  }, errors);
}

const roundTo = (value, step) => Math.round(value / step) * step;

// Rango total en USD para la calculadora, o null si no hay precios para ese tipo.
export function estimate(zone, tipo, m2) {
  const range = zone?.precios?.[tipo];
  if (!range) return null;
  return { min: roundTo(range.min * m2, 1000), max: roundTo(range.max * m2, 1000) };
}
