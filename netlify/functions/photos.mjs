import { getFirebase } from '../../src/firebase.js';
import { fail, json, pathId, safely, withUser } from '../../src/http.js';
import { MAX_PHOTO_BYTES, isJpeg, isPublicPhoto, readPhoto, savePhoto } from '../../src/photos.js';
import { PHOTO_ID } from '../../src/property.js';

const missing = () => fail(404, 'no-existe', 'Esa foto no existe.');
// "private": la guarda el celu de quien la vio, nunca la red de Netlify.
const photoResponse = (photo, cache) => new Response(photo.data, {
  headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': cache, 'X-Content-Type-Options': 'nosniff' },
});

export default safely(async (request) => {
  const id = pathId(request);

  // Sin sesión a propósito: la ve el cliente que tenga el enlace, que no se
  // puede adivinar. Si la propiedad está pausada, la ve solo su broker.
  if (request.method === 'GET') {
    const photo = PHOTO_ID.test(id) ? await readPhoto(id) : null;
    if (!photo) return missing();
    const owner = photo.metadata.userId;
    if (await isPublicPhoto(getFirebase().db, owner, id)) return photoResponse(photo, 'private, max-age=3600');
    if (!request.headers.has('authorization')) return missing();
    return withUser(request, ({ userId }) => (userId === owner ? photoResponse(photo, 'no-store') : missing()));
  }

  if (id) return fail(404, 'no-existe', 'Esa dirección no existe.');
  return withUser(request, async ({ userId }) => {
    const bytes = new Uint8Array(await request.arrayBuffer());
    if (!isJpeg(bytes) || bytes.length > MAX_PHOTO_BYTES) {
      return fail(400, 'datos', 'No pudimos usar esa foto. Probá con otra.');
    }
    return json(201, { id: await savePhoto(userId, bytes) });
  });
});

export const config = { path: ['/api/photos', '/api/photos/:id'], method: ['GET', 'POST'] };
