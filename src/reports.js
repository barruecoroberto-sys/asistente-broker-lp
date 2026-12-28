import { ESTADOS, OPERACIONES, TIPOS } from './property.js';
import { details, formatDate, formatNumber, formatPrice, headline } from './format.js';
import { createPdf } from './pdf.js';

export async function ownerReportPdf(profile, property, owner, report) {
  const pdf = await createPdf(profile, {
    title: 'Informe semanal',
    subtitle: `${property.direccion}, ${property.barrio}\nDel ${formatDate(report.desde)} al ${formatDate(report.hasta)}${owner ? `\nPara ${owner.nombre}` : ''}`,
  });
  pdf.heading('La propiedad');
  pdf.text([`${headline(property)}, ${formatPrice(property)}`, details(property).join(', '), `Estado: ${ESTADOS[property.estado]}`].filter(Boolean).join('\n'));
  pdf.heading('Movimiento de la semana');
  pdf.table(['Consultas', 'Visitas'], [[formatNumber(report.consultas), formatNumber(report.visitas)]], [0.5, 0.5]);
  if (report.comentarios) {
    pdf.heading('Qué dijeron los interesados');
    pdf.text(report.comentarios);
  }
  if (report.proximosPasos) {
    pdf.heading('Próximos pasos');
    pdf.text(report.proximosPasos);
  }
  return pdf.finish();
}

export const ZONE_DISCLAIMER = 'Precios publicados, no es una tasación.';

export async function zoneReportPdf(profile, zone, properties, updatedAt) {
  const timeZone = 'America/Argentina/Buenos_Aires';
  const month = new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric', timeZone }).format();
  const updated = new Intl.DateTimeFormat('es-AR', { dateStyle: 'short', timeZone }).format(updatedAt);
  const pdf = await createPdf(profile, {
    title: `Informe de zona: ${zone.zona}`, subtitle: `${month[0].toUpperCase()}${month.slice(1)}`, footer: ZONE_DISCLAIMER,
  });
  pdf.heading('Valor publicado por m², en dólares');
  pdf.table(['Tipo', 'Desde', 'Hasta'], Object.entries(zone.precios).filter(([, range]) => range)
    .map(([tipo, { min, max }]) => [TIPOS[tipo], `USD ${formatNumber(min)}`, `USD ${formatNumber(max)}`]), [0.4, 0.3, 0.3]);
  pdf.text(`Valores relevados por ${profile.nombre}. Última actualización: ${updated}.`);
  if (properties.length) {
    pdf.heading('Propiedades disponibles en la zona');
    pdf.table(['Propiedad', 'Superficie', 'Precio'], properties.map((p) => [
      `${TIPOS[p.tipo]} en ${OPERACIONES[p.operacion].toLowerCase()}, ${p.direccion}`, p.m2 ? `${formatNumber(p.m2)} m²` : 'Consultar', formatPrice(p),
    ]), [0.5, 0.2, 0.3]);
  }
  pdf.text(ZONE_DISCLAIMER);
  return pdf.finish();
}
