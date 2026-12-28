import { crud } from '../../src/crud.js';
import { validateContact } from '../../src/records.js';

export default crud('contacts', { validate: validateContact });

export const config = { path: ['/api/contacts', '/api/contacts/:id'], method: ['GET', 'POST', 'PUT', 'DELETE'] };
