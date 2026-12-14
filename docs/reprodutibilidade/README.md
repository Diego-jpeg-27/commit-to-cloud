# Reprodutibilidade

O objetivo deste pilar é que o sistema rode do mesmo jeito na minha máquina, no runner do GitHub e na VM. Tudo o que muda entre esses lugares fica em variáveis de ambiente ou num arquivo de Compose separado.

## Containers

| Serviço | Imagem | Usuário | Healthcheck |
|------|------|------|------|
| backend | `node:22.12.0-alpine3.21` (build próprio) | `node` | `fetch` em `/api/health` |
| frontend | `nginxinc/nginx-unprivileged:1.27.3-alpine` (build próprio) | `nginx` | `wget` na porta 8080 |
| db | `postgres:16.6-alpine` | `postgres` | `pg_isready` |
| proxy | `nginx:1.27.3-alpine` | master como root, workers como `nginx` | não tem (é a última camada) |
| prometheus | `prom/prometheus:v3.1.0` | `nobody` | não tem (só é lido pelo Grafana) |
| grafana | `grafana/grafana:11.4.0` | `grafana` | `wget` em `/grafana/api/health` |

Regras seguidas em todas:

- **Versão fixada.** Nenhuma imagem usa `latest`. Assim, um build feito daqui a seis meses gera a mesma coisa.
- **Base Alpine.** A imagem do backend fica em torno de 236 MB, e a do front em torno de 72 MB.
- **Sem root.** O backend roda como `node`. O front usa a variante `unprivileged` do nginx, que escuta na porta 8080 e não precisa de root.
- **`.dockerignore`.** O contexto do build não leva `node_modules`, `tests`, `coverage` nem `.env`.
- **Dependências de produção.** O backend instala só as dependências de produção (`npm ci --omit=dev`) e limpa o cache do npm.

## Três arquivos de Compose

```
compose.yaml        base: serviços, variáveis, volumes, healthchecks, depends_on
compose.dev.yaml    + build local, código em volume, portas em 127.0.0.1, seed
compose.prod.yaml   + imagens do GHCR, restart, portas 80/443, certificados
```

Sempre se usa a base mais um dos dois:

```bash
docker compose -f compose.yaml -f compose.dev.yaml  up -d --build --wait   # dev
docker compose -f compose.yaml -f compose.prod.yaml up -d --wait           # prod
```

| | Dev | Prod |
|------|------|------|
| Imagens | build local | `ghcr.io/diego-jpeg-27/...:<sha>` |
| Código | volume (`backend/src`, `frontend/public`) | dentro da imagem |
| Backend | `--inspect` e reinício pelo `docker compose watch` | `node src/server.js` |
| Portas | 8080, 3000, 9229, 5432 e 9090, todas em `127.0.0.1` | só 80 e 443 no proxy |
| Proxy | `default.conf` (http) | `prod.conf` (https + redirect) |
| Dados | `db/seed.sql` com 4 servidores | banco vazio |
| Reinício | manual | `restart: unless-stopped` |

## Ordem de subida

```mermaid
flowchart LR
    db -->|healthy| backend
    backend -->|healthy| prometheus
    prometheus --> grafana
    backend -->|healthy| proxy
    frontend -->|healthy| proxy
    grafana -->|healthy| proxy
```

Todos os `depends_on` usam `condition: service_healthy`, exceto Grafana → Prometheus. Sem isso, o backend tentaria conectar no banco antes de ele aceitar conexões. O nginx também cairia se algum upstream ainda não existisse na rede.

## Alteração instantânea em dev

Com o ambiente de dev no ar, deixe o watch aberto num terminal:

```bash
docker compose -f compose.yaml -f compose.dev.yaml watch --no-up
```

1. Edite qualquer arquivo em `backend/src`. O código já está no container pelo volume, e o watch reinicia o backend assim que o arquivo é salvo. O próprio terminal do watch mostra o reinício.
2. Edite `frontend/public/index.html` e recarregue o navegador. O arquivo é servido direto do volume.

Nenhum dos dois casos precisa de rebuild.
