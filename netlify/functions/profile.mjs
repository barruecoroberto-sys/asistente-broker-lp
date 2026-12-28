import { authenticate, parseAllowedEmails } from '../../src/auth.js';
import { getFirebase, requireEnv } from '../../src/firebase.js';
import { validateProfile } from '../../src/profile.js';

const json = (status, body) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

async function handle(request) {
  const { auth, db } = getFirebase();
  const { userId, denied } = await authenticate(request, auth, parseAllowedEmails(requireEnv('ALLOWED_EMAILS')));
  if (denied) return json(denied.status, { code: denied.code, message: denied.message });

  const doc = db.collection('users').doc(userId);
  if (request.method === 'GET') {
    const snapshot = await doc.get();
    return json(200, { profile: snapshot.exists ? snapshot.data() : null });
  }

  const { profile, errors } = validateProfile(await request.json().catch(() => null));
  if (errors) return json(400, { code: 'datos', message: 'Revisá los datos marcados.', errors });
  await doc.set(profile, { merge: true });
  return json(200, { profile });
}

export default async (request) => {
  try {
    return await handle(request);
  } catch (error) {
    console.error(error);
    return json(500, { code: 'error', message: 'Algo falló de nuestro lado. Probá de nuevo.' });
  }
};

export const config = { path: '/api/profile', method: ['GET', 'PUT'] };
