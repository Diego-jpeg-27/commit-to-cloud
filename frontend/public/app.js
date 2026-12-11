const API = '/api/servidores';
const CAMPOS = ['nome', 'ip', 'sistema', 'status', 'responsavel'];
const ROTULOS = ['Nome', 'IP', 'Sistema', 'Status', 'Responsavel'];
const NOMES_STATUS = { ativo: 'Ativo', manutencao: 'Em manutencao', inativo: 'Inativo' };

const form = document.getElementById('form');
const lista = document.getElementById('lista');
const erro = document.getElementById('erro');
const cancelar = document.getElementById('cancelar');
const salvar = document.getElementById('salvar');
const tituloForm = document.getElementById('titulo-form');
const busca = document.getElementById('busca');
const vazio = document.getElementById('vazio');

let servidores = [];

async function requisicao(url, opcoes = {}) {
  const res = await fetch(url, {
    ...opcoes,
    headers: { 'Content-Type': 'application/json' },
  });
  if (res.status === 204) return null;
  const corpo = await res.json();
  if (!res.ok) throw new Error(corpo.erros ? corpo.erros.join(', ') : corpo.erro);
  return corpo;
}

function celula(texto, rotulo, classe) {
  const td = document.createElement('td');
  td.textContent = texto;
  td.dataset.l = rotulo;
  if (classe) td.className = classe;
  return td;
}

function botao(texto, classe, acao) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = texto;
  if (classe) b.className = classe;
  b.addEventListener('click', acao);
  return b;
}

function linha(s) {
  const tr = document.createElement('tr');
  tr.append(
    celula(s.nome, ROTULOS[0], 'nome'),
    celula(s.ip, ROTULOS[1], 'ip'),
    celula(s.sistema, ROTULOS[2])
  );

  const tdStatus = celula('', ROTULOS[3]);
  const badge = document.createElement('span');
  badge.className = `status ${s.status}`;
  badge.textContent = NOMES_STATUS[s.status] || s.status;
  tdStatus.append(badge);
  tr.append(tdStatus, celula(s.responsavel, ROTULOS[4]));

  const acoes = document.createElement('td');
  acoes.className = 'acoes';
  acoes.append(
    botao('Editar', '', () => editar(s)),
    botao('Remover', 'perigo', () => remover(s))
  );
  tr.append(acoes);
  return tr;
}

function contar() {
  const total = { ativo: 0, manutencao: 0, inativo: 0 };
  for (const s of servidores) total[s.status]++;
  document.getElementById('n-total').textContent = servidores.length;
  for (const status in total) {
    document.getElementById(`n-${status}`).textContent = total[status];
  }
}

function mostrar() {
  const termo = busca.value.trim().toLowerCase();
  const filtrados = servidores.filter((s) =>
    [s.nome, s.ip, s.responsavel, s.sistema].some((v) => v.toLowerCase().includes(termo))
  );
  lista.replaceChildren(...filtrados.map(linha));

  vazio.hidden = filtrados.length > 0;
  vazio.textContent = servidores.length
    ? 'Nenhum servidor encontrado para essa busca.'
    : 'Nenhum servidor cadastrado ainda. Use o formulario ao lado para adicionar o primeiro.';
}

async function carregar() {
  try {
    servidores = await requisicao(API);
    contar();
    mostrar();
  } catch {
    erro.textContent = 'Nao foi possivel carregar a lista.';
  }
}

function limpar() {
  form.reset();
  document.getElementById('id').value = '';
  tituloForm.textContent = 'Novo servidor';
  salvar.textContent = 'Cadastrar';
  cancelar.hidden = true;
  erro.textContent = '';
}

function editar(s) {
  document.getElementById('id').value = s.id;
  for (const campo of CAMPOS) document.getElementById(campo).value = s[campo];
  tituloForm.textContent = `Editando ${s.nome}`;
  salvar.textContent = 'Salvar alteracoes';
  cancelar.hidden = false;
  erro.textContent = '';
  document.getElementById('nome').focus();
}

async function remover(s) {
  if (!confirm(`Remover ${s.nome} do inventario?`)) return;
  try {
    await requisicao(`${API}/${s.id}`, { method: 'DELETE' });
    if (document.getElementById('id').value === String(s.id)) limpar();
    carregar();
  } catch (e) {
    erro.textContent = e.message;
  }
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const dados = {};
  for (const campo of CAMPOS) dados[campo] = document.getElementById(campo).value;
  const id = document.getElementById('id').value;

  try {
    if (id) {
      await requisicao(`${API}/${id}`, { method: 'PUT', body: JSON.stringify(dados) });
    } else {
      await requisicao(API, { method: 'POST', body: JSON.stringify(dados) });
    }
    limpar();
    carregar();
  } catch (err) {
    erro.textContent = err.message;
  }
});

cancelar.addEventListener('click', limpar);
busca.addEventListener('input', mostrar);

async function verificarSaude() {
  const saude = document.getElementById('saude');
  try {
    await requisicao('/api/health');
    saude.textContent = 'API online';
    saude.className = 'saude ok';
  } catch {
    saude.textContent = 'API fora do ar';
    saude.className = 'saude falha';
  }
}

verificarSaude();
carregar();
