CREATE TABLE IF NOT EXISTS servidores (
  id SERIAL PRIMARY KEY,
  nome VARCHAR(100) NOT NULL,
  ip VARCHAR(45) NOT NULL,
  sistema VARCHAR(60) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'ativo',
  responsavel VARCHAR(100) NOT NULL,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO servidores (nome, ip, sistema, status, responsavel) VALUES
  ('srv-web-01', '10.0.0.11', 'Ubuntu 24.04', 'ativo', 'Ana'),
  ('srv-db-01', '10.0.0.21', 'Debian 12', 'ativo', 'Bruno'),
  ('srv-backup', '10.0.0.31', 'Rocky Linux 9', 'manutencao', 'Carla'),
  ('srv-legado', '10.0.0.41', 'CentOS 7', 'inativo', 'Diego');
