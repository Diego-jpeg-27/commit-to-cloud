# Lab: cobertura de código com a tarifa telefônica

Prática do seminário **Ferramentas para Cobertura e Qualidade de Código**.

Você vai testar uma função que calcula a tarifa telefônica por faixa de horário e tipo de dia. A ferramenta de cobertura é o **Jest** (que usa o **Istanbul** por dentro).

O lab fica dentro do repositório commit-to-cloud, mas é independente dele: não precisa de Docker nem do resto do projeto, só do Node.

## A regra

| Faixa | Horário | Dia útil | Sáb, dom e feriado |
|------|------|------|------|
| F1 | 00:00 às 05:59 | R$ 0,04 | R$ 0,03 |
| F2 | 06:00 às 17:59 | R$ 0,06 | R$ 0,05 |
| F3 | 18:00 às 23:59 | R$ 0,05 | R$ 0,04 |

O código está em `src/tarifa.js`:

```js
tarifa('10:00', 'seg')        // 0.06
tarifa('03:00', 'dom')        // 0.03
tarifa('10:00', 'qua', true)  // 0.05  (feriado)
```

Os dias são `seg`, `ter`, `qua`, `qui`, `sex`, `sab` e `dom`. Uma hora inválida (ex.: `24:00`) gera o erro `hora invalida`.

## Preparação 

1. Instale o **Node.js 18 ou mais novo** ([nodejs.org](https://nodejs.org)). Para conferir a versão: `node -v`.
2. Baixe o projeto: **[download do ZIP](https://github.com/Diego-jpeg-27/commit-to-cloud/archive/refs/heads/main.zip)**. Extraia o arquivo. Se preferir usar o Git:

   ```sh
   git clone https://github.com/Diego-jpeg-27/commit-to-cloud.git
   ```

3. Abra o terminal na pasta extraída, onde aparece a pasta `lab-tarifa`, e rode:

   ```sh
   cd lab-tarifa
   npm install
   npm test
   ```

Deve aparecer **1 passed**.

## Desafio 1: o que não foi testado? 

```sh
npm run cobertura
```

1. Anote a porcentagem de **% Branch** (ramos).
2. Abra o relatório em `coverage/lcov-report/index.html` e clique em `tarifa.js`.
3. Linhas em **vermelho** nunca rodaram. A marca **I** ou **E** indica um `if` em que só um dos lados foi testado.

**Pergunta:** quais faixas e quais tipos de dia ficaram sem teste?

## Desafio 2: chegar a 100% de ramos 

Em `tests/tarifa.test.js`, escreva os casos de teste usando estas técnicas:

- **Tabela de decisão:** uma combinação de cada coluna (F1/F2/F3 × útil/não útil).
- **Valor limite:** o primeiro e o último minuto de cada faixa (ex.: `05:59` e `06:00`).
- **Classe inválida:** uma hora que não existe.
- Não esqueça do **feriado**.

Dica: `test.each` permite escrever vários casos numa tabela só.

```js
test.each([
  ['00:00', 'dom', 0.03],
  // ...
])('%s de %s custa %s', (hora, dia, esperado) => {
  expect(tarifa(hora, dia)).toBe(esperado);
});
```

Rode `npm run cobertura` de novo até ver **100** em todas as colunas.

## Desafio 3: o teste trapaceiro 

Crie o arquivo `tests/trapaceiro.test.js`:

```js
const { tarifa } = require('../src/tarifa');

test('trapaceiro', () => {
  tarifa('00:00', 'dom');
  tarifa('10:00', 'seg');
  tarifa('20:00', 'sab', true);
  try { tarifa('24:00', 'seg'); } catch {}
  try { tarifa('xx', 'seg'); } catch {}
});
```

Agora **coloque um bug** em `src/tarifa.js`: troque `centavos -= 1` por `centavos -= 2`.

Rode só o trapaceiro e depois todos os testes:

```sh
npx jest trapaceiro --coverage
npx jest
```

**Perguntas:**
- Qual foi a cobertura do trapaceiro? Ele encontrou o bug?
- E os seus testes do desafio 2?
- O que a cobertura mede, e o que ela **não** mede?

Desfaça o bug ao terminar.

## Para saber mais

As mesmas ideias num projeto maior, com Jest e SonarQube: [testes do commit-to-cloud](../docs/testes/README.md).
