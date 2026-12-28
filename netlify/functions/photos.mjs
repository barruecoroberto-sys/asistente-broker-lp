import { fail, json, pathId, safely, withUser } from '../../src/http.js';
import { MAX_PHOTO_BYTES, isJpeg, readPhoto, savePhoto } from '../../src/photos.js';
import { PHOTO_ID } from '../../src/property.js';

export default safely(async (request) => {
  const id = pathId(request);

  // Sin sesión a propósito: la ve quien tenga el enlace, que no se puede adivinar.
  if (request.method === 'GET') {
    const photo = PHOTO_ID.test(id) ? await readPhoto(id) : null;
    if (!photo) return fail(404, 'no-existe', 'Esa foto no existe.');
    return new Response(photo, {
      headers: {
        'Content-Type': 'image/jpeg',
        'Cache-Control': 'public, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
      },
    });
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
