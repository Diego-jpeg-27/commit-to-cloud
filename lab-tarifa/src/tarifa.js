// Tarifa telefônica por faixa de horário e tipo de dia.
const DIAS_UTEIS = ['seg', 'ter', 'qua', 'qui', 'sex'];

function faixa(hora) {
  if (!/^\d{2}:\d{2}$/.test(hora)) throw new Error('hora invalida');
  const [h, m] = hora.split(':').map(Number);
  if (h > 23 || m > 59) throw new Error('hora invalida');

  if (h < 6) return 'F1';
  if (h < 18) return 'F2';
  return 'F3';
}

function tarifa(hora, dia, feriado = false) {
  const util = DIAS_UTEIS.includes(dia) && !feriado;
  let centavos = util ? 5 : 4;

  const f = faixa(hora);
  if (f === 'F1') centavos -= 1;
  else if (f === 'F2') centavos += 1;

  return centavos / 100;
}

module.exports = { tarifa, faixa };
