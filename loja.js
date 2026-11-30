// Loja de assets: lista os assets aprovados (busca e filtro por tipo).
const API = 'https://account.legacyengine.com.br';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
async function carregar() {
  const estado = document.getElementById('estado'), lista = document.getElementById('lista');
  const q = new URLSearchParams({q: document.getElementById('busca').value, tipo: document.getElementById('tipo').value});
  try {
    const r = await fetch(`${API}/assets?${q}`);
    const itens = await r.json();
    estado.textContent = itens.length ? `${itens.length} asset${itens.length > 1 ? 's' : ''}` : 'Nenhum asset encontrado.';
    lista.innerHTML = itens.map(a => `
      <article class="loja-item">
        ${a.imagem && a.imagem.startsWith('https://') ? `<img src="${esc(a.imagem)}" alt="" loading="lazy">` : ''}
        <h3>${esc(a.nome)}</h3>
        <p class="loja-meta">${esc(a.tipo)} · v${esc(a.versao)} · ${esc(a.licenca)} · por ${esc(a.autor)} · ${a.downloads} downloads</p>
        <p>${esc(a.descricao)}</p>
        <code>python3 tools/assets.py instalar ${esc(a.id)}</code>
      </article>`).join('');
  } catch (e) {
    estado.textContent = 'A loja não respondeu agora. Tente de novo em instantes.';
  }
}
document.getElementById('filtros').addEventListener('submit', (e) => { e.preventDefault(); carregar(); });
document.getElementById('tipo').addEventListener('change', carregar);
carregar();
