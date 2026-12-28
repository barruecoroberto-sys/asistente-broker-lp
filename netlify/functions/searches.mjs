import { crud, exists } from '../../src/crud.js';
import { validateSearch } from '../../src/records.js';

export default crud('searches', {
  validate: validateSearch,
  async check({ contactId, propiedades }, user) {
    if (!await exists(user, 'contacts', contactId)) return { contactId: 'Ese contacto ya no existe.' };
    const found = await Promise.all(propiedades.map((id) => exists(user, 'properties', id)));
    return found.every(Boolean) ? null : { propiedades: 'Una de las propiedades ya no existe.' };
  },
});

export const config = { path: ['/api/searches', '/api/searches/:id'], method: ['GET', 'POST', 'DELETE'] };
