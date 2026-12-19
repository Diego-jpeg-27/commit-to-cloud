# Testes, cobertura e qualidade

Os 15 testes da API passam. Este guia mostra o quanto do código eles realmente executam, o que a análise estática encontra e o que ainda falta testar.

Foi usado no seminário **Ferramentas para Cobertura e Qualidade de Código**, da disciplina Testes e Qualidade de Software (IFPE campus Igarassu).

## Ferramentas

| Ferramenta | Tipo | O que faz aqui |
|------|------|------|
| Jest + Supertest | Dinâmico | Roda os testes da API com o banco mockado |
| Istanbul (já vem no Jest) | Dinâmico | Mede a cobertura |
| ESLint | Estático | Verifica o padrão do código do front |
| SonarQube Community | Estático | Procura bugs e vulnerabilidades, mede a complexidade e lê a cobertura do Jest |

## Cobertura com o Jest

Precisa do Node 22.

```bash
cd backend
npm ci
npx jest --coverage
```

O relatório em HTML fica em `backend/coverage/lcov-report/index.html`. A pasta `coverage/` está no `.gitignore`.

| Arquivo | Comandos | Ramos | Funções | Linhas |
|------|------|------|------|------|
| **Total** | 85,88% | 87,5% | 72,22% | 87,34% |
| `app.js` | 96,61% | 90,9% | 100% | 100% |
| `metrics.js` | 100% | 50% | 100% | 100% |
| `servidores.js` | 23,07% | 100% | 0% | 23,07% |

Como ler esses números:

- **Linha coberta não é ramo coberto.** Em `metrics.js`, a linha que escolhe o nome da rota rodou 15 vezes, sempre com uma rota que existe. O caso `'outra'` nunca foi testado.
- **100% pode não significar nada.** `servidores.js` não tem nenhum `if`, então os 100% de ramos são 0 de 0. As funções dele não rodam porque o arquivo é mockado nos testes.
- **Cobertura não confere resultado.** Um teste sem `expect` também conta como cobertura.

## Análise com o SonarQube

Precisa do Docker e do relatório de cobertura do passo anterior.

1. Suba o servidor e espere http://localhost:9000 abrir:

   ```bash
   docker run -d --name sonarqube -p 9000:9000 sonarqube:community
   ```

2. Entre com `admin` / `admin`, troque a senha e gere um token em **My Account > Security**.

3. Na raiz do projeto, rode o scanner com o seu token no lugar de `SEU_TOKEN` (no Windows, use o PowerShell):

   ```bash
   docker run --rm -e SONAR_HOST_URL=http://host.docker.internal:9000 -e SONAR_TOKEN=SEU_TOKEN -v "${PWD}:/usr/src" sonarsource/sonar-scanner-cli "-Dsonar.projectKey=commit-to-cloud" "-Dsonar.sources=backend/src,frontend/public" "-Dsonar.tests=backend/tests" "-Dsonar.javascript.lcov.reportPaths=backend/coverage/lcov.info" "-Dsonar.working.directory=/tmp/scannerwork"
   ```

   No Linux, acrescente `--add-host=host.docker.internal:host-gateway` logo depois de `--rm`.

4. Veja o resultado em http://localhost:9000/dashboard?id=commit-to-cloud.

Para remover o servidor, junto com os resultados:

```bash
docker rm -f -v sonarqube
```

### Resultado em dezembro de 2026

| Métrica | Valor |
|------|------|
| Quality Gate | Passou |
| Reliability (bugs) | 5 |
| Security (vulnerabilidades) | 1 |
| Cobertura | 41,2% |
| Duplicação | 0% |
| Complexidade ciclomática | 74 |

### Por que 86% no Jest e 41% no SonarQube?

O Jest só conta os arquivos que os testes carregam. O SonarQube conta tudo o que está em `sonar.sources`, incluindo o frontend, o `db.js` e o `server.js`, que não têm teste. O projeto é o mesmo; muda o que entra na conta.

## O que falta

| Lacuna | Onde |
|------|------|
| Edição com dados inválidos (400) e com id inexistente (404) | `PUT` em `backend/src/app.js` |
| Requisição para uma rota que não existe | `backend/src/metrics.js` |
| Consultas SQL sem teste unitário (hoje só a integração passa por elas) | `backend/src/servidores.js` |
| Nenhum teste automatizado da tela | `frontend/public/app.js` |
| 4 promises sem tratamento de erro e 1 campo sem rótulo | `frontend/public` |
| Cabeçalho `X-Powered-By` exposto | `backend/src/app.js` |
| O pipeline roda os testes, mas não mede a cobertura | `.github/workflows/ci.yml` |

O pipeline está explicado em [docs/automacao](../automacao/README.md).

## Pratique

A pasta [lab-tarifa](../../lab-tarifa/README.md) tem três desafios curtos de cobertura, com uma função pequena. Só precisa do Node.
