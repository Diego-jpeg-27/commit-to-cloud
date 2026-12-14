# Automação

Nenhum passo até a produção é manual. O que chega na VM é sempre uma imagem que passou nos testes, identificada pelo SHA do commit.

## Gatilhos

| Evento | Jobs que rodam |
|------|------|
| `pull_request` (qualquer branch) | backend, frontend, integracao |
| `push` na `main` (merge de PR) | todos: backend, frontend, integracao, publicar, deploy, pos-deploy |

## Jobs

```mermaid
flowchart TD
    BE[backend] --> I[integracao]
    FE[frontend] --> I
    I --> PUB[publicar]
    PUB --> DEP[deploy]
    DEP --> POS[pos-deploy]
```

### backend e frontend

Rodam em paralelo. O backend faz `npm ci` e `npm test` (Jest), e o front faz `npm ci` e `npm run lint` (ESLint). O cache do npm é guardado pelo `actions/setup-node`.

### integracao

Sobe o sistema inteiro no runner com o **Compose de produção**, que é o mesmo arquivo usado na VM:

1. Faz o build das imagens já com o nome e a tag que teriam no GHCR (`<sha>`).
2. Gera um certificado autoassinado com `openssl` em `./certs/live/app`, no mesmo caminho do Let's Encrypt, e passa a pasta com `CERTS_DIR=./certs`.
3. Roda `docker compose up -d --wait`, que só termina com sucesso se todos os healthchecks passarem.
4. Roda `scripts/teste-api.sh https://localhost` com `CURL_OPTS=-k`, para aceitar o certificado autoassinado.
5. Se falhar, mostra os logs de todos os containers.
6. Sempre derruba o ambiente com `down -v`.

### publicar

Só na `main`. Faz login no GHCR com o `GITHUB_TOKEN` do próprio run, faz o build e publica as tags `<sha>` e `latest` das duas imagens.

### deploy

Só na `main`, depois do `publicar`. O `concurrency: producao` impede dois deploys ao mesmo tempo.

1. Grava a chave `VM_SSH_KEY` e adiciona a VM ao `known_hosts`.
2. Faz `scp` de `compose.yaml`, `compose.prod.yaml`, `proxy/` e `monitoring/`.
3. Gera o `.env` na VM com `umask 077`, usando os secrets e `TAG=<sha>`.
4. Roda `docker compose pull` e `up -d --wait --remove-orphans`, e no fim `docker image prune -f` para liberar disco.

### pos-deploy

Roda o mesmo `teste-api.sh` contra `https://<DOMINIO>`, dessa vez com certificado real e sem `-k`.

## Como o pipeline falha de verdade

- O `teste-api.sh` usa `set -eu` e `curl -f`. Qualquer resposta 4xx ou 5xx encerra o script com erro.
- O script confere o conteúdo, e não só o status: o id precisa vir na resposta da criação, e a leitura precisa trazer o nome gravado.
- O `up --wait` falha se algum container não ficar healthy.
- Os jobs são encadeados com `needs`. Um teste quebrado impede a publicação e o deploy.

Para demonstrar uma falha, basta mudar uma asserção em `backend/tests/api.test.js` (por exemplo, esperar `201` onde a API devolve `200`) e abrir um PR. O job `backend` fica vermelho, e a integração nem começa.

## Secrets

| Secret | Usado em |
|------|------|
| `GITHUB_TOKEN` | publicar (automático, não precisa cadastrar) |
| `VM_HOST`, `VM_USER`, `VM_SSH_KEY` | deploy |
| `DB_PASSWORD`, `GRAFANA_PASSWORD` | deploy (vão para o `.env` da VM) |
| `DOMINIO` | pos-deploy |
