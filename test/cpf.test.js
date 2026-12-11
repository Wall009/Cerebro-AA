require('./helpers');
const test = require('node:test'); const assert = require('node:assert');
const { validarCpf, cifrarCpf, decifrarCpf, hashCpf, mascararCpf } = require('../src/cpf');
test('valida CPFs', () => {
  assert.ok(validarCpf('529.982.247-25')); assert.ok(validarCpf('11144477735'));
  assert.ok(!validarCpf('111.111.111-11')); assert.ok(!validarCpf('52998224726')); assert.ok(!validarCpf('123'));
});
test('cifra e decifra, hash estável, máscara', () => {
  assert.equal(decifrarCpf(cifrarCpf('529.982.247-25')), '52998224725');
  assert.equal(hashCpf('529.982.247-25'), hashCpf('52998224725'));
  assert.notEqual(cifrarCpf('52998224725'), cifrarCpf('52998224725'));
  assert.equal(mascararCpf('52998224725'), '***.982.247-**');
});
