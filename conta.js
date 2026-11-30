// Conta Legacy no site: as mesmas telas e o mesmo servidor do Legacy Launcher (login, cadastro com código por e-mail,
// username, esqueci a senha, trocar senha, sair, apagar conta). A sessão fica no navegador (localStorage).
const API = 'https://account.legacyengine.com.br';
const CHAVE = 'legacy_sessao';
const $ = (s, r = document) => r.querySelector(s);
let token = ler();
let pendente = null;       // cadastro esperando o código: {email, senha}
let emailRedefinir = '';

function ler() {
  try { return localStorage.getItem(CHAVE); } catch { return null; }
}
function gravar(t, nome) {
  try {
    if (t) localStorage.setItem(CHAVE, t); else localStorage.removeItem(CHAVE);
    if (nome) localStorage.setItem(CHAVE + '_nome', nome); else localStorage.removeItem(CHAVE + '_nome');
  } catch { /* navegador sem armazenamento: a sessão vale só nesta aba */ }
  token = t;
  $('[data-conta]').textContent = nome || 'Entrar';
}

async function chamar(metodo, rota, corpo, segundos = 30) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), segundos * 1000);
  let r;
  try {
    r = await fetch(API + rota, {
      method: metodo, signal: ctl.signal,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: corpo ? JSON.stringify(corpo) : undefined,
    });
  } catch {
    const e = new Error('Sem conexão com o servidor Legacy. Verifique a internet.');
    e.rede = true;
    throw e;
  } finally {
    clearTimeout(t);
  }
  const dados = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = new Error(typeof dados.detail === 'string' ? dados.detail : 'O servidor Legacy recusou o pedido.');
    e.status = r.status;
    throw e;
  }
  return dados;
}

// O servidor (plano grátis) dorme sem uso e leva até ~1 min para acordar.
async function acordarServidor() {
  const inicio = Date.now();
  while (Date.now() - inicio < 90000) {
    try {
      await chamar('GET', '/saude', null, 20);
      return true;
    } catch (e) {
      if (!e.rede) return true;
      $('#texto-conectando').textContent = Date.now() - inicio < 10000 ? '' : 'Quase lá…';
      await new Promise((ok) => setTimeout(ok, 3000));
    }
  }
  return false;
}

function aviso(texto) {
  const t = $('#aviso');
  t.textContent = texto;
  t.hidden = false;
  clearTimeout(aviso.t);
  aviso.t = setTimeout(() => (t.hidden = true), 3500);
}

function passo(id) {
  document.querySelectorAll('.passo').forEach((p) => (p.hidden = p.id !== id));
  if (id !== 'passo-conta') $('#painel-admin').hidden = true;
  const f = $('#' + id);
  const erro = f && $('.erro', f);
  if (erro) erro.textContent = '';
  const campo = f && $('input', f);
  if (campo && id !== 'passo-conta') campo.focus();
}

// Formulário: junta os campos, chama `acao` e mostra o erro do servidor no próprio formulário.
function formulario(id, acao) {
  const f = $('#' + id);
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const botao = $('button[type=submit]', f);
    botao.disabled = true;
    $('.erro', f).textContent = '';
    try {
      await acao(Object.fromEntries(new FormData(f)));
    } catch (e) {
      $('.erro', f).textContent = e.message;
    } finally {
      botao.disabled = false;
    }
  });
}

function mostrarConta(perfil) {
  if (perfil.precisa_username) return passo('passo-username');
  gravar(token, perfil.username);
  $('#c-username').textContent = perfil.username;
  $('#c-email').textContent = perfil.email;
  $('#c-desde').textContent = new Date(perfil.criada * 1000).toLocaleDateString('pt-BR');
  passo('passo-conta');
  chamar('GET', '/eu/novidades').then((n) => ($('#c-novidades').checked = n.inscrito)).catch(() => {});
  if (perfil.admin) abrirAdmin();
}

// ---------------------------------------------------------------- administração (só aparece para administradores;
// o servidor recusa as rotas /admin para qualquer outra conta)
function item(lista, texto, botoes) {
  const li = document.createElement('li');
  const span = document.createElement('span');
  span.textContent = texto;
  li.append(span);
  for (const [rotulo, acao, classe] of botoes) {
    const b = document.createElement('button');
    b.className = 'botao ' + (classe || '');
    b.textContent = rotulo;
    b.onclick = async () => {
      b.disabled = true;
      try { await acao(); } catch (e) { aviso(e.message); b.disabled = false; }
    };
    li.append(b);
  }
  lista.append(li);
}

async function panicoAdmin() {
  const m = await chamar('GET', '/manutencao');
  $('#panico-ligado').hidden = !m.ativo;
  $('#form-panico').hidden = m.ativo;
  $('#panico-ate').textContent = m.ate ? 'até ' + new Date(m.ate * 1000).toLocaleString('pt-BR') : 'até você reativar';
}

