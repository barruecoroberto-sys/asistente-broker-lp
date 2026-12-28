import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseNumber, validateProperty } from '../src/property.js';

const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const valid = {
  direccion: ' Calle 10 n.º 1234 ', barrio: 'City Bell', tipo: 'casa', operacion: 'venta', estado: 'disponible',
  precio: '120.000', moneda: 'USD', m2: '85,5', ambientes: '4', dormitorios: '', banos: 0, descripcion: '', fotos: [id(1), id(1), id(2)],
};

test('entiende números escritos a la argentina', () => {
  for (const [value, expected] of [['120.000', 120000], ['1.250.000', 1250000], ['120000', 120000], ['85,5', 85.5], ['85.5', 85.5], ['1.200,5', 1200.5], [7, 7]]) {
    assert.equal(parseNumber(value), expected, value);
  }
  for (const value of ['', 'mil', '-5', '1.20.000', '1e5', null]) assert.ok(Number.isNaN(parseNumber(value)), String(value));
});

test('propiedad válida: limpia, convierte números y descarta campos ajenos', () => {
  assert.deepEqual(validateProperty({ ...valid, userId: 'otro' }).property, {
    ...valid, direccion: 'Calle 10 n.º 1234', precio: 120000, m2: 85.5, ambientes: 4, dormitorios: null, fotos: [id(1), id(2)],
  });
});

test('pide solo lo obligatorio', () => {
  assert.deepEqual(Object.keys(validateProperty({ estado: 'disponible' }).errors), ['direccion', 'barrio', 'tipo', 'operacion', 'precio']);
  assert.ok(validateProperty(null).errors);
});

test('rechaza opciones, números y fotos inválidos', () => {
  for (const [field, value] of [['tipo', 'castillo'], ['tipo', 'constructor'], ['operacion', 'permuta'], ['estado', ''], ['precio', '0'],
    ['precio', '100,5'], ['m2', 'mucho'], ['ambientes', '2,5'], ['banos', -1], ['fotos', ['../x']], ['fotos', 'x'],
    ['fotos', Array.from({ length: 16 }, (_, n) => id(n))]]) {
    assert.ok(validateProperty({ ...valid, [field]: value }).errors?.[field], `${field}: ${value}`);
  }
  assert.ok(validateProperty({ ...valid, moneda: 'EUR' }).errors.precio);
});
