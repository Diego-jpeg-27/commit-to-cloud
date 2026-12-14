# Preparando a VM na AWS

Passo a passo que segui para deixar a VM pronta para receber o deploy do pipeline. A ordem importa: o certificado precisa existir antes do primeiro deploy, senão o nginx não sobe.

## 1. Conta e alerta de gastos

1. Entrar no console com o usuário root só para isso e ativar MFA.
2. Billing and Cost Management > Budgets > Create budget > template "Zero spend budget", com meu email. Assim qualquer centavo cobrado gera aviso.
3. Escolher uma região e usar sempre a mesma. Usei `us-east-1` (Norte da Virgínia).

## 2. Chaves SSH (no meu computador)

Duas chaves separadas: uma minha e outra só para o GitHub Actions. Se a do pipeline vazar, revogo só ela.

```bash
ssh-keygen -t ed25519 -f ~/.ssh/commit-to-cloud -C "pessoal"
ssh-keygen -t ed25519 -f ~/.ssh/commit-to-cloud-deploy -C "github-actions" -N ""
```

No console: EC2 > Key Pairs > Actions > Import key pair, nome `commit-to-cloud`, colar o conteúdo de `~/.ssh/commit-to-cloud.pub`.

## 3. Criar a instância

EC2 > Launch instance:

| Campo | Valor |
|---|---|
| Nome | commit-to-cloud |
| AMI | Ubuntu Server 24.04 LTS (64-bit x86) |
| Tipo | t2.micro (é a que entra no free tier na us-east-1; confira o selo "Free tier eligible") |
| Key pair | commit-to-cloud |
| Armazenamento | 20 GiB gp3 (o free tier cobre até 30) |

Em Network settings > Edit, criar o security group `commit-to-cloud-sg`:

| Tipo | Porta | Origem |
|---|---|---|
| SSH | 22 | 0.0.0.0/0 |
| HTTP | 80 | 0.0.0.0/0 |
| HTTPS | 443 | 0.0.0.0/0 |

A porta 22 fica aberta para todos porque os runners do GitHub não têm IP fixo. A proteção fica no SSH: só chave, sem senha, sem root.

## 4. IP fixo

EC2 > Elastic IPs > Allocate > depois Actions > Associate com a instância. Sem isso o IP muda a cada stop/start e o DNS quebra.

Atenção: IP público tem custo por hora fora do free tier, e Elastic IP solto (sem instância) é cobrado. Ver a seção de limpeza.

## 5. Domínio

Let's Encrypt não emite certificado para IP comum, então usei um subdomínio gratuito no DuckDNS:

1. Entrar em https://www.duckdns.org com a conta do GitHub.
2. Criar um subdomínio, ex: `commit-to-cloud` (fica `commit-to-cloud.duckdns.org`).
3. Colocar o Elastic IP no campo "current ip" e salvar.
4. Conferir: `nslookup commit-to-cloud.duckdns.org` deve devolver o IP.

## 6. Primeiro acesso e usuário com sudo

```bash
ssh -i ~/.ssh/commit-to-cloud ubuntu@IP_DA_VM
```

Na VM:

```bash
sudo apt update && sudo apt upgrade -y
sudo adduser --disabled-password --gecos "" deploy
sudo usermod -aG sudo deploy
echo "deploy ALL=(ALL) NOPASSWD:ALL" | sudo tee /etc/sudoers.d/deploy
sudo mkdir -p /home/deploy/.ssh
sudo cp ~/.ssh/authorized_keys /home/deploy/.ssh/
```

Adicionar também a chave do pipeline (conteúdo de `~/.ssh/commit-to-cloud-deploy.pub`):

```bash
echo "COLE_A_CHAVE_PUBLICA_DO_DEPLOY" | sudo tee -a /home/deploy/.ssh/authorized_keys
sudo chown -R deploy:deploy /home/deploy/.ssh
sudo chmod 700 /home/deploy/.ssh && sudo chmod 600 /home/deploy/.ssh/authorized_keys
```

Abrir outro terminal e testar antes de seguir: `ssh -i ~/.ssh/commit-to-cloud deploy@IP_DA_VM`.