async function novidadesAdmin() {
  const r = await chamar('GET', '/admin/novidades');
  $('#novidades-inscritos').textContent = r.inscritos === 1 ? '1 pessoa aceitou receber novidades.' : `${r.inscritos} pessoas aceitaram receber novidades.`;
  const lista = $('#admin-campanhas');
  lista.textContent = '';
  for (const k of r.campanhas)
    item(lista, `${new Date(k.criada * 1000).toLocaleString('pt-BR')} · ${k.assunto} · ${k.enviados} de ${k.total} enviados`
      + (k.falhas ? ` · ${k.falhas} falharam` : ''), []);
}

async function abrirAdmin() {
  $('#painel-admin').hidden = false;
  clearInterval(abrirAdmin.t);
  abrirAdmin.t = setInterval(() => !$('#painel-admin').hidden && resumoAdmin().catch(() => {}), 30000);
  await Promise.all([panicoAdmin(), resumoAdmin(), novidadesAdmin(), avisosAdmin().catch(() => {}), assetsAdmin(), contasAdmin('')])
    .catch((e) => aviso(e.message));
}

async function resumoAdmin() {
  const r = await chamar('GET', '/admin/resumo');
  const sessoes = Object.values(r.sessoes).reduce((a, b) => a + b, 0);
  const cartoes = [['No site agora', r.no_site_agora], ['Visitantes hoje', r.visitantes_hoje], ['Contas', r.contas],
    ['Contas novas em 7 dias', r.contas_7_dias], ['Cadastros sem confirmar', r.cadastros_pendentes],
    ['Logins válidos (30 dias)', sessoes], ['Assets na fila', r.assets_pendentes], ['Downloads de assets', r.downloads_assets]];
  const caixa = $('#admin-resumo');
  caixa.textContent = '';
  for (const [rotulo, valor] of cartoes) {
    const d = document.createElement('div');
    d.innerHTML = '<b></b><span></span>';
    d.querySelector('b').textContent = valor;
    d.querySelector('span').textContent = rotulo;
    caixa.append(d);
  }
}

async function avisosAdmin() {
  const lista = $('#admin-avisos');
  lista.textContent = '';
  for (const a of await chamar('GET', '/avisos'))
    item(lista, (a.nivel === 'alerta' ? '⚠ ' : '') + a.texto, [['Apagar', async () => {
      await chamar('DELETE', '/admin/avisos/' + a.id);
      avisosAdmin();
    }, 'perigo']]);
  if (!lista.children.length) lista.innerHTML = '<li class="dica">Nenhum aviso no ar.</li>';
}

async function assetsAdmin() {
  const lista = $('#admin-assets');
  lista.textContent = '';
  for (const a of await chamar('GET', '/admin/assets'))
    item(lista, `${a.nome} (${a.tipo}, v${a.versao})`, [
      ['Aprovar', async () => { await chamar('POST', `/admin/assets/${a.id}/aprovar`); assetsAdmin(); resumoAdmin(); }, 'primario'],
      ['Recusar', async () => { await chamar('POST', `/admin/assets/${a.id}/recusar`); assetsAdmin(); resumoAdmin(); }, 'perigo']]);
  if (!lista.children.length) lista.innerHTML = '<li class="dica">Nada esperando aprovação.</li>';
}

async function contasAdmin(q) {
  const lista = $('#admin-contas');
  lista.textContent = '';
  for (const c of await chamar('GET', '/admin/contas?q=' + encodeURIComponent(q)))
    item(lista, `${c.username || '(sem username)'} · ${c.email} · ${new Date(c.criada * 1000).toLocaleDateString('pt-BR')}`
      + (c.verificada ? '' : ' · sem confirmar'), []);
  if (!lista.children.length) lista.innerHTML = '<li class="dica">Nenhuma conta encontrada.</li>';
}

function entrou(resposta) {
  gravar(resposta.token);
  mostrarConta(resposta.perfil);
}

document.querySelectorAll('[data-ir]').forEach((b) => b.addEventListener('click', () => passo(b.dataset.ir)));

formulario('passo-login', async (d) => entrou(await chamar('POST', '/sessao/login', { ...d, app: 'site' })));
formulario('passo-cadastro', async (d) => {
  d.novidades = !!d.novidades;
  await chamar('POST', '/conta/cadastro', d);
  pendente = d;
  $('#email-enviado').textContent = d.email;
  passo('passo-codigo');
});
formulario('passo-codigo', async (d) =>
  entrou(await chamar('POST', '/conta/verificar', { email: pendente.email, codigo: d.codigo, senha: pendente.senha, app: 'site' })));
