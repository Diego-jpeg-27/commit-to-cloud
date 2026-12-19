const { tarifa } = require('../src/tarifa');

// Só um caso de teste. Rode a cobertura e veja o que ficou de fora.
test('ligacao em dia util, no meio da tarde', () => {
  expect(tarifa('10:00', 'seg')).toBe(0.06);
});
