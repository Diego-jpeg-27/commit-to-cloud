const { Pool } = require('pg');

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 5432),
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME || 'inventario',
});

async function criarTabela() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS servidores (
      id SERIAL PRIMARY KEY,
      nome VARCHAR(100) NOT NULL,
      ip VARCHAR(45) NOT NULL,
      sistema VARCHAR(60) NOT NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'ativo',
      responsavel VARCHAR(100) NOT NULL,
      criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);
}

module.exports = { pool, criarTabela };
