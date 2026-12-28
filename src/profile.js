const HEX = /^#[0-9a-f]{6}$/i;
const LOGO = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
export const MAX_LOGO_CHARS = 300_000;
const MAX_ZONAS = 30;

// Devuelve 549 + característica + número (formato de wa.me), o null si no es
// un celular argentino. Acepta "221 555-1234", "0221 15 555-1234", "+54 9 221…".
export function normalizeWhatsapp(value) {
  let n = String(value ?? '').replace(/\D/g, '').replace(/^00/, '');
  if (n.length > 10 && n.startsWith('54')) n = n.slice(2);
  if (n.length > 10 && n.startsWith('9')) n = n.slice(1);
  n = n.replace(/^0/, '');
  if (n.length === 12) {
    const area = [2, 3, 4].find((i) => n.slice(i, i + 2) === '15');
    if (area) n = n.slice(0, area) + n.slice(area + 2);
  }
  return /^(11\d{8}|[23]\d{9})$/.test(n) ? `549${n}` : null;
}

const text = (value) => (typeof value === 'string' ? value.trim() : '');

export function validateProfile(body) {
  const input = body && typeof body === 'object' ? body : {};
  const errors = {};

  const nombre = text(input.nombre);
  if (!nombre) errors.nombre = 'Escribí tu nombre.';
  else if (nombre.length > 100) errors.nombre = 'Usá hasta 100 letras.';

  const matricula = text(input.matricula);
  if (!matricula) errors.matricula = 'Escribí tu matrícula.';
  else if (matricula.length > 50) errors.matricula = 'Usá hasta 50 caracteres.';

  const whatsapp = normalizeWhatsapp(input.whatsapp);
  if (!whatsapp) errors.whatsapp = 'Escribí un celular con característica, por ejemplo 221 555-1234.';

  const logo = input.logo ?? '';
  if (typeof logo !== 'string' || (logo && !LOGO.test(logo))) {
    errors.logo = 'El logo tiene que ser una imagen PNG, JPG o WebP.';
  } else if (logo.length > MAX_LOGO_CHARS) {
    errors.logo = 'El logo es muy pesado. Probá con otra imagen.';
  }

  const colores = {
    principal: input.colores?.principal,
    secundario: input.colores?.secundario,
  };
  if (!Object.values(colores).every((c) => typeof c === 'string' && HEX.test(c))) {
    errors.colores = 'Elegí los dos colores.';
  }

  let zonas = [];
  if (!Array.isArray(input.zonas ?? [])) {
    errors.zonas = 'Revisá las zonas.';
  } else {
    zonas = [...new Set((input.zonas ?? []).map(text).filter(Boolean))];
    if (zonas.length > MAX_ZONAS) errors.zonas = `Cargá hasta ${MAX_ZONAS} zonas.`;
    else if (zonas.some((z) => z.length > 60)) errors.zonas = 'Cada zona puede tener hasta 60 letras.';
  }

  if (Object.keys(errors).length) return { errors };
  return { profile: { nombre, matricula, logo, colores, whatsapp, zonas } };
}
