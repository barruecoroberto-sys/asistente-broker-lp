import { fail, json, pathId, safely, withUser } from '../../src/http.js';
import { deletePhotos, ownsPhotos } from '../../src/photos.js';
import { validateProperty } from '../../src/property.js';

const notFound = () => fail(404, 'no-existe', 'Esa propiedad ya no existe.');

export default safely((request) => withUser(request, async ({ userId, db }) => {
  const { method } = request;
  const properties = db.collection('users').doc(userId).collection('properties');
  const id = pathId(request);

  if (method === 'GET' && !id) {
    const { docs } = await properties.get();
    docs.sort((a, b) => b.createTime.toMillis() - a.createTime.toMillis());
    return json(200, { properties: docs.map((doc) => ({ ...doc.data(), id: doc.id })) });
  }
  if ((method === 'POST') !== !id || method === 'GET') return notFound();
  if (id && !/^[A-Za-z0-9]{20}$/.test(id)) return notFound();

  const doc = id ? properties.doc(id) : properties.doc();
  const current = id ? await doc.get() : null;
  if (id && !current.exists) return notFound();
  const oldPhotos = current?.data().fotos ?? [];

  if (method === 'DELETE') {
    await doc.delete();
    await deletePhotos(oldPhotos);
    return json(200, {});
  }

  const { property, errors } = validateProperty(await request.json().catch(() => null));
  if (errors) return fail(400, 'datos', 'Revisá los datos marcados.', errors);
  // Sin esto se podría anotar una foto de otro broker y después borrarla.
  if (!await ownsPhotos(userId, property.fotos.filter((photo) => !oldPhotos.includes(photo)))) {
    return fail(400, 'datos', 'Revisá los datos marcados.', { fotos: 'Una de las fotos ya no está. Quitala y subila de nuevo.' });
  }

  await doc.set(property, { merge: true });
  await deletePhotos(oldPhotos.filter((photo) => !property.fotos.includes(photo)));
  return json(id ? 200 : 201, { property: { ...property, id: doc.id } });
}));

export const config = {
  path: ['/api/properties', '/api/properties/:id'],
  method: ['GET', 'POST', 'PUT', 'DELETE'],
};
