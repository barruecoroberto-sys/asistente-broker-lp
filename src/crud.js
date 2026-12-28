import { fail, json, pathId, safely, withUser } from './http.js';

const notFound = () => fail(404, 'no-existe', 'Eso ya no existe.');

// Lista, crea, cambia y borra lo de un broker en users/{userId}/{name}.
// idFrom: si está, el id sale de los datos y crear de nuevo lo reemplaza.
// check: revisa contra lo ya guardado. view: responde GET con un id.
export function crud(name, { validate, idFrom, check, view }) {
  return safely((request) => withUser(request, async ({ userId, db }) => {
    const user = db.collection('users').doc(userId);
    const collection = user.collection(name);
    const id = pathId(request);
    const { method } = request;

    if (method === 'GET' && !id) {
      const { docs } = await collection.get();
      docs.sort((a, b) => b.createTime.toMillis() - a.createTime.toMillis());
      return json(200, { items: docs.map((doc) => ({ ...doc.data(), id: doc.id })) });
    }
    if ((method === 'POST') !== !id) return notFound();
    if (id && !/^[A-Za-z0-9-]{1,80}$/.test(id)) return notFound();

    if (id) {
      const current = await collection.doc(id).get();
      if (!current.exists) return notFound();
      if (method === 'GET') return view ? view({ user, doc: current }) : notFound();
      if (method === 'DELETE') {
        await collection.doc(id).delete();
        return json(200, {});
      }
    }

    const { data, errors } = validate(await request.json().catch(() => null));
    const problems = errors ?? await check?.(data, user);
    if (problems) return fail(400, 'datos', 'Revisá los datos marcados.', problems);
    const doc = id ? collection.doc(id) : idFrom ? collection.doc(idFrom(data)) : collection.doc();
    await doc.set(data);
    return json(id ? 200 : 201, { item: { ...data, id: doc.id } });
  }));
}

export const exists = async (user, name, id) => (await user.collection(name).doc(id).get()).exists;
