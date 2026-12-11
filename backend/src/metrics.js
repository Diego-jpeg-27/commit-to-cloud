const client = require('prom-client');

const registro = new client.Registry();
client.collectDefaultMetrics({ register: registro });

const requisicoes = new client.Counter({
  name: 'http_requests_total',
  help: 'Total de requisicoes HTTP',
  labelNames: ['method', 'route', 'status'],
  registers: [registro],
});

const duracao = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'Tempo de resposta das requisicoes HTTP',
  labelNames: ['method', 'route', 'status'],
  buckets: [0.01, 0.05, 0.1, 0.3, 0.5, 1, 2],
  registers: [registro],
});

function medir(req, res, next) {
  const fim = duracao.startTimer();
  res.on('finish', () => {
    const rota = req.route ? req.baseUrl + req.route.path : 'outra';
    const labels = { method: req.method, route: rota, status: res.statusCode };
    requisicoes.inc(labels);
    fim(labels);
  });
  next();
}

module.exports = { registro, medir };
