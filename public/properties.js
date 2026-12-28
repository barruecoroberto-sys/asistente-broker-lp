import { shrinkImage } from './images.js';
import {
  ESTADOS, MAX_FOTOS, MONEDAS, OPERACIONES, TIPOS, validateProperty,
} from '/vendor/property.js';

const $ = (id) => document.getElementById(id);
const FIELDS = ['direccion', 'barrio', 'tipo', 'operacion', 'estado', 'precio', 'm2',
  'ambientes', 'dormitorios', 'banos', 'descripcion'];
const NUMBERS = ['precio', 'm2', 'ambientes', 'dormitorios', 'banos'];
const DEFAULTS = { estado: 'disponible', moneda: 'USD' };
const MAX_PHOTO_BYTES = 1.5 * 1024 * 1024;

const photoUrl = (id) => `/api/photos/${id}`;
const formatNumber = (value) => (value ?? '') === '' ? '' : value.toLocaleString('es-AR');
const formatPrice = ({ precio, moneda }) => `${moneda === 'USD' ? 'USD' : '$'} ${formatNumber(precio)}`;

function element(tag, properties, ...children) {
  const node = Object.assign(document.createElement(tag), properties);
  node.append(...children);
  return node;
}

const shrinkPhoto = (file) => shrinkImage(file, [[1600, 0.82], [1600, 0.6], [1200, 0.5]], async (canvas, quality) => {
  const blob = await new Promise((resolve) => { canvas.toBlob(resolve, 'image/jpeg', quality); });
  return blob && blob.size <= MAX_PHOTO_BYTES ? blob : null;
}, '#fff');

