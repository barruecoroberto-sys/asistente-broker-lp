import { requireEnv } from '../../src/firebase.js';

// Datos públicos que el navegador necesita para iniciar sesión con Firebase.
export default async () => Response.json({
  firebase: {
    projectId: requireEnv('FIREBASE_PROJECT_ID'),
    apiKey: requireEnv('FIREBASE_API_KEY'),
    authDomain: requireEnv('FIREBASE_AUTH_DOMAIN'),
  },
  // Solo existe en la prueba local con Firebase simulado.
  authEmulator: process.env.FIREBASE_AUTH_EMULATOR_HOST ?? null,
}, { headers: { 'Cache-Control': 'no-store' } });

export const config = { path: '/api/config', method: 'GET' };
