// Borradores armados con los datos cargados. El broker los revisa, copia y manda.
import { details, formatPrice, headline } from './format.js';

const paragraphs = (...parts) => parts.filter(Boolean).join('\n\n');

export function portalAd(property, profile) {
  return paragraphs(
    headline(property).toUpperCase(),
    `${formatPrice(property)}\n${property.direccion}, ${property.barrio}`,
    details(property).join(' | '),
    property.descripcion,
    `${profile.nombre}\nMatrícula ${profile.matricula}\nWhatsApp +${profile.whatsapp}`,
  );
}

export function buyerMessage(property, profile, url) {
  return paragraphs(
    `Hola, soy ${profile.nombre}. Te paso esta propiedad:`,
    [`*${headline(property)}*`, property.direccion, details(property).join(', '), formatPrice(property)].filter(Boolean).join('\n'),
    `Fotos y detalles: ${url}`,
    '¿Querés que coordinemos una visita?',
  );
}

export function visitFollowUp(property, profile) {
  return paragraphs(
    `Hola, soy ${profile.nombre}. Gracias por visitar ${property.direccion}.`,
    '¿Qué te pareció? Si te quedó alguna duda o querés verla de nuevo, decime y lo coordinamos.',
  );
}
