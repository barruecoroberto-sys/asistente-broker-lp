// Lo que se manda de una propiedad: página, textos e informe para el dueño.
import { $, copyText, element, formErrors, friendlyError, localToday, setOptions, showPdf, whatsappShare } from './ui.js';
import { formatDate } from '/vendor/format.js';
import { buyerMessage, portalAd, visitFollowUp } from '/vendor/texts.js';

export function setupShare({ api, run, show, getSession }) {
  let property;
  const showErrors = formErrors('report', ['contactId', 'desde', 'hasta', 'consultas', 'visitas', 'comentarios', 'proximosPasos']);

  for (const id of ['text-portal', 'text-buyer', 'text-visit']) {
    $(`${id}-copy`).addEventListener('click', (event) => copyText(event.currentTarget, $(id).value));
  }
  for (const id of ['text-buyer', 'text-visit']) {
    $(`${id}-send`).addEventListener('click', () => window.open(whatsappShare($(id).value), '_blank', 'noopener'));
  }
  $('page-copy').addEventListener('click', (event) => copyText(event.currentTarget, $('page-open').href));

  const makePdf = async (report) => showPdf($('report-pdf'), await api('GET', `/api/reports/${report.id}`), `informe-semanal-${report.hasta}`);

  function renderReports(reports) {
    $('report-list').replaceChildren(...reports.map((report) => {
      const open = element('button', { type: 'button', className: 'link', textContent: `Del ${formatDate(report.desde)} al ${formatDate(report.hasta)}` });
      open.addEventListener('click', () => run(open, () => makePdf(report)));
      const remove = element('button', { type: 'button', className: 'link danger', textContent: 'Borrar' });
      remove.setAttribute('aria-label', `Borrar el informe del ${formatDate(report.hasta)}`);
      remove.addEventListener('click', () => {
        if (!confirm('¿Borrar este informe?')) return;
        run(remove, async () => {
          await api('DELETE', `/api/reports/${report.id}`);
          await loadReports();
        });
      });
      return element('li', {}, open, remove);
    }));
    $('report-previous').hidden = !reports.length;
  }

  async function loadReports() {
    const { id } = property;
    const { items } = await api('GET', '/api/reports');
    if (property.id === id) renderReports(items.filter((report) => report.propertyId === id));
  }

  $('report-form').addEventListener('submit', (event) => {
    event.preventDefault();
    run($('report-save'), async () => {
      showErrors();
      const values = Object.fromEntries(['contactId', 'desde', 'hasta', 'consultas', 'visitas', 'comentarios', 'proximosPasos']
        .map((field) => [field, $(`report-${field}`).value]));
      try {
        const { item } = await api('POST', '/api/reports', { ...values, propertyId: property.id });
        $('report-form').reset();
        setDates();
        await loadReports();
        await makePdf(item);
      } catch (error) {
        if (error.fields) showErrors(error.fields);
        throw error;
      }
    });
  });

  function setDates() {
    $('report-desde').value = localToday(6);
    $('report-hasta').value = localToday();
  }

  return {
    pattern: /^propiedad\/\w+\/mandar$/,
    home: 'list',
    async open(hash, isCurrent) {
      const id = hash.split('/')[1];
      const [{ properties }, contacts, reports] = await Promise.all([
        api('GET', '/api/properties'), api('GET', '/api/contacts'), api('GET', '/api/reports'),
      ]);
      if (!isCurrent()) return;
      property = properties.find((item) => item.id === id);
      if (!property) throw friendlyError('Esa propiedad ya no existe.');
      const { profile, userId } = getSession();
      if (!profile) throw friendlyError('Primero completá tu perfil: tus datos van en la página y los textos.');

      $('share-title').textContent = property.direccion;
      $('share-edit').href = `#propiedad/${id}`;
      const url = `${location.origin}/p/${userId}/${id}`;
      $('page-open').href = url;
      $('page-live').hidden = property.estado === 'pausada';
      $('page-paused').hidden = property.estado !== 'pausada';
      $('text-portal').value = portalAd(property, profile);
      $('text-buyer').value = buyerMessage(property, profile, url);
      $('text-visit').value = visitFollowUp(property, profile);

      setOptions($('report-contactId'), contacts.items.filter(({ tipo }) => tipo === 'dueno').map((c) => [c.id, c.nombre]), 'Sin nombre');
      $('report-form').reset();
      setDates();
      $('report-pdf').replaceChildren();
      showErrors();
      renderReports(reports.items.filter((report) => report.propertyId === id));
      show('share');
    },
  };
}