## 7. Hardening do SSH

```bash
sudo tee /etc/ssh/sshd_config.d/99-hardening.conf <<'EOF'
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
PubkeyAuthentication yes
EOF
sudo sshd -t && sudo systemctl restart ssh
```

Conferir: `sudo sshd -T | grep -Ei 'permitroot|passwordauth'` deve mostrar `no` nos dois. Não fechar a sessão atual até testar um login novo.

## 8. Firewall

```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
sudo ufw status verbose
```

O Docker publica portas por fora do ufw, mas no compose de produção só o nginx publica (80 e 443), então não abre nada além disso. O security group da AWS é a segunda camada.

## 9. Swap

A t2.micro tem 1 GB de RAM e são seis containers (banco, back, front, proxy, Prometheus e Grafana). Sem swap o Grafana pode ser morto por falta de memória.

```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
free -h
```

## 10. Docker

Pelo repositório oficial:

```bash
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo $VERSION_CODENAME) stable" | sudo tee /etc/apt/sources.list.d/docker.list
sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin
sudo usermod -aG docker deploy
```

Sair e entrar de novo como `deploy` e testar `docker compose version`.

## 11. Certificado

Com nada rodando na porta 80 ainda, emitir pelo modo standalone. O `--cert-name app` deixa o caminho fixo em `/etc/letsencrypt/live/app/`, que é o que o `proxy/prod.conf` espera.

```bash
sudo apt install -y certbot
sudo mkdir -p /var/www/certbot
sudo certbot certonly --standalone --cert-name app \
  -d commit-to-cloud.duckdns.org -m MEU_EMAIL --agree-tos -n
```

A renovação é configurada depois do primeiro deploy (passo 15), porque ela usa o nginx.

## 12. Imagens públicas no GHCR

Depois do primeiro push na main, as imagens aparecem em github.com > meu perfil > Packages. Em cada uma (`commit-to-cloud-backend` e `commit-to-cloud-frontend`): Package settings > Change visibility > Public. Assim a VM faz `docker compose pull` sem precisar de login.

## 13. Secrets no GitHub

Repositório > Settings > Secrets and variables > Actions > New repository secret:

| Secret | Valor |
|---|---|
| `VM_HOST` | Elastic IP da VM |
| `VM_USER` | `deploy` |
| `VM_SSH_KEY` | conteúdo inteiro de `~/.ssh/commit-to-cloud-deploy` (a privada) |
| `DOMINIO` | `commit-to-cloud.duckdns.org` |
| `DB_PASSWORD` | senha forte gerada (`openssl rand -base64 24`) |
| `GRAFANA_PASSWORD` | outra senha forte |

## 14. Primeiro deploy

Mergear o PR na main. O pipeline roda testes, integração, publica as imagens, faz o deploy por SSH e testa a URL pública. Se o deploy falhar no pull, é porque as imagens ainda estão privadas (passo 12): deixar públicas e rodar de novo pelo "Re-run jobs".

Conferir na VM:

```bash
cd ~/commit-to-cloud
docker compose -f compose.yaml -f compose.prod.yaml ps
```

E no navegador: `http://commit-to-cloud.duckdns.org` redireciona para https, e `/grafana` pede login.

## 15. Renovação automática do certificado

Agora que o nginx serve `/.well-known/acme-challenge/`, trocar a renovação para webroot e recarregar o nginx depois de renovar:

```bash
sudo certbot reconfigure --cert-name app --webroot -w /var/www/certbot \
  --deploy-hook "docker exec commit-to-cloud-proxy-1 nginx -s reload"
sudo certbot renew --dry-run
systemctl list-timers | grep certbot
```

## Limpeza (quando o projeto acabar)

1. EC2 > Instances > Terminate.
2. Elastic IPs > Disassociate e depois Release (IP parado é cobrado).
3. Conferir em Volumes e Snapshots se não sobrou nada.
4. Apagar o subdomínio no DuckDNS e os secrets do repositório.
5. Olhar o Billing no mês seguinte.
