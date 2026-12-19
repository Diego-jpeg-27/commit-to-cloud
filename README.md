# commit-to-cloud

Um inventário de servidores simples e toda a infraestrutura para ele rodar em produção: containers, pipeline de CI/CD, deploy numa VM na AWS com HTTPS e monitoramento. O CRUD é só a carga útil; o foco do projeto é o caminho do código até a nuvem.

![CI](https://github.com/Diego-jpeg-27/commit-to-cloud/actions/workflows/ci.yml/badge.svg)
![Node](https://img.shields.io/badge/Node-22-339933?logo=nodedotjs&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![nginx](https://img.shields.io/badge/nginx-1.27-009639?logo=nginx&logoColor=white)
![AWS](https://img.shields.io/badge/AWS-EC2-FF9900?logo=amazonwebservices&logoColor=white)
![Grafana](https://img.shields.io/badge/Grafana-11-F46800?logo=grafana&logoColor=white)

Projeto final da disciplina Administração Avançada de Sistemas Operacionais (IFPE campus Igarassu).

| Item | Descrição |
|------|------|
| **Aplicação** | CRUD de inventário de servidores (nome, IP, sistema operacional, status, responsável) |
| **Foco** | Reprodutibilidade, automação e operação em volta do CRUD |
| **Produção** | VM EC2 na AWS com Docker Compose, HTTPS e monitoramento |
| **Entrega** | Todo push na `main` passa por testes, publica as imagens e faz o deploy sozinho |

---

## Sumário

- [Equipe](#equipe)
- [Endereço da aplicação](#endereço-da-aplicação)
- [Arquitetura](#arquitetura)
- [Tecnologias usadas](#tecnologias-usadas)
- [Pré-requisitos](#pré-requisitos)
- [Como rodar em desenvolvimento](#como-rodar-em-desenvolvimento)
- [Variáveis de ambiente](#variáveis-de-ambiente)
- [Como rodar em produção](#como-rodar-em-produção)
- [Pipeline de CI/CD](#pipeline-de-cicd)
- [Testes](#testes)
- [Deploy](#deploy)
- [Monitoramento](#monitoramento)
- [Decisões técnicas](#decisões-técnicas)
- [Problemas encontrados](#problemas-encontrados)
- [Custos e limpeza](#custos-e-limpeza)
- [Contribuição de cada integrante](#contribuição-de-cada-integrante)

A documentação mais detalhada está dividida em três pilares:

| Pilar | Pergunta que responde | Guia |
|------|------|------|
| Reprodutibilidade | O ambiente é o mesmo em dev e em prod? | [docs/reprodutibilidade](docs/reprodutibilidade/README.md) |
| Automação | Dá para chegar em produção sem passo manual? | [docs/automacao](docs/automacao/README.md) |
| Operação | O sistema está seguro, no ar e observável? | [docs/operacao](docs/operacao/README.md) |

Há também um guia de cobertura e qualidade de código, com Jest e SonarQube: [docs/testes](docs/testes/README.md).

---

## Equipe

Trabalho individual de Diego ([@Diego-jpeg-27](https://github.com/Diego-jpeg-27)).

## Endereço da aplicação

> **A VM foi desligada em 14/12/2026, depois da avaliação, para não gerar custo.** Os endereços abaixo não respondem mais. O ambiente de desenvolvimento continua rodando do mesmo jeito (ver [Como rodar em desenvolvimento](#como-rodar-em-desenvolvimento)), e a seção [Deploy](#deploy) explica como subir a produção de novo.

| O quê | URL |
|------|------|
| Aplicação | https://commit-to-cloud.duckdns.org |
| Health check | https://commit-to-cloud.duckdns.org/api/health |
| Grafana (com senha) | https://commit-to-cloud.duckdns.org/grafana |

O acesso por `http://` é redirecionado para `https://` com 301.

## Arquitetura

```mermaid
flowchart TB
    DEV["Desenvolvedor"] -->|"git push / pull request"| REPO
    USR["Usuário"] -->|"https://commit-to-cloud.duckdns.org"| DNS["DuckDNS"]
    DNS -.->|"resolve para o Elastic IP"| EIP

    subgraph GH["GitHub"]
        REPO["Repositório"] --> TST
        subgraph ACT["GitHub Actions"]
            TST["backend + frontend<br/>testes e lint"] --> INT["integracao<br/>Compose de prod no runner"]
            INT --> PUB["publicar"]
            PUB --> DEP["deploy"]
            DEP --> POS["pos-deploy"]
        end
        SEC[("Secrets")] -.-> DEP
        PUB -->|"tags sha e latest"| GHCR[("GHCR<br/>imagens")]
    end

    subgraph AWS["AWS - us-east-1"]
        EIP["Elastic IP"]
        subgraph SG["Security group: 22, 80, 443"]
            subgraph EC2["EC2 t2.micro - Ubuntu 24.04"]
                HARD["sshd só com chave<br/>ufw: 22, 80, 443<br/>usuário deploy"]
                CERT["certbot<br/>/etc/letsencrypt"]
                subgraph NET["Rede interna do Docker Compose"]
                    PX["proxy<br/>nginx :80 :443"]
                    FE["frontend<br/>nginx sem root"]
                    BE["backend<br/>Node + Express"]
                    DB[("postgres<br/>volume dados")]
                    PROM["prometheus<br/>volume metricas"]
                    GRAF["grafana<br/>volume paineis"]
                end
            end
        end
    end

    LE["Let's Encrypt"] -.->|"emite e renova"| CERT
    USR -->|"HTTPS 443"| EIP
    EIP --> PX
    PX -->|"/"| FE
    PX -->|"/api"| BE
    PX -->|"/grafana"| GRAF
    BE --> DB
    PROM -->|"coleta /api/metrics"| BE
    GRAF --> PROM
    CERT -.->|"montado só leitura"| PX
    DEP -->|"SSH 22<br/>compose pull e up"| HARD
    GHCR -.->|"docker pull"| NET
    POS -->|"testa a URL pública"| EIP
```

### Fluxo de uma requisição

1. O navegador resolve `commit-to-cloud.duckdns.org` no DuckDNS, que aponta para o Elastic IP da VM.
2. O security group da AWS e o ufw liberam só as portas 22, 80 e 443.
3. Na porta 80, o nginx responde com 301 para `https://`. Na porta 443, ele termina o TLS com o certificado do Let's Encrypt.
4. O proxy encaminha pela rede interna do Compose:
   - `/` vai para o frontend;
   - `/api` vai para o backend;
   - `/grafana` vai para o Grafana.
5. O backend grava e lê no Postgres. Cada requisição também alimenta as métricas, que o Prometheus coleta a cada 15 segundos.

### Fluxo de um deploy

1. Um pull request roda os testes, o lint e a integração com o Compose de produção.
2. Depois do merge na `main`, as imagens são publicadas no GHCR com a tag do commit.
3. O job `deploy` entra na VM por SSH, gera o `.env` com os secrets e roda `docker compose pull` e `up -d --wait`.
4. O job `pos-deploy` testa a URL pública. Se algo falhar, o run fica vermelho.

### Pontos da arquitetura

- Cada parte roda num container separado: proxy, frontend, backend, banco, Prometheus e Grafana.
- Só o `proxy` publica portas (80 e 443). Os outros containers conversam pela rede interna do Compose.
- `/api/metrics` não é acessível de fora: o nginx responde 404, e só o Prometheus lê pela rede interna.
- O backend expõe `/api/health`, que testa a conexão com o banco e é usado pelo `HEALTHCHECK` da imagem.

### Estrutura do repositório

```
commit-to-cloud/
├── backend/
│   ├── src/
│   │   ├── app.js            # rotas do CRUD, /api/health e /api/metrics
│   │   ├── db.js             # conexão com o Postgres
│   │   ├── metrics.js        # contador e histograma do prom-client
│   │   ├── servidores.js     # consultas SQL
│   │   └── server.js         # sobe o servidor e cria a tabela
│   ├── tests/api.test.js     # Jest + Supertest
│   ├── Dockerfile
│   └── .dockerignore
├── frontend/
│   ├── public/               # HTML, CSS e JS estático
│   ├── eslint.config.js
│   ├── Dockerfile            # nginx sem root
│   └── .dockerignore
├── proxy/
│   ├── default.conf          # proxy de dev (só http)
│   └── prod.conf             # proxy de produção (https e redirect)
├── monitoring/
│   ├── prometheus.yml        # alvo de coleta
│   └── grafana/              # datasource e painel provisionados
├── db/seed.sql               # dados de exemplo (só dev)
├── scripts/teste-api.sh      # teste usado na integração e no pós-deploy
├── docs/                     # guias por pilar e guia de testes
├── compose.yaml              # base comum
├── compose.dev.yaml          # sobrescritas de dev
├── compose.prod.yaml         # sobrescritas de prod
├── .env.example
└── .github/workflows/ci.yml  # pipeline
```

## Tecnologias usadas

| Camada | Tecnologia | Função |
|------|------|------|
| Backend | Node 22, Express 5, pg | API REST do inventário |
| Métricas | prom-client | Expõe métricas no formato do Prometheus |
| Testes | Jest, Supertest | Testes da API com o banco mockado |
| Frontend | HTML, CSS e JS puro, ESLint | Tela do CRUD |
| Servidor web | nginx-unprivileged 1.27.3 | Serve o front sem rodar como root |
| Banco | PostgreSQL 16.6 | Armazenamento, com volume nomeado |
| Proxy | nginx 1.27.3 | Única porta pública, TLS e redirect |
| Containers | Docker, Docker Compose | Mesmo ambiente em dev, CI e prod |
| CI/CD | GitHub Actions | Testes, build, publicação e deploy |
| Registro | GitHub Container Registry | Imagens com tag do commit e `latest` |
| Nuvem | AWS EC2 (t2.micro) | VM de produção |
| DNS | DuckDNS | Subdomínio gratuito |
| Certificado | Let's Encrypt (certbot) | HTTPS válido com renovação automática |
| Monitoramento | Prometheus 3.1, Grafana 11.4 | Coleta e painel |

## Pré-requisitos

Para rodar localmente:

- Docker com o plugin Compose (Docker Desktop no Windows ou no macOS)
- Git
- Node 22, só se quiser rodar os testes fora do container

Para o deploy:

- Conta na AWS e uma VM preparada conforme [docs/operacao/vm-aws.md](docs/operacao/vm-aws.md)
- Um domínio apontando para a VM (aqui, DuckDNS)
- Secrets cadastrados no repositório (ver [Deploy](#deploy))

> **Atenção a custos:** a VM e o IP público na AWS geram cobrança fora do free tier. Configure um alerta de gastos (Budgets > Zero spend budget) antes de criar qualquer recurso, e veja a seção [Custos e limpeza](#custos-e-limpeza).

## Como rodar em desenvolvimento

```bash
git clone https://github.com/Diego-jpeg-27/commit-to-cloud.git
cd commit-to-cloud
cp .env.example .env
docker compose -f compose.yaml -f compose.dev.yaml up -d --build --wait
docker compose -f compose.yaml -f compose.dev.yaml watch --no-up
```

| Endereço | O que é |
|------|------|
| http://localhost:8080 | Aplicação (via proxy) |
| http://localhost:8080/grafana | Grafana (usuário `admin`, senha do `.env`) |
| http://localhost:3000/api/health | Backend direto |
| http://localhost:9090 | Prometheus |
| localhost:5432 | Postgres |
| localhost:9229 | Debugger do Node |

Em dev:

- O código do backend (`backend/src`) e do front (`frontend/public`) entra por volume. O `watch` do Compose fica de olho na pasta `backend` e reinicia o container quando um arquivo é salvo, sem rebuild. No front basta recarregar a página.
- Todas as portas de debug ficam presas em `127.0.0.1`, sem exposição para a rede.
- O banco já sobe com quatro servidores de exemplo (`db/seed.sql`).

Para derrubar o ambiente (`-v` também apaga os dados):

```bash
docker compose -f compose.yaml -f compose.dev.yaml down -v
```

## Variáveis de ambiente

O `.env` fica fora do Git. O modelo é o [.env.example](.env.example).

| Variável | Exemplo | Uso |
|------|------|------|
| `DB_USER` | `inventario` | Usuário do Postgres |
| `DB_PASSWORD` | `troque-esta-senha` | Senha do Postgres |
| `DB_NAME` | `inventario` | Nome do banco |
| `GHCR_OWNER` | `diego-jpeg-27` | Dono das imagens no GHCR (prod) |
| `TAG` | `latest` | Tag das imagens (prod; o deploy usa o SHA do commit) |
| `GRAFANA_PASSWORD` | `troque-esta-senha` | Senha do usuário `admin` do Grafana |
| `CERTS_DIR` | `/etc/letsencrypt` | Opcional. Pasta dos certificados; o CI aponta para um certificado autoassinado |

Em produção o `.env` não é copiado de lugar nenhum: o job de deploy gera o arquivo na VM a partir dos GitHub Secrets, com permissão `600`.

## Como rodar em produção

O Compose de produção não faz build. Ele baixa as imagens prontas do GHCR, reinicia os containers sozinho (`restart: unless-stopped`) e só o nginx publica as portas 80 e 443.

```bash
docker compose -f compose.yaml -f compose.prod.yaml pull
docker compose -f compose.yaml -f compose.prod.yaml up -d --wait
```

Na prática ninguém roda isso à mão: o pipeline executa esses comandos na VM a cada push na `main`.

A ordem de subida é controlada por `depends_on` com `condition: service_healthy`: o banco sobe primeiro, o backend espera o banco ficar healthy, e o proxy espera o backend, o frontend e o Grafana.

## Pipeline de CI/CD

Arquivo: [.github/workflows/ci.yml](.github/workflows/ci.yml). Roda em todo `pull_request` e em todo push na `main`.

```mermaid
flowchart LR
    BE[backend<br/>npm test] --> I
    FE[frontend<br/>lint] --> I
    I[integracao<br/>Compose de prod no runner] --> PUB
    PUB[publicar<br/>push no GHCR] --> DEP
    DEP[deploy<br/>SSH na VM] --> POS[pos-deploy<br/>teste na URL pública]
```

| Job | Quando roda | O que faz |
|------|------|------|
| `backend` | PR e main | `npm ci` e `npm test` |
| `frontend` | PR e main | `npm ci` e `npm run lint` |
| `integracao` | PR e main | Build das imagens, sobe o Compose de produção com um certificado autoassinado e roda `scripts/teste-api.sh` |
| `publicar` | só main | Build e push no GHCR com as tags `<sha>` e `latest` |
| `deploy` | só main | Copia os arquivos para a VM, gera o `.env`, faz `pull` e `up -d --wait` |
| `pos-deploy` | só main | Roda `scripts/teste-api.sh` contra `https://commit-to-cloud.duckdns.org` |

- Cada job depende do anterior: se um teste falha, nada é publicado nem implantado.
- O script de teste usa `curl -f` e `set -e`, então qualquer resposta de erro derruba o pipeline.
- Em PR, os três últimos jobs aparecem como "skipped".
- O `deploy` só roda se a variável de repositório `DEPLOY_ATIVO` for `true`. Sem ela, `deploy` e `pos-deploy` aparecem como "skipped" também na `main`, e o pipeline continua testando e publicando as imagens.

Mais detalhes em [docs/automacao](docs/automacao/README.md).

## Testes

| Tipo | Onde | Como rodar |
|------|------|------|
| Unitários da API (15 testes) | `backend/tests/api.test.js` | `cd backend && npm test` |
| Cobertura | `backend/coverage` (gerada) | `cd backend && npx jest --coverage` |
| Lint do front | `frontend/eslint.config.js` | `cd frontend && npm run lint` |
| Integração | job `integracao` | `sh scripts/teste-api.sh http://localhost:8080` com o ambiente de dev no ar |
| Pós-deploy | job `pos-deploy` | `sh scripts/teste-api.sh https://commit-to-cloud.duckdns.org` |

Os testes unitários mockam o banco e cobrem:

- listagem, busca, criação, edição e remoção;
- validação de campos obrigatórios, de status e de id;
- respostas 404 e 500;
- o health respondendo 503 quando o banco cai;
- o formato das métricas.

O `teste-api.sh` faz, em ordem:

1. `GET /api/health`;
2. confere se `http://` responde 301 (quando a URL é https);
3. confere se o Grafana responde;
4. cria um servidor;
5. lê o servidor criado pelo id;
6. apaga o servidor.

Os resultados de cobertura, a análise com o SonarQube e o que ainda falta testar estão em [docs/testes](docs/testes/README.md).

## Deploy

O deploy é feito pelo job `deploy`, por SSH, com uma chave usada só pelo pipeline. A VM foi preparada uma única vez, à mão, pelo console da AWS e por SSH. Depois disso, nenhum deploy precisa de intervenção manual.

Hoje o deploy está desligado, porque a VM foi removida depois da avaliação. Para voltar a usar: preparar uma VM nova seguindo a tabela abaixo, cadastrar de novo os secrets e criar a variável `DEPLOY_ATIVO` com o valor `true` em Settings > Secrets and variables > Actions > Variables.

### Preparação da VM (feita uma vez)

O passo a passo completo, com cada comando, está em [docs/operacao/vm-aws.md](docs/operacao/vm-aws.md). Resumo:

| # | Etapa | Onde |
|------|------|------|
| 1 | MFA na conta root e alerta de gastos (Zero spend budget) | Console da AWS |
| 2 | Par de chaves ed25519: uma pessoal e outra só para o pipeline | Meu computador |
| 3 | Instância EC2 `t2.micro`, Ubuntu 24.04, 20 GB gp3, security group com 22, 80 e 443 | Console > EC2 > Launch instance |
| 4 | Elastic IP associado à instância | Console > EC2 > Elastic IPs |
| 5 | Subdomínio `commit-to-cloud.duckdns.org` apontado para o Elastic IP | Painel do DuckDNS |
| 6 | Usuário `deploy` com sudo e as duas chaves no `authorized_keys` | SSH na VM |
| 7 | Hardening do SSH: sem root, sem senha | `/etc/ssh/sshd_config.d/99-hardening.conf` |
| 8 | ufw liberando só 22, 80 e 443 | SSH na VM |
| 9 | Swap de 2 GB | SSH na VM |
| 10 | Docker e o plugin Compose pelo repositório oficial | SSH na VM |
| 11 | Primeiro certificado com `certbot certonly --standalone --cert-name app` | SSH na VM |
| 12 | Imagens do GHCR com visibilidade pública | GitHub > Packages |
| 13 | Secrets do pipeline cadastrados | GitHub > Settings > Secrets |
| 14 | Renovação do certificado trocada para webroot, depois do primeiro deploy | SSH na VM |

### Secrets

Secrets usados (Settings > Secrets and variables > Actions):

| Secret | Conteúdo |
|------|------|
| `VM_HOST` | IP público da VM |
| `VM_USER` | Usuário de deploy na VM |
| `VM_SSH_KEY` | Chave privada do pipeline |
| `DOMINIO` | Domínio público, usado no teste pós-deploy |
| `DB_PASSWORD` | Senha do Postgres em produção |
| `GRAFANA_PASSWORD` | Senha do Grafana em produção |

### O que acontece a cada push na `main`

1. As imagens são publicadas no GHCR com a tag do commit.
2. O pipeline copia `compose.yaml`, `compose.prod.yaml`, `proxy/` e `monitoring/` para `~/commit-to-cloud` na VM.
3. O `.env` é gerado na VM com `TAG=<sha do commit>`, então a VM roda exatamente a imagem que passou nos testes.
4. O pipeline roda `docker compose pull` e `docker compose up -d --wait`. O `--wait` só termina com sucesso se todos os healthchecks passarem.
5. O `pos-deploy` testa a URL pública.

### Segurança da VM

| Item | Como está |
|------|------|
| Usuário | `deploy`, com sudo e no grupo docker |
| Login | Só por chave (`PasswordAuthentication no`) |
| Root | `PermitRootLogin no` |
| Firewall | ufw liberando só 22, 80 e 443, mais o security group da AWS com as mesmas portas |
| HTTPS | Let's Encrypt, TLS 1.2 e 1.3, HSTS, renovação automática pelo timer do certbot |

## Monitoramento

- **Prometheus** coleta `/api/metrics` do backend a cada 15 segundos pela rede interna.
- **Grafana** fica em `/grafana`. O login é `admin`, e a senha vem da variável `GRAFANA_PASSWORD`. O cadastro de novos usuários está desligado.

O datasource e o painel são provisionados por arquivo, sem nenhuma configuração feita pela interface. O painel **API do inventario** mostra:

| Painel | Consulta |
|------|------|
| Backend no ar | `up{job="backend"}` |
| Requisições na última hora | `sum(increase(http_requests_total[1h]))` |
| Erros 5xx na última hora | `sum(increase(http_requests_total{status=~"5.."}[1h]))` |
| Memória do processo | `process_resident_memory_bytes` |
| Requisições por segundo por rota | `sum by (method, route) (rate(http_requests_total[1m]))` |
| Tempo de resposta p95 | `histogram_quantile(0.95, ...)` |

As métricas são geradas por um middleware no backend, que conta cada requisição por método, rota e status e mede o tempo de resposta.

## Decisões técnicas

| Decisão | Motivo |
|------|------|
| Node com Express | É a opção com menos código para um CRUD, e o foco do trabalho é a infraestrutura. |
| Imagens Alpine com versão fixa | Imagens menores e builds reproduzíveis. A tag `latest` pode mudar sem aviso. |
| Containers sem root | O backend roda como `node`, e o front usa `nginx-unprivileged` na porta 8080. |
| Três arquivos de Compose | A base tem o que é comum, e dev e prod sobrescrevem só o que muda. Assim os dois ambientes não divergem. |
| Prod sem build | A VM roda a mesma imagem que passou na integração, identificada pela tag do SHA. |
| Teste de integração com o Compose de produção | Testa os mesmos arquivos que vão para a VM, incluindo o HTTPS, usando um certificado autoassinado no runner. |
| `.env` gerado pelo pipeline | As senhas ficam só nos GitHub Secrets, e não existe cópia manual de arquivo para a VM. |
| Chave SSH separada para o pipeline | Se vazar, dá para revogar só ela sem perder o meu acesso. |
| EC2 com Docker em vez de ECS ou Beanstalk | O R5 pede hardening de VM, e com Docker Compose o ambiente fica igual ao de dev. |
| DuckDNS | O Let's Encrypt não emite certificado para IP nem para nomes `amazonaws.com`, e um domínio pago não entra no free tier. |
| certbot no host, não em container | Fica mais simples. O certificado é emitido em modo standalone antes do primeiro deploy, e as renovações usam webroot através do nginx. |
| Swap de 2 GB | A t2.micro tem 1 GB de RAM para seis containers. |
| `/api/metrics` bloqueado no proxy | As métricas mostram detalhes internos. Só o Prometheus precisa delas, e ele lê pela rede interna. |

## Problemas encontrados

**1. Integração passava na minha máquina e falhava no runner.**
O primeiro run do pipeline falhou no job `integracao`. O `up` estava com `--pull never`, para garantir que o Compose usasse as imagens recém-construídas, e não as do GHCR. Isso também impedia de baixar o `postgres` e o `nginx`, que não existem numa máquina nova. Na minha máquina passava porque as imagens estavam em cache. A solução foi tirar o `--pull never` (commit `e6198d4`). O padrão do Compose já baixa só as imagens que faltam e usa as que foram construídas no próprio job.

**2. O nginx de produção não sobe sem certificado, e o certificado precisa do nginx.**
O `prod.conf` aponta para `/etc/letsencrypt/live/app/`. Se o arquivo não existe, o nginx sai com erro e fica reiniciando. Por outro lado, a renovação por webroot depende do nginx no ar. Resolvi em duas fases:
- o primeiro certificado é emitido em modo standalone, antes do primeiro deploy, com `--cert-name app` para o caminho ficar fixo;
- depois do deploy, a renovação é trocada para webroot, com um hook que recarrega o nginx.

**3. Caminho do certificado no teste local pelo Windows.**
Ao simular o CI localmente no Git Bash, o proxy reiniciava com "cannot load certificate". O caminho `/tmp/...` do Git Bash é convertido para o formato do Windows quando passado como argumento, mas não quando vai dentro de uma variável de ambiente lida pelo Docker. Com isso, o volume montava uma pasta vazia. Converter o caminho com `cygpath -m` resolveu. No runner (Linux), o problema não acontece.

**4. Domínio para o HTTPS.**
A ideia inicial era usar o próprio endereço da EC2, mas o Let's Encrypt recusa nomes `*.amazonaws.com` e IPs comuns. O Route 53 exigiria registrar um domínio pago. A saída foi um subdomínio gratuito no DuckDNS, apontado pelo painel do DuckDNS para o Elastic IP da VM.

**5. Chave SSH colada sem o cabeçalho.**
Ao cadastrar o secret `VM_SSH_KEY`, os cinco hifens do início de `-----BEGIN OPENSSH PRIVATE KEY-----` ficaram de fora da seleção. Com a chave assim, o SSH do pipeline falharia com "invalid format". O erro foi percebido antes do merge, conferindo o conteúdo do secret.

**6. Tipo de instância fora do free tier.**
A VM foi criada como `t3.micro`. Depois, conferindo o Billing, vi que a conta está no free tier clássico, que na `us-east-1` cobre só a `t2.micro`. A `t3.micro` seria cobrada por hora. A troca foi feita sem recriar nada: parar a instância, mudar o tipo e ligar de novo. O Elastic IP, o disco, o certificado e o banco continuaram iguais, e os containers voltaram sozinhos com o `restart: unless-stopped`.

```bash
aws ec2 stop-instances --instance-ids <id>
aws ec2 wait instance-stopped --instance-ids <id>
aws ec2 modify-instance-attribute --instance-id <id> --instance-type t2.micro
aws ec2 start-instances --instance-ids <id>
```

**7. 502 em tudo depois de um deploy.**
Depois de religar a VM e rodar o deploy, o job `pos-deploy` falhou e o site inteiro passou a responder 502, mas o redirect da porta 80 continuava funcionando. Os logs do proxy mostravam `connect() failed (111: Connection refused)` para `172.18.0.4:3000`. O deploy tinha recriado o backend e o frontend com imagens novas, e eles ganharam outros IPs na rede do Compose. O proxy não foi recriado, e o nginx resolve o nome do `proxy_pass` só uma vez, quando sobe, então continuava mandando para os IPs antigos. Reiniciar o proxy resolveu na hora. A correção definitiva foi colocar `resolver 127.0.0.11 valid=10s` (o DNS interno do Docker) e passar o endereço por variável no `proxy_pass`, o que faz o nginx resolver o nome de novo. Testei em dev removendo e recriando só o backend: o IP mudou e a API continuou respondendo sem reiniciar o proxy. Também acrescentei um `nginx -s reload` no fim do deploy, porque o `prod.conf` é montado como arquivo e o `up -d` não recria o proxy quando só ele muda.

```nginx
resolver 127.0.0.11 valid=10s;

location /api/ {
    set $backend http://backend:3000;
    proxy_pass $backend;
}
```

**8. Alteração instantânea não funcionava no Windows.**
Na hora de testar a alteração instantânea, salvei o `app.js` e o backend não reiniciou. O arquivo novo estava dentro do container (conferi com `grep`), mas o `node --watch` não percebia a mudança. O projeto fica no disco do Windows, e o Docker Desktop não repassa os eventos de alteração de arquivo para o Linux do container, então o que depende desses eventos lá dentro nunca é avisado. A primeira tentativa foi o `docker compose watch` com `sync+restart` em `backend/src`, mas o Compose não vigia uma pasta que já é bind mount. Como o R3 pede código em volume, mantive o volume e coloquei o watch na pasta `backend` com `action: restart`. Agora quem detecta a mudança é o Compose, do lado do Windows, e ele só reinicia o container.

```yaml
develop:
  watch:
    - action: restart
      path: ./backend
      ignore:
        - node_modules/
        - tests/
```

## Custos e limpeza

| Recurso | Custo |
|------|------|
| EC2 t2.micro + 20 GB gp3 | Free tier (750 h/mês de t2.micro e até 30 GB de disco nos primeiros 12 meses) |
| IPv4 público (Elastic IP) | Free tier (750 h/mês); fora dele, cerca de US$ 0,005/h |
| GitHub Actions e GHCR | Gratuitos para repositório público |
| DuckDNS e Let's Encrypt | Gratuitos |

> **Elastic IP solto é cobrado.** Ao desligar o projeto, libere o IP junto com a instância.

Para remover tudo:

1. EC2 > Instances: terminar a instância (o disco é apagado junto).
2. EC2 > Elastic IPs: desassociar e liberar o IP.
3. EC2 > Security Groups e Key Pairs: apagar o `commit-to-cloud-sg` e o `commit-to-cloud`.
4. Apagar o subdomínio no DuckDNS e os secrets do repositório.
5. No mês seguinte, conferir no Billing que não houve cobrança.

A limpeza foi feita em 14/12/2026, depois da avaliação: instância, Elastic IP, security group, par de chaves e secrets da VM foram removidos. O alerta de gasto ficou ativo, porque não tem custo.

## Contribuição de cada integrante

Trabalho individual. O projeto foi dividido em cinco blocos, cada um entregue num pull request:

| PR | Bloco | Conteúdo |
|------|------|------|
| [#1](https://github.com/Diego-jpeg-27/commit-to-cloud/pull/1) | Backend | API do CRUD, health, métricas e testes |
| [#2](https://github.com/Diego-jpeg-27/commit-to-cloud/pull/2) | Frontend | Tela estática e lint |
| [#3](https://github.com/Diego-jpeg-27/commit-to-cloud/pull/3) | Docker e Compose | Dockerfiles e Compose base, dev e prod |
| [#4](https://github.com/Diego-jpeg-27/commit-to-cloud/pull/4) | Pipeline | Testes, integração e publicação no GHCR |
| [#5](https://github.com/Diego-jpeg-27/commit-to-cloud/pull/5) | Deploy e monitoramento | HTTPS, deploy por SSH, Prometheus e Grafana |

---

Projeto desenvolvido para a disciplina **Administração Avançada de Sistemas Operacionais**, IFPE campus Igarassu.
