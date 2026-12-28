export function parseAllowedEmails(value) {
  return new Set(
    String(value ?? '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean),
  );
}

const deny = (status, code, message) => ({ denied: { status, code, message } });

// El userId sale siempre del token verificado, nunca de lo que manda el navegador.
export async function authenticate(request, auth, allowedEmails) {
  const token = /^Bearer (.+)$/.exec(request.headers.get('authorization') ?? '')?.[1];
  if (!token) return deny(401, 'sin-sesion', 'Tenés que entrar.');

  let user;
  try {
    user = await auth.verifyIdToken(token);
  } catch (error) {
    console.info('Token rechazado:', error.code);
    return deny(401, 'sin-sesion', 'Tu sesión venció. Volvé a entrar.');
  }

  if (!allowedEmails.has(user.email?.toLowerCase())) {
    return deny(403, 'no-autorizado', 'Este mail no está autorizado para usar la app.');
  }
  // Sin esto, cualquiera podría registrarse con un mail autorizado que no es suyo.
  if (!user.email_verified) return deny(403, 'mail-sin-confirmar', 'Falta confirmar tu mail.');
  return { userId: user.uid };
}