export function setupProperties({ api, run, show, go }) {
  let list = [];
  let editing = null;
  // Cada foto es { id, url } si ya está subida, o { blob, url } si falta subirla.
  let photos = [];

  for (const [id, options] of [['tipo', TIPOS], ['operacion', OPERACIONES], ['estado', ESTADOS], ['moneda', MONEDAS]]) {
    $(id).append(...Object.entries(options).map(([value, label]) => new Option(label, value)));
  }

  function renderList() {
    $('property-empty').hidden = list.length > 0;
    $('property-list').replaceChildren(...list.map((property) => {
      const [cover] = property.fotos;
      return element('li', {}, element(
        'a', { href: `#propiedad/${property.id}` },
        cover
          ? element('img', { src: photoUrl(cover), alt: '', loading: 'lazy' })
          : element('span', { className: 'no-photo', textContent: 'Sin fotos' }),
        element(
          'span', {},
          element('strong', { textContent: property.direccion }),
          element('span', { textContent: `${TIPOS[property.tipo]} en ${OPERACIONES[property.operacion].toLowerCase()}, ${property.barrio}` }),
          element('span', { textContent: formatPrice(property) }),
          element('span', { className: `estado ${property.estado}`, textContent: ESTADOS[property.estado] }),
        ),
      ));
    }));
  }

  function renderPhotos() {
    $('photo-list').replaceChildren(...photos.map((photo, index) => {
      const cover = element('button', { type: 'button', className: 'link', textContent: 'Usar de portada' });
      cover.setAttribute('aria-label', `Usar la foto ${index + 1} de portada`);
      cover.addEventListener('click', () => {
        photos.unshift(...photos.splice(index, 1));
        renderPhotos();
      });
      const remove = element('button', { type: 'button', className: 'link', textContent: 'Quitar' });
      remove.setAttribute('aria-label', `Quitar la foto ${index + 1}`);
      remove.addEventListener('click', () => {
        const [removed] = photos.splice(index, 1);
        if (removed.blob) URL.revokeObjectURL(removed.url);
        renderPhotos();
        $('fotos').focus();
      });
      return element(
        'li', {},
        element('img', { src: photo.url, alt: `Foto ${index + 1}` }),
        index ? cover : element('strong', { textContent: 'Portada' }),
        remove,
      );
    }));
  }

  function showErrors(errors = {}) {
    for (const field of [...FIELDS, 'fotos']) {
      $(`error-${field}`).textContent = errors[field] ?? '';
      $(field).setAttribute('aria-invalid', String(Boolean(errors[field])));
    }
    const first = [...FIELDS, 'fotos'].find((field) => errors[field]);
    if (first) $(first).focus();
  }

  function fillForm(property) {
    editing = property?.id ?? null;
    $('property-title').textContent = editing ? 'Editar propiedad' : 'Nueva propiedad';
    $('property-delete').hidden = !editing;
    const values = property ?? DEFAULTS;
    for (const field of [...FIELDS, 'moneda']) {
      $(field).value = NUMBERS.includes(field) ? formatNumber(values[field]) : values[field] ?? '';
    }
    for (const photo of photos) if (photo.blob) URL.revokeObjectURL(photo.url);
    photos = (property?.fotos ?? []).map((id) => ({ id, url: photoUrl(id) }));
    $('fotos').value = '';
    renderPhotos();
    showErrors();
  }

  // Al corregir un campo se va su aviso.
  $('property-form').addEventListener('input', ({ target }) => {
    const field = target.id === 'moneda' ? 'precio' : target.id;
    if (!FIELDS.includes(field)) return;
    $(`error-${field}`).textContent = '';
    $(field).setAttribute('aria-invalid', 'false');
  });

  $('fotos').addEventListener('change', async (event) => {
    const files = [...event.target.files];
    const target = photos;
    const room = MAX_FOTOS - photos.length;
    let failed = 0;
    $('property-save').disabled = true;
    $('error-fotos').textContent = files.length ? 'Preparando fotos…' : '';
    // De a una: varias fotos grandes juntas pueden agotar la memoria del celu.
    for (const file of files.slice(0, room)) {
      const blob = await shrinkPhoto(file).catch(() => null);
      if (target !== photos) break;
      if (blob) target.push({ blob, url: URL.createObjectURL(blob) });
      else failed += 1;
      renderPhotos();
    }
    $('property-save').disabled = false;
    if (target !== photos) return;
    event.target.value = '';
    $('error-fotos').textContent = [
      failed && 'No pudimos usar alguna imagen. Probá con JPG o PNG.',
      files.length > room && `Entran hasta ${MAX_FOTOS} fotos; las demás no se agregaron.`,
    ].filter(Boolean).join(' ');
  });

  async function save() {
    const id = editing;
    const target = photos;
    const values = Object.fromEntries([...FIELDS, 'moneda'].map((field) => [field, $(field).value]));
    // Se revisa antes de subir fotos, para no subirlas en vano.
    const { errors } = validateProperty(values);
    showErrors(errors);
    if (errors) throw Object.assign(new Error('datos'), { friendly: 'Revisá los datos marcados.' });

    const pending = target.filter((photo) => photo.blob);
    for (const [index, photo] of pending.entries()) {
      $('property-save').textContent = `Subiendo foto ${index + 1} de ${pending.length}…`;
      photo.id = (await api('POST', '/api/photos', photo.blob)).id;
      // Si algo falla después, al reintentar no se sube de nuevo.
      photo.blob = null;
    }
    $('property-save').textContent = 'Guardando…';
    try {
      await api(id ? 'PUT' : 'POST', `/api/properties${id ? `/${id}` : ''}`, { ...values, fotos: target.map((photo) => photo.id) });
    } catch (error) {
      if (error.fields) showErrors(error.fields);
      throw error;
    }
    await go('propiedades', 'Propiedad guardada.');
  }

  $('property-form').addEventListener('submit', (event) => {
    event.preventDefault();
    $('property-delete').disabled = true;
    run($('property-save'), save).finally(() => {
      $('property-save').textContent = 'Guardar';
      $('property-delete').disabled = false;
    });
  });

  $('property-delete').addEventListener('click', () => {
    if (!confirm('¿Borrar esta propiedad y sus fotos? No se puede deshacer.')) return;
    $('property-save').disabled = true;
    run($('property-delete'), async () => {
      await api('DELETE', `/api/properties/${editing}`);
      await go('propiedades', 'Propiedad borrada.');
    }).finally(() => { $('property-save').disabled = false; });
  });

  return {
    // `isCurrent` avisa si mientras cargaba el broker se fue a otra pantalla.
    async open(hash, isCurrent) {
      const id = /^propiedad\/(\w+)$/.exec(hash)?.[1];
      if (id === 'nueva') {
        fillForm(null);
        show('property');
        return;
      }
      const loaded = (await api('GET', '/api/properties')).properties;
      if (!isCurrent()) return;
      list = loaded;
      const property = id && list.find((item) => item.id === id);
      if (property) {
        fillForm(property);
        show('property');
        return;
      }
      renderList();
      show('list');
      if (id) throw Object.assign(new Error('no existe'), { friendly: 'Esa propiedad ya no existe.' });
    },
    reset() {
      list = [];
      renderList();
      $('property-empty').hidden = true;
      fillForm(null);
    },
  };
}
