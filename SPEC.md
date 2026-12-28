# SPEC: Asistente para Broker Inmobiliario — La Plata

## Qué es
App web para celular que se les vende a brokers inmobiliarios de La Plata para que la usen ellos. Cada broker carga propiedades y clientes y saca páginas, textos e informes con su marca para mandar por WhatsApp. El broker revisa y manda él; nada sale solo. Cada uno ve solo lo suyo.

## Stack
- Hosting: Netlify.
- Backend: funciones serverless de Netlify en Node.js.
- DB: Firestore, por usuario (`users/{userId}/...`).
- Auth: Firebase Authentication (Google + mail y contraseña).
- Fotos: Netlify Blobs.
- Claves: variables de entorno de Netlify. Nunca en código.

## Features
Orden: F1 → F2 → F3 → F5 → F4 → F6 → F7 → F8 → F9. Una por sesión.

- **F1. Entrar y perfil** (programada; falta probarla desde el celu): entra con Google o mail; carga nombre, matrícula, logo, colores, WhatsApp y zonas.
  - Aceptación: entra desde el celu, guarda su perfil y al volver a entrar lo ve igual.
  - Definido: logo achicado dentro del perfil; solo entran mails autorizados; "Olvidé mi contraseña"; dos colores; zonas en texto libre; obligatorios nombre, matrícula y WhatsApp.
- **F2. Propiedades** (programada; falta probarla desde el celu): ficha (dirección, barrio, tipo, operación, precio, m², ambientes, dormitorios, baños, descripción, fotos, estado).
  - Aceptación: desde el celu carga una propiedad con fotos, la edita, sale, vuelve a entrar y la ve igual.
  - Definido: precio en USD o pesos; hasta 15 fotos, la primera es la portada; una foto la ve quien tenga su enlace; obligatorios dirección, barrio, tipo, operación y precio.
  - Tipo: casa, departamento, PH, terreno, local, oficina, otro. Operación: venta, alquiler. Estado: disponible, reservada, cerrada, pausada.
- **F3. Página pública** de la propiedad con botón wa.me.
- **F5. Contactos**: compradores y dueños, notas, último contacto.
- **F4. Página de búsqueda** para un comprador (contacto de F5 + 3 a 8 propiedades).
- **F6. Borradores** de avisos para portales y de mensajes; el broker copia.
- **F7. Calculadora "¿Cuánto vale tu casa?"** con rangos cargados a mano; el contacto va a F5.
- **F8. Informe semanal** PDF para el dueño.
- **F9. Informe de zona** mensual PDF, "precios publicados, no es una tasación".

## Modelo de datos
```
users/{userId}: nombre, matricula, logo, colores, whatsapp, zonas
users/{userId}/properties/{propertyId}: direccion, barrio, tipo, operacion, precio, moneda, m2, ambientes, dormitorios, banos, descripcion, fotos, estado
users/{userId}/contacts/{contactId}
users/{userId}/searches/{searchId}
users/{userId}/zonePrices/{zona}
users/{userId}/ownerReports/{reportId}
```

## Qué NO hacer
- Facturación, contratos, firma digital.
- WhatsApp Business API (usar wa.me).
- Scraping de portales.
- IA que responda sola.
