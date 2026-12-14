#!/bin/sh
# uso: sh scripts/teste-api.sh https://localhost
# CURL_OPTS=-k aceita certificado autoassinado (usado no CI)
set -eu

URL="${1:?informe a URL base, ex: http://localhost}"
CURL="curl -fsS ${CURL_OPTS:-}"

echo "health"
$CURL "$URL/api/health"
echo

host="${URL#https://}"
if [ "$host" != "$URL" ]; then
  echo "redirecionamento de http para https"
  codigo=$(curl -s -o /dev/null -w '%{http_code}' "http://$host/")
  [ "$codigo" = "301" ] || { echo "esperava 301, veio $codigo"; exit 1; }
fi

echo "grafana"
$CURL "$URL/grafana/api/health"
echo

echo "criando servidor de teste"
criado=$($CURL -X POST "$URL/api/servidores" \
  -H 'Content-Type: application/json' \
  -d '{"nome":"teste-pipeline","ip":"10.99.0.1","sistema":"Alpine 3.21","responsavel":"pipeline"}')
echo "$criado"
id=$(echo "$criado" | sed -n 's/.*"id":\([0-9]*\).*/\1/p')
[ -n "$id" ] || { echo "nao veio id na resposta"; exit 1; }

echo "lendo servidor $id"
$CURL "$URL/api/servidores/$id" | grep -q '"nome":"teste-pipeline"'

echo "removendo servidor $id"
$CURL -X DELETE "$URL/api/servidores/$id"

echo "ok"
