# SPEC: Asistente para Broker Inmobiliario — La Plata

## Qué es
**Broker-app**: app web para celular que se les vende a brokers inmobiliarios de La Plata para que la usen ellos. Cada broker carga propiedades y clientes y saca páginas, textos e informes con su marca para mandar por WhatsApp. El broker revisa y manda él; nada sale solo. Cada uno ve solo lo suyo.

## Stack
- Hosting: Netlify.
- Backend: funciones serverless de Netlify en Node.js.
- DB: Firestore, por usuario (`users/{userId}/...`).
- Auth: Firebase Authentication (Google + mail y contraseña).
- Fotos: Netlify Blobs.
- Claves: variables de entorno de Netlify. Nunca en código.

## Features
Orden: F1 → F2 → F3 → F5 → F4 → F6 → F7 → F8 → F9. Una por sesión (F3 a F9 se hicieron juntas a pedido del usuario).

- **F1. Entrar y perfil** (programada; falta probarla desde el celu): entra con Google o mail; carga nombre, logo, colores, WhatsApp y zonas.
  - Aceptación: entra desde el celu, guarda su perfil y al volver a entrar lo ve igual.
  - Definido: logo achicado dentro del perfil; solo entran mails autorizados; "Olvidé mi contraseña"; dos colores; zonas en texto libre; obligatorios nombre y WhatsApp; sin matrícula, porque no todos los brokers tienen.
- **F2. Propiedades** (programada; falta probarla desde el celu): ficha (dirección, barrio, tipo, operación, precio, m², ambientes, dormitorios, baños, descripción, fotos, estado).
  - Aceptación: desde el celu carga una propiedad con fotos, la edita, sale, vuelve a entrar y la ve igual.
  - Definido: precio en USD o pesos; hasta 15 fotos, la primera es la portada; una foto la ve quien tenga su enlace; obligatorios dirección, barrio, tipo, operación y precio.
  - Tipo: casa, departamento, PH, terreno, local, oficina, otro. Operación: venta, alquiler. Estado: disponible, reservada, cerrada, pausada.
- **F3. Página pública** (programada; falta probarla desde el celu) de la propiedad con botón wa.me.
  - Definido: dirección `/p/{broker}/{propiedad}`, con la marca del broker; una propiedad pausada no se ve; reservada o cerrada se ve con ese cartel.
- **F5. Contactos** (programada; falta probarla desde el celu): compradores y dueños, notas, último contacto.
- **F4. Página de búsqueda** para un comprador (contacto de F5 + 3 a 8 propiedades) (programada; falta probarla desde el celu).
  - Definido: dirección `/b/{broker}/{busqueda}`; muestra solo el nombre de pila; se eligen propiedades disponibles.
- **F6. Borradores** (programada; falta probarla desde el celu) de avisos para portales y de mensajes; el broker copia.
  - Definido: se arman con plantillas y los datos cargados, sin IA.
- **F7. Calculadora "¿Cuánto vale tu casa?"** con rangos cargados a mano; el contacto va a F5 (programada; falta probarla desde el celu).
  - Definido: dirección `/valor/{broker}`; rangos en USD por m² por zona y tipo; si el WhatsApp ya estaba, suma la nota al mismo contacto.
- **F8. Informe semanal** PDF para el dueño (programada; falta probarla desde el celu).
  - Definido: el broker carga a mano consultas, visitas, comentarios y próximos pasos.
- **F9. Informe de zona** mensual PDF, "precios publicados, no es una tasación" (programada; falta probarla desde el celu).
  - Definido: usa los rangos de F7 y las propiedades disponibles del broker en la zona.

### Extra pedido por el usuario
- **Instalable desde Chrome** (programada; falta probarla desde el celu): el broker la agrega a la pantalla de inicio. Sin Play Store ni App Store, y sin uso sin conexión.

## Modelo de datos
```
users/{userId}: nombre, logo, colores, whatsapp, zonas
users/{userId}/properties/{propertyId}: direccion, barrio, tipo, operacion, precio, moneda, m2, ambientes, dormitorios, banos, descripcion, fotos, estado
users/{userId}/contacts/{contactId}: nombre, tipo, whatsapp, notas, ultimoContacto
users/{userId}/searches/{searchId}: contactId, propiedades
users/{userId}/zonePrices/{zona}: zona, precios
users/{userId}/ownerReports/{reportId}: propertyId, contactId, desde, hasta, consultas, visitas, comentarios, proximosPasos
```

## Qué NO hacer
- Facturación, contratos, firma digital.
- WhatsApp Business API (usar wa.me).
- Scraping de portales.
- IA que responda sola.
