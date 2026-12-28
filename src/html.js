const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
class Html {
  constructor(value) { this.value = value; }
  toString() { return this.value; }
}
const render = (value) => {
  if (value instanceof Html) return value.value;
  if (Array.isArray(value)) return value.map(render).join('');
  if (value === null || value === undefined || value === false) return '';
  return String(value).replace(/[&<>"']/g, (c) => ENTITIES[c]);
};

// Todo lo que se inserta se escapa, salvo que ya sea html``.
export const html = (strings, ...values) => new Html(strings.reduce((out, part, i) => out + render(values[i - 1]) + part));

// Blanco o negro, lo que se lea mejor sobre el color del broker.
export function textOn(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? '#000' : '#fff';
}

export const whatsappUrl = (phone, text) => `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;

export function pageResponse(profile, { title, description = '', image, index = false, status = 200 }, body) {
  const main = profile?.colores.principal ?? '#1f4e5f';
  const second = profile?.colores.secundario ?? '#d98e32';
  const page = html`<!doctype html>
<html lang="es-AR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title}</title>
  <meta name="description" content="${description}">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${description}">
  ${image && html`<meta property="og:image" content="${image}">`}
  ${!index && html`<meta name="robots" content="noindex">`}
  <link rel="icon" href="data:,">
  <link rel="stylesheet" href="/fonts/fonts.css">
  <link rel="stylesheet" href="/public.css">
</head>
<body style="--main:${main};--on-main:${textOn(main)};--second:${second}">
  ${profile && html`<header>
    ${profile.logo && html`<img src="${profile.logo}" alt="">`}
    <p><strong>${profile.nombre}</strong></p>
  </header>`}
  <main>${body}</main>
</body>
</html>`;
  return new Response(page.value, {
    status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Content-Security-Policy': "default-src 'none'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; font-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
    },
  });
}

export const missingPage = (message = 'Esta página ya no está disponible.') => pageResponse(null, { title: 'No disponible', status: 404 }, html`<h1>No disponible</h1><p>${message}</p>`);

export async function readBroker(db, userId) {
  if (!/^[A-Za-z0-9]{1,128}$/.test(userId ?? '')) return null;
  const user = db.collection('users').doc(userId);
  const snapshot = await user.get();
  return snapshot.exists ? { user, profile: snapshot.data() } : null;
}
