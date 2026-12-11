const { pool } = require('./db');

const CAMPOS = 'id, nome, ip, sistema, status, responsavel, criado_em';

async function listar() {
  const { rows } = await pool.query(`SELECT ${CAMPOS} FROM servidores ORDER BY id`);
  return rows;
}

async function buscar(id) {
  const { rows } = await pool.query(`SELECT ${CAMPOS} FROM servidores WHERE id = $1`, [id]);
  return rows[0];
}

async function criar(s) {
  const { rows } = await pool.query(
    `INSERT INTO servidores (nome, ip, sistema, status, responsavel)
     VALUES ($1, $2, $3, $4, $5) RETURNING ${CAMPOS}`,
    [s.nome, s.ip, s.sistema, s.status, s.responsavel]
  );
  return rows[0];
}

async function atualizar(id, s) {
  const { rows } = await pool.query(
    `UPDATE servidores SET nome = $1, ip = $2, sistema = $3, status = $4, responsavel = $5
     WHERE id = $6 RETURNING ${CAMPOS}`,
    [s.nome, s.ip, s.sistema, s.status, s.responsavel, id]
  );
  return rows[0];
}

async function remover(id) {
  const { rowCount } = await pool.query('DELETE FROM servidores WHERE id = $1', [id]);
  return rowCount > 0;
}

module.exports = { listar, buscar, criar, atualizar, remover };
