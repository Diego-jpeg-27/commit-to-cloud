const app = require('./app');
const { criarTabela } = require('./db');

const porta = Number(process.env.PORT || 3000);

async function iniciar() {
  for (let tentativa = 1; tentativa <= 10; tentativa++) {
    try {
      await criarTabela();
      break;
    } catch (err) {
      if (tentativa === 10) throw err;
      console.log(`banco ainda nao respondeu, tentativa ${tentativa}/10`);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
  app.listen(porta, () => console.log(`api rodando na porta ${porta}`));
}

iniciar().catch((err) => {
  console.error('nao foi possivel iniciar a api:', err.message);
  process.exit(1);
});
