const express = require('express');
const { pool } = require('./db');
const servidores = require('./servidores');
const { registro, medir } = require('./metrics');

const STATUS_VALIDOS = ['ativo', 'inativo', 'manutencao'];

function validar(body) {
  const erros = [];
  for (const campo of ['nome', 'ip', 'sistema', 'responsavel']) {
    if (typeof body[campo] !== 'string' || body[campo].trim() === '') {
      erros.push(`${campo} e obrigatorio`);
    }
  }
  if (body.status !== undefined && !STATUS_VALIDOS.includes(body.status)) {
    erros.push(`status deve ser um de: ${STATUS_VALIDOS.join(', ')}`);
  }
  return erros;
}

function dados(body) {
  return {
    nome: body.nome.trim(),
    ip: body.ip.trim(),
    sistema: body.sistema.trim(),
    status: body.status || 'ativo',
    responsavel: body.responsavel.trim(),
  };
}

const app = express();
app.use(express.json());
app.use(medir);

app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', banco: 'ok' });
  } catch (err) {
    res.status(503).json({ status: 'erro', banco: 'indisponivel' });
  }
});

app.get('/api/metrics', async (req, res) => {
  res.set('Content-Type', registro.contentType);
  res.send(await registro.metrics());
});

const rotas = express.Router();

rotas.get('/', async (req, res) => {
  res.json(await servidores.listar());
});

rotas.get('/:id', async (req, res) => {
  const servidor = await servidores.buscar(req.params.id);
  if (!servidor) return res.status(404).json({ erro: 'servidor nao encontrado' });
  res.json(servidor);
});

rotas.post('/', async (req, res) => {
  const erros = validar(req.body);
  if (erros.length) return res.status(400).json({ erros });
  res.status(201).json(await servidores.criar(dados(req.body)));
});

rotas.put('/:id', async (req, res) => {
  const erros = validar(req.body);
  if (erros.length) return res.status(400).json({ erros });
  const servidor = await servidores.atualizar(req.params.id, dados(req.body));
  if (!servidor) return res.status(404).json({ erro: 'servidor nao encontrado' });
  res.json(servidor);
});

rotas.delete('/:id', async (req, res) => {
  const removido = await servidores.remover(req.params.id);
  if (!removido) return res.status(404).json({ erro: 'servidor nao encontrado' });
  res.status(204).end();
});

rotas.param('id', (req, res, next, id) => {
  if (!/^\d+$/.test(id)) return res.status(400).json({ erro: 'id invalido' });
  next();
});

app.use('/api/servidores', rotas);

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ erro: 'erro interno' });
});

module.exports = app;