formulario('passo-esqueci', async (d) => {
  await chamar('POST', '/conta/esqueci', d);
  emailRedefinir = d.email;
  $('#email-redefinir').textContent = d.email;
  passo('passo-redefinir');
});
formulario('passo-redefinir', async (d) =>
  entrou(await chamar('POST', '/conta/redefinir', { email: emailRedefinir, codigo: d.codigo, senha: d.senha, app: 'site' })));
formulario('passo-username', async (d) => mostrarConta(await chamar('POST', '/conta/username', d)));
formulario('form-panico', async (d) => {
  if (!confirm('Desligar TODOS os serviços Legacy agora? Ninguém além dos administradores vai conseguir entrar.')) return;
  await chamar('POST', '/admin/manutencao', { senha: d.senha, minutos: d.minutos ? Number(d.minutos) : null });
  $('#form-panico').reset();
  panicoAdmin();
  aviso('Todos os serviços estão fora do ar.');
});
$('#btn-reativar').addEventListener('click', async () => {
  try {
    await chamar('DELETE', '/admin/manutencao');
    panicoAdmin();
    aviso('Tudo reativado.');
  } catch (e) {
    aviso(e.message);
  }
});
$('#btn-tentar-manut').addEventListener('click', () => iniciar());
$('#c-novidades').addEventListener('change', async (e) => {
  try {
    await chamar('PUT', '/eu/novidades', { inscrito: e.target.checked });
    aviso(e.target.checked ? 'Você vai receber as novidades.' : 'Você não vai mais receber novidades.');
  } catch (err) {
    e.target.checked = !e.target.checked;
    aviso(err.message);
  }
});
formulario('form-novidade', async (d) => {
  const r = await chamar('GET', '/admin/novidades');
  if (!confirm(`Enviar "${d.assunto}" para ${r.inscritos} pessoa(s)? Não dá para desfazer.`)) return;
  await chamar('POST', '/admin/novidades', d);
  aviso('Enviando. O andamento aparece na lista.');
  setTimeout(novidadesAdmin, 3000);
});
$('#btn-novidade-teste').addEventListener('click', async () => {
  const f = $('#form-novidade');
  if (!f.reportValidity()) return;
  try {
    const r = await chamar('POST', '/admin/novidades/teste', Object.fromEntries(new FormData(f)));
    aviso('Teste enviado para ' + r.para);
  } catch (e) {
    $('.erro', f).textContent = e.message;
  }
});
formulario('form-aviso', async (d) => {
  await chamar('POST', '/admin/avisos', d);
  $('#form-aviso').reset();
  avisosAdmin();
});
let buscaAdmin;
$('#admin-busca').addEventListener('input', (e) => {
  clearTimeout(buscaAdmin);
  buscaAdmin = setTimeout(() => contasAdmin(e.target.value.trim()).catch((err) => aviso(err.message)), 300);
});
formulario('form-senha', async (d) => {
  await chamar('POST', '/eu/senha', d);
  $('#form-senha').reset();
  aviso('Senha trocada. As outras sessões da conta foram encerradas.');
});

$('#btn-reenviar').addEventListener('click', async () => {
  try {
    await chamar('POST', '/conta/reenviar', pendente);
    aviso('Código reenviado.');
  } catch (e) {
    aviso(e.message);
  }
});
$('#btn-tentar').addEventListener('click', iniciar);
$('#c-sair').addEventListener('click', async () => {
  await chamar('POST', '/sessao/sair').catch(() => {});
  gravar(null);
  passo('passo-inicio');
});
$('#c-apagar').addEventListener('click', () => { $('#form-apagar').hidden = false; $('#form-apagar input').focus(); });
formulario('form-apagar', async (d) => {
  if (!confirm('Apagar a conta Legacy e todos os dados? Isso não pode ser desfeito.')) return;
  await chamar('DELETE', '/conta', d);
  gravar(null);
  passo('passo-inicio');
  aviso('Conta apagada.');
});

async function iniciar() {
  passo('passo-conectando');
  if (!(await acordarServidor())) return passo('passo-offline');
  if (!token) {
    const m = await chamar('GET', '/manutencao').catch(() => ({}));
    return passo(m.ativo ? 'passo-manutencao' : location.hash === '#criar' ? 'passo-cadastro' : 'passo-inicio');
  }
  try {
    const eu = await chamar('GET', '/eu');
    if (eu.visitante) throw new Error();
    mostrarConta(eu);
  } catch (e) {
    if (e.status === 503) return passo('passo-manutencao');  // a sessão continua guardada para quando voltar
    gravar(null);  // sessão vencida ou encerrada em outro lugar
    passo('passo-inicio');
  }
}
iniciar();
