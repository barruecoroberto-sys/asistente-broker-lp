import { $, copyText, element, formErrors, friendlyError, localToday, setOptions, whatsappShare } from './ui.js';
import { formatDate, formatPrice, headline } from '/vendor/format.js';

const TYPES = { comprador: 'Comprador', dueno: 'Dueño' };
const FIELDS = ['nombre', 'tipo', 'whatsapp', 'ultimoContacto', 'notas'];

export function setupContacts({ api, run, show, go, getSession }) {
  let contacts = [];
  let editing = null;
  const showErrors = formErrors('contact', FIELDS);
  setOptions($('contact-tipo'), Object.entries(TYPES));
  setOptions($('contact-filter'), [['comprador', 'Compradores'], ['dueno', 'Dueños']], 'Todos');

  function renderList() {
    const filter = $('contact-filter').value;
    const shown = contacts.filter(({ tipo }) => !filter || tipo === filter);
    $('contact-empty').hidden = shown.length > 0;
    $('contact-list').replaceChildren(...shown.map((contact) => element('li', {}, element(
      'a', { href: `#contacto/${contact.id}` },
      element('strong', { textContent: contact.nombre }),
      element('span', { textContent: TYPES[contact.tipo] }),
      element('span', { className: 'muted', textContent: contact.ultimoContacto ? `Último contacto: ${formatDate(contact.ultimoContacto)}` : 'Sin contacto anotado' }),
    ))));
  }
  $('contact-filter').addEventListener('change', renderList);

  function fillForm(contact) {
    editing = contact ?? null;
    $('contact-title').textContent = contact ? contact.nombre : 'Nuevo contacto';
    for (const field of FIELDS) $(`contact-${field}`).value = contact?.[field] ?? '';
    if (contact?.whatsapp) $('contact-whatsapp').value = `+${contact.whatsapp}`;
    if (!contact) $('contact-tipo').value = 'comprador';
    $('contact-chat').hidden = !contact?.whatsapp;
    if (contact?.whatsapp) $('contact-chat').href = `https://wa.me/${contact.whatsapp}`;
    $('contact-search').hidden = contact?.tipo !== 'comprador';
    if (contact) $('contact-search').href = `#contacto/${contact.id}/busqueda`;
    $('contact-delete').hidden = !contact;
    showErrors();
  }

  $('contact-today').addEventListener('click', () => { $('contact-ultimoContacto').value = localToday(); });

  $('contact-form').addEventListener('submit', (event) => {
    event.preventDefault();
    run($('contact-save'), async () => {
      showErrors();
      const values = Object.fromEntries(FIELDS.map((field) => [field, $(`contact-${field}`).value]));
      try {
        await api(editing ? 'PUT' : 'POST', `/api/contacts${editing ? `/${editing.id}` : ''}`, values);
      } catch (error) {
        if (error.fields) showErrors(error.fields);
        throw error;
      }
      await go('contactos', 'Contacto guardado.');
    });
  });

  $('contact-delete').addEventListener('click', () => {
    if (!confirm(`¿Borrar a ${editing.nombre}? No se puede deshacer.`)) return;
    run($('contact-delete'), async () => {
      await api('DELETE', `/api/contacts/${editing.id}`);
      await go('contactos', 'Contacto borrado.');
    });
  });

  // Búsquedas: una página con 3 a 8 propiedades para un comprador.
  const checked = () => [...$('search-properties').querySelectorAll('input:checked')].map((input) => input.value);
  function renderCount() {
    const count = checked().length;
    $('search-count').textContent = `Elegiste ${count}. Van entre 3 y 8.`;
    for (const input of $('search-properties').querySelectorAll('input')) input.disabled = count >= 8 && !input.checked;
  }
  $('search-properties').addEventListener('change', renderCount);

  function renderSearches(searches, properties) {
    const { profile, userId } = getSession();
    $('search-previous').hidden = !searches.length;
    $('search-list').replaceChildren(...searches.map((search) => {
      const url = `${location.origin}/b/${userId}/${search.id}`;
      const names = search.propiedades.map((id) => properties.find((p) => p.id === id)?.direccion).filter(Boolean);
      const copy = element('button', { type: 'button', className: 'link', textContent: 'Copiar enlace' });
      copy.addEventListener('click', () => copyText(copy, url));
      const remove = element('button', { type: 'button', className: 'link danger', textContent: 'Borrar' });
      remove.addEventListener('click', () => {
        if (!confirm('¿Borrar esta búsqueda? El enlace deja de funcionar.')) return;
        run(remove, async () => {
          await api('DELETE', `/api/searches/${search.id}`);
          await go(`contacto/${editing.id}/busqueda`, 'Búsqueda borrada.');
        });
      });
      const message = `Hola ${editing.nombre.split(/\s+/)[0]}, soy ${profile.nombre}. Te armé una selección de propiedades: ${url}`;
      return element(
        'li', {},
        element('p', { textContent: names.join(' | ') }),
        element('div', { className: 'actions' },
          element('a', { href: url, target: '_blank', rel: 'noopener', textContent: 'Ver página' }),
          element('a', { href: whatsappShare(message, editing.whatsapp), target: '_blank', rel: 'noopener', textContent: 'Mandar por WhatsApp' }),
          copy, remove),
      );
    }));
  }

  $('search-form').addEventListener('submit', (event) => {
    event.preventDefault();
    run($('search-save'), async () => {
      const propiedades = checked();
      if (propiedades.length < 3) throw friendlyError('Elegí al menos 3 propiedades.');
      await api('POST', '/api/searches', { contactId: editing.id, propiedades });
      await go(`contacto/${editing.id}/busqueda`, 'Página lista. Ya la podés mandar.');
    });
  });

  async function openSearch(isCurrent) {
    const [{ properties }, { items }] = await Promise.all([api('GET', '/api/properties'), api('GET', '/api/searches')]);
    if (!isCurrent()) return;
    if (!getSession().profile) throw friendlyError('Primero completá tu perfil: tus datos van en la página.');
    const available = properties.filter(({ estado }) => estado === 'disponible');
    $('search-title').textContent = `Búsqueda para ${editing.nombre}`;
    $('search-back').href = `#contacto/${editing.id}`;
    renderSearches(items.filter(({ contactId }) => contactId === editing.id), properties);
    $('search-form').hidden = available.length < 3;
    $('search-few').hidden = available.length >= 3;
    $('search-properties').replaceChildren(...available.map((property) => element(
      'label', {},
      element('input', { type: 'checkbox', value: property.id }),
      element('span', {}, element('strong', { textContent: property.direccion }), element('span', { textContent: `${headline(property)}, ${formatPrice(property)}` })),
    )));
    renderCount();
    show('search');
  }

  return {
    pattern: /^contacto/,
    home: 'contacts',
    async open(hash, isCurrent) {
      const [, id, sub] = hash.split('/');
      if (id === 'nuevo') {
        fillForm(null);
        show('contact');
        return;
      }
      const { items } = await api('GET', '/api/contacts');
      if (!isCurrent()) return;
      contacts = items;
      renderList();
      if (!id) {
        show('contacts');
        return;
      }
      const contact = contacts.find((item) => item.id === id);
      if (!contact) throw friendlyError('Ese contacto ya no existe.');
      fillForm(contact);
      if (sub === 'busqueda') await openSearch(isCurrent);
      else show('contact');
    },
  };
}
