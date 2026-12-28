import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

export function requireEnv(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Falta la variable de entorno ${name}`);
  return value;
}

// El archivo JSON que da Firebase, pegado entero. No existe en la prueba local.
function serviceAccount() {
  const value = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!value) return null;
  try {
    return JSON.parse(value);
  } catch {
    // Sin el error original: puede citar parte de la clave.
    throw new Error('FIREBASE_SERVICE_ACCOUNT no es el archivo JSON completo.');
  }
}

export const getProjectId = () => serviceAccount()?.project_id ?? requireEnv('FIREBASE_PROJECT_ID');

// Se conecta en el primer pedido y se reusa mientras la función siga viva.
export function getFirebase() {
  if (!getApps().length) {
    const simulated = process.env.FIREBASE_AUTH_EMULATOR_HOST && process.env.FIRESTORE_EMULATOR_HOST;
    initializeApp(simulated
      ? { projectId: getProjectId() }
      : { projectId: getProjectId(), credential: cert(serviceAccount() ?? requireEnv('FIREBASE_SERVICE_ACCOUNT')) });
  }
  return { auth: getAuth(), db: getFirestore() };
}
