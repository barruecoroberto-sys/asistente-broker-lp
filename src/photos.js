import { randomUUID } from 'node:crypto';
import { getStore } from '@netlify/blobs';

export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
const store = () => getStore('fotos');

export const isJpeg = (bytes) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;

// El dueño queda anotado en la foto, no en su dirección, que es pública.
export async function savePhoto(userId, bytes) {
  const id = randomUUID();
  await store().set(id, new Blob([bytes]), { metadata: { userId } });
  return id;
}

// { data, metadata: { userId } }, o null si no existe.
export const readPhoto = (id) => store().getWithMetadata(id, { type: 'arrayBuffer' });

// Se ve sin sesión si está en alguna propiedad del broker que no esté pausada.
export async function isPublicPhoto(db, userId, id) {
  const { docs } = await db.collection('users').doc(userId).collection('properties')
    .where('fotos', 'array-contains', id).select('estado').get();
  return docs.some((doc) => doc.data().estado !== 'pausada');
}

export async function ownsPhotos(userId, ids) {
  const found = await Promise.all(ids.map((id) => store().getMetadata(id)));
  return found.every((entry) => entry?.metadata.userId === userId);
}

// Si una no se puede borrar queda suelta, pero lo que pidió el broker ya se guardó.
export async function deletePhotos(ids) {
  const results = await Promise.allSettled(ids.map((id) => store().delete(id)));
  for (const { reason } of results) if (reason) console.error('Foto sin borrar:', reason);
}
