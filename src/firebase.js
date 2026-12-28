import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

export function requireEnv(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Falta la variable de entorno ${name}`);
  return value;
}

// Se conecta en el primer pedido y se reusa mientras la función siga viva.
export function getFirebase() {
  if (!getApps().length) {
    const projectId = requireEnv('FIREBASE_PROJECT_ID');
    const simulated = process.env.FIREBASE_AUTH_EMULATOR_HOST && process.env.FIRESTORE_EMULATOR_HOST;
    initializeApp(simulated ? { projectId } : {
      projectId,
      credential: cert({
        projectId,
        clientEmail: requireEnv('FIREBASE_CLIENT_EMAIL'),
        // Al copiarla del JSON, los saltos de línea quedan escritos como \n.
        privateKey: requireEnv('FIREBASE_PRIVATE_KEY').replace(/\\n/g, '\n'),
      }),
    });
  }
  return { auth: getAuth(), db: getFirestore() };
}
