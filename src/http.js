import { authenticate, parseAllowedEmails } from './auth.js';
import { getFirebase, requireEnv } from './firebase.js';

export const json = (status, body) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
export const fail = (status, code, message, errors) => json(status, { code, message, errors });

// Lo que viene después de /api/<recurso>/ en la dirección, o undefined.
export const pathId = (request) => new URL(request.url).pathname.split('/')[3] || undefined;

export function safely(handle) {
  return async (request) => {
    try {
      return await handle(request);
    } catch (error) {
      console.error(error);
      return fail(500, 'error', 'Algo falló de nuestro lado. Probá de nuevo.');
    }
  };
}

export async function withUser(request, handle) {
  const { auth, db } = getFirebase();
  const { userId, denied } = await authenticate(request, auth, parseAllowedEmails(requireEnv('ALLOWED_EMAILS')));
  if (denied) return fail(denied.status, denied.code, denied.message);
  return handle({ userId, db });
}
