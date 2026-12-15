/* Interface: ícones, avisos, perguntas, cartões da agenda e renderização */
'use strict';

const icones = (raiz = document) => raiz.querySelectorAll('i[data-lucide]').forEach(el => {
  const t = document.createElement('template');
  t.innerHTML = ICONES[el.dataset.lucide] || '';
  const svg = t.content.querySelector('svg');
  if (!svg) return;
  svg.setAttribute('class', 'w-5 h-5 shrink-0 ' + el.className);
  svg.setAttribute('aria-hidden', 'true');
  el.replaceWith(svg);
});

let timerToast;
function toast(msg) {
  $('toast').textContent = msg; $('toast').classList.remove('hidden');
  clearTimeout(timerToast); timerToast = setTimeout(() => $('toast').classList.add('hidden'), 3000);
}

function perguntar(texto, opcoes) {
  return new Promise(ok => {
    const d = $('pergunta'); let escolha = null;
    $('perguntaTexto').textContent = texto;
    $('perguntaBotoes').replaceChildren(...[...opcoes, ['Cancelar', null, 'btn-leve']].map(([r, v, c]) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'btn ' + c; b.textContent = r;
      b.onclick = () => { escolha = v; d.close(); };
      return b;
    }));
    d.returnValue = '';
    d.addEventListener('close', () => ok(escolha), { once: true });
    d.showModal();
  });
}

const abertos = new Set();
function cartao(p) {
  const tarde = atrasado(p), entrega = p.forma === 'entrega';
  return `<li class="pedido${tarde ? ' atraso' : ''}" data-id="${esc(p.id)}"><details${abertos.has(p.id) ? ' open' : ''}>
    <summary>
      <span class="hora">${p.hora}${tarde ? `<small>${dataBR(p.data).slice(0, 5)}</small>` : ''}</span>
      <span class="corpo">
        <span class="linha"><span class="nome">${esc(p.nome)}</span><span class="selo ${STATUS[p.status][1]}">${STATUS[p.status][0]}</span></span>
        <span class="itens">${esc(p.itens)}</span>
        ${p.obs ? `<span class="obs"><b>Obs:</b> ${esc(p.obs)}</span>` : ''}
        <span class="linha pe"><span class="forma"><i data-lucide="${entrega ? 'truck' : 'store'}"></i>${entrega ? 'Entrega' : 'Retirada'}</span>${resto(p) ? `<b>falta ${brl(resto(p))}</b>` : '<b class="pago">pago ✓</b>'}</span>
      </span>
    </summary>
    <div class="detalhes">
      <dl class="contato">
        <div><dt>Telefone</dt><dd>${esc(p.telefone)}</dd></div>
        ${entrega ? `<div><dt>Endereço</dt><dd>${esc(p.endereco)}</dd></div>` : ''}
      </dl>
      <dl class="valores">
        <div><dt>Total</dt><dd>${brl(p.total)}</dd></div>
        <div><dt>Sinal</dt><dd>${brl(p.sinal)}</dd></div>
        <div><dt>Restante</dt><dd class="${resto(p) ? 'deve' : 'pago'}">${brl(resto(p))}</dd></div>
        <div class="st"><dt>Status</dt><dd><select data-acao="status" class="campo" aria-label="Status do pedido">${opcoesStatus(p.status)}</select></dd></div>
      </dl>
      <div class="acoes">
        <a class="btn zap" href="${esc(linkWa(p))}" target="_blank" rel="noopener"><i data-lucide="message-circle"></i>WhatsApp</a>
        <button data-acao="editar" class="btn"><i data-lucide="pencil"></i>Editar</button>
        ${resto(p) && p.status !== 'orcamento' ? '<button data-acao="quitar" class="btn"><i data-lucide="wallet"></i>Quitar</button>' : ''}
      </div>
    </div>
  </details></li>`;
}
function tituloDia(iso) {
  const d = new Date(iso + 'T12:00'), n = new Date(); const h = isoDia(n); n.setDate(n.getDate() + 1);
  const semana = d.toLocaleDateString('pt-BR', { weekday: 'long' }).replace('-feira', '');
  if (iso === h) return `Hoje, ${semana} ${d.getDate()}`;
  if (iso === isoDia(n)) return `Amanhã, ${semana} ${d.getDate()}`;
  const ano = d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' };
  const t = `${semana}, ${d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', ...ano })}`;
  return t[0].toUpperCase() + t.slice(1);
}
function agenda(vis) {
  const grupos = new Map();
  for (const p of vis) {
    const t = atrasado(p) ? 'Atrasados' : (aberto(p) ? tituloDia(p.data) : 'Entregues: ' + tituloDia(p.data).toLowerCase());
    if (!grupos.has(t)) grupos.set(t, []);
    grupos.get(t).push(p);
  }
  return [...grupos].map(([t, l]) => `<section class="dia${t === 'Atrasados' ? ' atraso' : ''}"><h2>${t}<small>${l.length} ${l.length === 1 ? 'pedido' : 'pedidos'}</small></h2><ul>${l.map(cartao).join('')}</ul></section>`).join('');
}
const opcoesStatus = s => Object.entries(STATUS).map(([k, [r]]) => `<option value="${k}"${k === s ? ' selected' : ''}>${r}</option>`).join('');

function render() {
  const h = hoje();
  $('hojeTexto').textContent = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  $('rHoje').textContent = pedidos.filter(p => p.data === h && aberto(p)).length;
  $('rAbertos').textContent = pedidos.filter(aberto).length;
  $('rReceber').textContent = brl(pedidos.filter(p => p.status !== 'orcamento').reduce((s, p) => s + resto(p), 0));
  const orc = pedidos.filter(p => p.status === 'orcamento').reduce((s, p) => s + resto(p), 0);
  $('rOrcamentos').textContent = `Fora da soma: ${brl(orc)} em orçamentos`;
  $('rOrcamentos').classList.toggle('hidden', !orc);
  const na = pedidos.filter(atrasado).length;
  $('rAtrasados').textContent = na === 1 ? '1 pedido atrasado' : `${na} pedidos atrasados`;
  $('rAtrasados').classList.toggle('hidden', !na);
  document.querySelectorAll('.aba').forEach(b => b.setAttribute('aria-pressed', b.dataset.f === filtro));

  const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  const q = norm($('busca').value);
  const regra = { todos: () => true, hoje: p => p.data === h, amanha: p => p.data === amanha(), abertos: aberto, entregues: p => !aberto(p) }[filtro];
  // Abertos primeiro (o mais próximo no topo); entregues ao final (o mais recente primeiro).
  const vis = pedidos.filter(p => regra(p) && norm(p.nome).includes(q))
    .sort((a, b) => aberto(b) - aberto(a) || (aberto(a) ? momento(a) - momento(b) : momento(b) - momento(a)));
  $('lista').innerHTML = agenda(vis);
  $('vazio').textContent = pedidos.length ? 'Nenhum pedido encontrado neste filtro.' : 'Nenhum pedido ainda. Toque em “Novo pedido” para começar.';
  $('vazio').classList.toggle('hidden', vis.length > 0);
  const u = ler(CHAVE_BKP);
  $('ultimoBackup').textContent = u ? `Último backup: ${dataBR(u)}.` : 'Nenhum backup exportado ainda.';
  icones($('lista'));
}
