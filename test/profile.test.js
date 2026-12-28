import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_LOGO_CHARS, normalizeWhatsapp, validateProfile } from '../src/profile.js';

const valid = {
  nombre: ' Broker Demo ',
  matricula: '1234',
  whatsapp: '221 555-1234',
  logo: 'data:image/png;base64,iVBORw0KGgo=',
  colores: { principal: '#112233', secundario: '#AABBCC' },
  zonas: ['City Bell', ' Gonnet ', '', 'City Bell'],
};

test('WhatsApp: distintas formas de escribirlo dan el formato de wa.me', () => {
  for (const value of ['221 555-1234', '0221 15 555-1234', '221 15 5551234', '+54 9 221 555 1234',
    '54 221 5551234', '+54 221 15 555 1234', '0054 9 221 5551234', '5492215551234']) {
    assert.equal(normalizeWhatsapp(value), '5492215551234', value);
  }
  assert.equal(normalizeWhatsapp('011 15 5555-1234'), '5491155551234');
  assert.equal(normalizeWhatsapp('02221 15 45-1234'), '5492221451234');
});

test('WhatsApp: rechaza lo que no es un celular argentino', () => {
  for (const value of ['', null, '555-1234', '+1 212 555 1234', '221555123456789', 'hola']) {
    assert.equal(normalizeWhatsapp(value), null, String(value));
  }
});

test('perfil válido: limpia textos y guarda solo los campos del SPEC', () => {
  const { profile, errors } = validateProfile({ ...valid, admin: true });
  assert.equal(errors, undefined);
  assert.deepEqual(profile, {
    ...valid, nombre: 'Broker Demo', whatsapp: '5492215551234', zonas: ['City Bell', 'Gonnet'],
  });
});

test('nombre, matrícula y WhatsApp son obligatorios; logo y zonas no', () => {
  assert.deepEqual(Object.keys(validateProfile({ colores: valid.colores }).errors), ['nombre', 'matricula', 'whatsapp']);
  assert.ok(validateProfile({ ...valid, logo: '', zonas: [] }).profile);
});

test('rechaza logos, colores y zonas inválidos', () => {
  assert.ok(validateProfile({ ...valid, logo: 'data:image/svg+xml;base64,AAAA' }).errors.logo);
  assert.ok(validateProfile({ ...valid, logo: `data:image/png;base64,${'A'.repeat(MAX_LOGO_CHARS)}` }).errors.logo);
  assert.ok(validateProfile({ ...valid, colores: { principal: 'red', secundario: '#ffffff' } }).errors.colores);
  assert.ok(validateProfile({ ...valid, zonas: 'City Bell' }).errors.zonas);
  assert.ok(validateProfile(null).errors.nombre);
});
