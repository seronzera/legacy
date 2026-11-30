// Nome da conta no topo (o "Entrar" vira o username de quem já entrou neste navegador).
try {
  const nome = localStorage.getItem('legacy_sessao_nome');
  if (nome) document.querySelector('[data-conta]').textContent = nome;
} catch { /* sem armazenamento */ }

// Avisos publicados pelo administrador (painel em conta.html): uma faixa logo abaixo do topo, em todas as páginas.
(async () => {
  let lista;
  try {
    const r = await fetch('https://account.legacyengine.com.br/avisos', { signal: AbortSignal.timeout(60000) });
    lista = r.status === 503
      ? [{ nivel: 'alerta', texto: 'Os serviços Legacy estão em manutenção. Sua conta e seus dados continuam guardados.' }]
      : r.ok ? await r.json() : [];
  } catch { return; }
  const topo = document.querySelector('.topo');
  for (const a of lista.slice().reverse()) {
    const d = document.createElement('div');
    d.className = 'faixa-aviso' + (a.nivel === 'alerta' ? ' alerta' : '');
    d.textContent = a.texto;
    topo.after(d);
  }
})();

// Presença: um número aleatório do navegador (sem nome, e-mail ou IP) avisa o servidor a cada minuto que a página
// está aberta, para o painel de administração contar quem está no site agora e os visitantes do dia.
(() => {
  let id;
  try {
    id = localStorage.getItem('legacy_visitante');
    if (!id) localStorage.setItem('legacy_visitante', (id = [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('')));
  } catch { id = [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join(''); }
  const sinal = () => document.visibilityState === 'visible' && fetch('https://account.legacyengine.com.br/presenca', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }), keepalive: true,
  }).catch(() => {});
  sinal();
  setInterval(sinal, 60000);
  document.addEventListener('visibilitychange', sinal);
})();
