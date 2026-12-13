#!/bin/sh
# uso: sh scripts/teste-api.sh http://localhost
set -eu

URL="${1:?informe a URL base, ex: http://localhost}"

echo "health"
curl -fsS "$URL/api/health"
echo

echo "criando servidor de teste"
criado=$(curl -fsS -X POST "$URL/api/servidores" \
  -H 'Content-Type: application/json' \
  -d '{"nome":"teste-pipeline","ip":"10.99.0.1","sistema":"Alpine 3.21","responsavel":"pipeline"}')
echo "$criado"
id=$(echo "$criado" | sed -n 's/.*"id":\([0-9]*\).*/\1/p')
[ -n "$id" ] || { echo "nao veio id na resposta"; exit 1; }

echo "lendo servidor $id"
curl -fsS "$URL/api/servidores/$id" | grep -q '"nome":"teste-pipeline"'

echo "removendo servidor $id"
curl -fsS -X DELETE "$URL/api/servidores/$id"

echo "ok"
