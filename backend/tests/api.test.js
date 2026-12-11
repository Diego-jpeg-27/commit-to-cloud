jest.mock('../src/db', () => ({ pool: { query: jest.fn() }, criarTabela: jest.fn() }));
jest.mock('../src/servidores');

const request = require('supertest');
const app = require('../src/app');
const { pool } = require('../src/db');
const servidores = require('../src/servidores');

const exemplo = {
  nome: 'web-01',
  ip: '10.0.0.10',
  sistema: 'Ubuntu 24.04',
  status: 'ativo',
  responsavel: 'Diego',
};

beforeEach(() => jest.resetAllMocks());

describe('GET /api/health', () => {
  test('responde 200 quando o banco esta no ar', async () => {
    pool.query.mockResolvedValue({ rows: [] });
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  test('responde 503 quando o banco cai', async () => {
    pool.query.mockRejectedValue(new Error('conexao recusada'));
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(503);
  });
});

describe('GET /api/metrics', () => {
  test('expoe metricas no formato do Prometheus', async () => {
    const res = await request(app).get('/api/metrics');
    expect(res.status).toBe(200);
    expect(res.text).toContain('http_requests_total');
  });
});

describe('/api/servidores', () => {
  test('lista os servidores', async () => {
    servidores.listar.mockResolvedValue([{ id: 1, ...exemplo }]);
    const res = await request(app).get('/api/servidores');
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
  });

  test('busca por id', async () => {
    servidores.buscar.mockResolvedValue({ id: 1, ...exemplo });
    const res = await request(app).get('/api/servidores/1');
    expect(res.status).toBe(200);
    expect(res.body.nome).toBe('web-01');
  });

  test('retorna 404 para id inexistente', async () => {
    servidores.buscar.mockResolvedValue(undefined);
    const res = await request(app).get('/api/servidores/99');
    expect(res.status).toBe(404);
  });

  test('rejeita id que nao e numero', async () => {
    const res = await request(app).get('/api/servidores/abc');
    expect(res.status).toBe(400);
  });

  test('cria um servidor', async () => {
    servidores.criar.mockResolvedValue({ id: 1, ...exemplo });
    const res = await request(app).post('/api/servidores').send(exemplo);
    expect(res.status).toBe(201);
    expect(servidores.criar).toHaveBeenCalledWith(exemplo);
  });

  test('usa status ativo quando nao informado', async () => {
    const { status, ...semStatus } = exemplo;
    servidores.criar.mockResolvedValue({ id: 1, ...exemplo });
    await request(app).post('/api/servidores').send(semStatus);
    expect(servidores.criar).toHaveBeenCalledWith(exemplo);
  });

  test('rejeita cadastro sem campos obrigatorios', async () => {
    const res = await request(app).post('/api/servidores').send({ nome: 'web-01' });
    expect(res.status).toBe(400);
    expect(res.body.erros.length).toBeGreaterThan(0);
    expect(servidores.criar).not.toHaveBeenCalled();
  });

  test('rejeita status invalido', async () => {
    const res = await request(app).post('/api/servidores').send({ ...exemplo, status: 'quebrado' });
    expect(res.status).toBe(400);
  });

  test('atualiza um servidor', async () => {
    servidores.atualizar.mockResolvedValue({ id: 1, ...exemplo, status: 'manutencao' });
    const res = await request(app).put('/api/servidores/1').send({ ...exemplo, status: 'manutencao' });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('manutencao');
  });

  test('remove um servidor', async () => {
    servidores.remover.mockResolvedValue(true);
    const res = await request(app).delete('/api/servidores/1');
    expect(res.status).toBe(204);
  });

  test('retorna 404 ao remover id inexistente', async () => {
    servidores.remover.mockResolvedValue(false);
    const res = await request(app).delete('/api/servidores/99');
    expect(res.status).toBe(404);
  });

  test('retorna 500 quando o banco falha', async () => {
    servidores.listar.mockRejectedValue(new Error('falha'));
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const res = await request(app).get('/api/servidores');
    expect(res.status).toBe(500);
  });
});
