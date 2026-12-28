import { crud, exists } from '../../src/crud.js';
import { fail } from '../../src/http.js';
import { pdfResponse } from '../../src/pdf.js';
import { validateReport } from '../../src/records.js';
import { ownerReportPdf } from '../../src/reports.js';

export default crud('ownerReports', {
  validate: validateReport,
  async check({ propertyId, contactId }, user) {
    if (!await exists(user, 'properties', propertyId)) return { propertyId: 'Esa propiedad ya no existe.' };
    if (contactId && !await exists(user, 'contacts', contactId)) return { contactId: 'Ese contacto ya no existe.' };
    return null;
  },
  // GET /api/reports/{id}: el informe en PDF.
  async view({ user, doc }) {
    const report = doc.data();
    const [profile, property, owner] = await Promise.all([
      user.get(), user.collection('properties').doc(report.propertyId).get(),
      report.contactId ? user.collection('contacts').doc(report.contactId).get() : null,
    ]);
    if (!profile.exists) return fail(400, 'sin-perfil', 'Primero completá tu perfil.');
    if (!property.exists) return fail(404, 'no-existe', 'Esa propiedad ya no existe.');
    return pdfResponse(await ownerReportPdf(profile.data(), property.data(), owner?.data(), report), `informe-semanal-${report.hasta}`);
  },
});

export const config = { path: ['/api/reports', '/api/reports/:id'], method: ['GET', 'POST', 'DELETE'] };
