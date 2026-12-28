import { crud } from '../../src/crud.js';
import { pdfResponse } from '../../src/pdf.js';
import { validateZone, zoneSlug } from '../../src/records.js';
import { zoneReportPdf } from '../../src/reports.js';
import { fail } from '../../src/http.js';

export default crud('zonePrices', {
  validate: validateZone,
  idFrom: ({ zona }) => zoneSlug(zona),
  // GET /api/zones/{zona}: el informe del mes en PDF.
  async view({ user, doc }) {
    const [profile, properties] = await Promise.all([user.get(), user.collection('properties').where('estado', '==', 'disponible').get()]);
    if (!profile.exists) return fail(400, 'sin-perfil', 'Primero completá tu perfil.');
    const inZone = properties.docs.map((item) => item.data()).filter(({ barrio }) => zoneSlug(barrio) === doc.id);
    return pdfResponse(await zoneReportPdf(profile.data(), doc.data(), inZone, doc.updateTime.toDate()), `informe-zona-${doc.id}`);
  },
});

export const config = { path: ['/api/zones', '/api/zones/:id'], method: ['GET', 'POST', 'DELETE'] };
