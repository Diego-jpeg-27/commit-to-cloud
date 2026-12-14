# Operação

Este pilar trata do que acontece depois do deploy: o acesso seguro, a VM protegida e saber se o sistema está bem.

- [vm-aws.md](vm-aws.md): passo a passo da criação e preparação da VM na AWS.

## HTTPS

O `proxy/prod.conf` tem dois blocos `server`:

| Porta | Comportamento |
|------|------|
| 80 | Responde `/.well-known/acme-challenge/` (renovação do certificado). Qualquer outra rota recebe `301` para `https://`. |
| 443 | TLS 1.2 e 1.3 com o certificado do Let's Encrypt, HSTS de um ano, `server_tokens off`, e o proxy para front, API e Grafana. |

O certificado fica no host em `/etc/letsencrypt` e é montado no container como somente leitura. A renovação usa o timer do certbot (`systemctl list-timers | grep certbot`), em modo webroot. Depois de renovar, um hook roda `nginx -s reload` no container.

Para conferir:

```bash
curl -I http://commit-to-cloud.duckdns.org        # 301
curl -sI https://commit-to-cloud.duckdns.org | grep -i strict
sudo certbot certificates                          # validade
sudo certbot renew --dry-run
```

## Hardening da VM

| Item | Configuração | Como verificar |
|------|------|------|
| Usuário de trabalho | `deploy`, com sudo e no grupo docker | `whoami; groups` |
| Login por chave | `PasswordAuthentication no`, `KbdInteractiveAuthentication no` | `sudo sshd -T \| grep -i passwordauth` |
| Root | `PermitRootLogin no` | `sudo sshd -T \| grep -i permitroot` |
| Firewall do SO | ufw: deny incoming, allow 22, 80 e 443 | `sudo ufw status verbose` |
| Firewall da nuvem | Security group com as mesmas três portas | Console > EC2 > Security Groups |
| Portas dos containers | Só o proxy publica portas | `docker compose -f compose.yaml -f compose.prod.yaml ps` |
| Metadados da instância | IMDSv2 obrigatório | Console > EC2 > Instance > Details |

As regras do SSH ficam em `/etc/ssh/sshd_config.d/99-hardening.conf`. Assim, o arquivo principal continua o do pacote e não há conflito em atualizações.

A porta 22 fica aberta para qualquer origem porque os runners do GitHub Actions não têm IP fixo. A proteção é o SSH aceitar só chave. O pipeline usa uma chave própria, separada da minha.

## Healthchecks

| Nível | O que verifica |
|------|------|
| Imagem do backend | `/api/health` responde 200, o que só acontece se o `SELECT 1` no banco funcionar |
| Compose | `depends_on: service_healthy` segura a subida até as dependências estarem prontas |
| Deploy | `up --wait` falha o job se algum container não ficar healthy |
| Pós-deploy | `teste-api.sh` na URL pública |

## Métricas

O backend usa o `prom-client` e expõe:

| Métrica | Tipo | Labels |
|------|------|------|
| `http_requests_total` | counter | method, route, status |
| `http_request_duration_seconds` | histogram | method, route, status |
| métricas padrão do Node | vários | memória, CPU, event loop, GC |

A label `route` usa o padrão da rota (`/api/servidores/:id`), e não a URL real. Com isso, cada id diferente não vira uma série nova no Prometheus.

O Prometheus coleta a cada 15 segundos e guarda os dados no volume `metricas`. O Grafana lê do Prometheus pela rede interna, e o painel **API do inventario** é carregado de `monitoring/grafana/dashboards/api.json` ao subir. Se o painel for apagado pela interface, ele volta no próximo restart.

## Comandos do dia a dia na VM

```bash
cd ~/commit-to-cloud
docker compose -f compose.yaml -f compose.prod.yaml ps
docker compose -f compose.yaml -f compose.prod.yaml logs -f --tail 50 backend
docker stats --no-stream
free -h
df -h /
```
