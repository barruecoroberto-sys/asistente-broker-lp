// Cómo se escriben precios y datos de una propiedad en todos lados.
import { OPERACIONES, TIPOS } from './property.js';

export const formatNumber = (value) => value.toLocaleString('es-AR');
export const formatPrice = ({ precio, moneda }) => `${moneda === 'USD' ? 'USD' : '$'} ${formatNumber(precio)}`;
export const formatDate = (value) => value.split('-').reverse().join('/');
export const headline = ({ tipo, operacion, barrio }) => `${tipo === 'otro' ? 'Propiedad' : TIPOS[tipo]} en ${OPERACIONES[operacion].toLowerCase()} en ${barrio}`;

const count = (value, one, many) => (value ? `${formatNumber(value)} ${value === 1 ? one : many}` : null);
export const details = ({ m2, ambientes, dormitorios, banos }) => [
  count(m2, 'm²', 'm²'), count(ambientes, 'ambiente', 'ambientes'),
  count(dormitorios, 'dormitorio', 'dormitorios'), count(banos, 'baño', 'baños'),
].filter(Boolean);
