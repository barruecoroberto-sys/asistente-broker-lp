// Precios por zona, calculadora para dueños e informe mensual.
import { $, copyText, element, formErrors, friendlyError, showPdf } from './ui.js';
import { formatNumber } from '/vendor/format.js';
import { TIPOS } from '/vendor/property.js';

export function setupZones({ api, run, show, go, getSession }) {
  let editing = null;
  const showErrors = formErrors('zone', ['zona']);
  const inputs = {};

  $('zone-precios').append(...Object.entries(TIPOS).map(([tipo, label]) => {
    const input = (part, text) => {
      const node = element('input', { inputMode: 'numeric', placeholder: text });
      node.setAttribute('aria-label', `${label}, ${text.toLowerCase()}, USD por m²`);
      node.addEventListener('input', () => { $('error-zone-precios').textContent = ''; });
      return node;
    };
    inputs[tipo] = { min: input('min', 'Desde'), max: input('max', 'Hasta') };
    return element('div', { className: 'range' }, element('span', { textContent: label }), inputs[tipo].min, inputs[tipo].max);
  }));

  $('calculator-copy').addEventListener('click', (event) => copyText(event.currentTarget, $('calculator-open').href));

  function fillForm(zone) {
    editing = zone ?? null;
    $('zone-title').textContent = zone ? zone.zona : 'Nueva zona';
    $('zone-zona').value = zone?.zona ?? '';
    // El nombre identifica a la zona: para cambiarlo se crea otra.
    $('zone-zona').readOnly = Boolean(zone);
    for (const [tipo, range] of Object.entries(inputs)) {
      for (const part of ['min', 'max']) range[part].value = zone?.precios[tipo] ? formatNumber(zone.precios[tipo][part]) : '';
    }
    $('zone-saved').hidden = !zone;
    $('zone-pdf').replaceChildren();
    $('error-zone-precios').textContent = '';
    showErrors();
  }

  $('zone-form').addEventListener('submit', (event) => {
    event.preventDefault();
    run($('zone-save'), async () => {
      showErrors();
      $('error-zone-precios').textContent = '';
      const precios = Object.fromEntries(Object.entries(inputs).map(([tipo, { min, max }]) => [tipo, { min: min.value, max: max.value }]));
      try {
        await api('POST', '/api/zones', { zona: $('zone-zona').value, precios });
      } catch (error) {
        if (error.fields) {
          showErrors(error.fields);
          $('error-zone-precios').textContent = error.fields.precios ?? '';
        }
        throw error;
      }
      await go('zonas', 'Zona guardada.');
    });
  });

  $('zone-report').addEventListener('click', (event) => run(event.currentTarget, async () => {
    showPdf($('zone-pdf'), await api('GET', `/api/zones/${editing.id}`), `informe-zona-${editing.id}`);
  }));

  $('zone-delete').addEventListener('click', (event) => {
    if (!confirm(`¿Borrar los precios de ${editing.zona}?`)) return;
    run(event.currentTarget, async () => {
      await api('DELETE', `/api/zones/${editing.id}`);
      await go('zonas', 'Zona borrada.');
    });
  });

  return {
    pattern: /^zona/,
    home: 'zones',
    async open(hash, isCurrent) {
      const id = hash.split('/')[1];
      if (id === 'nueva') {
        fillForm(null);
        show('zone');
        return;
      }
      const { items } = await api('GET', '/api/zones');
      if (!isCurrent()) return;
      const { profile, userId } = getSession();
      $('calculator').hidden = !items.length || !profile;
      $('calculator-open').href = `${location.origin}/valor/${userId}`;
      $('zone-empty').hidden = items.length > 0;
      $('zone-list').replaceChildren(...items.map((zone) => element('li', {}, element(
        'a', { href: `#zona/${zone.id}` },
        element('strong', { textContent: zone.zona }),
        element('span', { className: 'muted', textContent: Object.keys(TIPOS).filter((tipo) => zone.precios[tipo]).map((tipo) => TIPOS[tipo]).join(', ') }),
      ))));
      if (!id) {
        show('zones');
        return;
      }
      const zone = items.find((item) => item.id === id);
      if (!zone) throw friendlyError('Esa zona ya no existe.');
      fillForm(zone);
      show('zone');
    },
  };
}
