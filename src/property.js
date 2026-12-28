// Reglas de la ficha. Las usan la función del servidor y, copiadas por
// scripts/build.js, también la pantalla: así los avisos son los mismos.
export const TIPOS = {
  casa: 'Casa', departamento: 'Departamento', ph: 'PH', terreno: 'Terreno',
  local: 'Local', oficina: 'Oficina', otro: 'Otro',
};
export const OPERACIONES = { venta: 'Venta', alquiler: 'Alquiler' };
export const ESTADOS = {
  disponible: 'Disponible', reservada: 'Reservada', cerrada: 'Cerrada', pausada: 'Pausada',
};
export const MONEDAS = { USD: 'USD', ARS: 'Pesos' };
export const MAX_FOTOS = 15;
export const PHOTO_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

// Entiende números escritos a la argentina: "120.000", "85,5". NaN si no es un número.
export function parseNumber(value) {
  if (typeof value === 'number') return value;
  const text = String(value ?? '').replace(/\s/g, '');
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(text)) return Number(text.replace(/\./g, '').replace(',', '.'));
  if (/^\d+([.,]\d+)?$/.test(text)) return Number(text.replace(',', '.'));
  return NaN;
}

const text = (value) => (typeof value === 'string' ? value.trim() : '');
const isEmpty = (value) => value === undefined || value === null || text(String(value)) === '';

export function validateProperty(body) {
  const input = body && typeof body === 'object' ? body : {};
  const errors = {};
  const property = {};

  const readText = (field, max, missing) => {
    property[field] = text(input[field]);
    if (!property[field] && missing) errors[field] = missing;
    else if (property[field].length > max) errors[field] = `Usá hasta ${max} caracteres.`;
  };
  const readOption = (field, options, missing) => {
    property[field] = input[field];
    if (typeof input[field] !== 'string' || !Object.hasOwn(options, input[field])) errors[field] = missing;
  };
  const readOptionalNumber = (field, max, integer) => {
    property[field] = isEmpty(input[field]) ? null : parseNumber(input[field]);
    if (property[field] === null) return;
    const ok = property[field] >= 0 && property[field] <= max && (!integer || Number.isInteger(property[field]));
    if (!ok) errors[field] = integer ? 'Escribí un número entero.' : 'Escribí un número, por ejemplo 85,5.';
  };

  readText('direccion', 150, 'Escribí la dirección.');
  readText('barrio', 60, 'Escribí el barrio.');
  readOption('tipo', TIPOS, 'Elegí el tipo.');
  readOption('operacion', OPERACIONES, 'Elegí la operación.');
  readOption('estado', ESTADOS, 'Elegí el estado.');

  property.precio = parseNumber(input.precio);
  if (!Number.isInteger(property.precio) || property.precio <= 0 || property.precio > 1e12) {
    errors.precio = 'Escribí el precio sin centavos, por ejemplo 120.000.';
  }
  property.moneda = input.moneda;
  if (typeof input.moneda !== 'string' || !Object.hasOwn(MONEDAS, input.moneda)) errors.precio ??= 'Elegí la moneda.';

  readOptionalNumber('m2', 1e7, false);
  readOptionalNumber('ambientes', 99, true);
  readOptionalNumber('dormitorios', 99, true);
  readOptionalNumber('banos', 99, true);
  readText('descripcion', 5000);

  const fotos = input.fotos ?? [];
  if (!Array.isArray(fotos) || !fotos.every((id) => typeof id === 'string' && PHOTO_ID.test(id))) {
    errors.fotos = 'Revisá las fotos.';
  } else {
    property.fotos = [...new Set(fotos)];
    if (property.fotos.length > MAX_FOTOS) errors.fotos = `Cargá hasta ${MAX_FOTOS} fotos.`;
  }

  return Object.keys(errors).length ? { errors } : { property };
}
