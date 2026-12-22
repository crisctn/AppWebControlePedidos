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
function toast(msg, desfazer) {
  const b = $('toastAcao');
  $('toastTexto').textContent = msg;
  $('toast').classList.remove('hidden');
  b.classList.toggle('hidden', !desfazer);
  b.onclick = () => { $('toast').classList.add('hidden'); desfazer(); };
  clearTimeout(timerToast);
  timerToast = setTimeout(() => $('toast').classList.add('hidden'), desfazer ? 7000 : 3000);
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
// Próxima etapa natural de cada status: [novo status, texto do botão]
const PROXIMO = {
  orcamento: ['confirmado', 'Confirmar pedido'], confirmado: ['producao', 'Iniciar produção'],
  producao: ['pronto', 'Marcar como pronto'], pronto: ['entregue', 'Marcar como entregue']
};
function cartao(p) {
  const tarde = atrasado(p), entrega = p.forma === 'entrega', falta = resto(p), prox = PROXIMO[p.status];
  // Nos grupos "Atrasados" e "Entregues" as datas se misturam, então o cartão mostra o dia.
  const mostraDia = tarde || !aberto(p);
  return `<li class="pedido${tarde ? ' atraso' : ''}" data-id="${esc(p.id)}"><details${abertos.has(p.id) ? ' open' : ''}>
    <summary>
      <span class="hora">${esc(p.hora)}${mostraDia ? `<small>${diaSemana(p.data)} ${dataBR(p.data).slice(0, 5)}</small>` : ''}</span>
      <span class="corpo">
        <span class="nome">${esc(p.nome)}</span>
        <span class="itens">${esc(p.itens.map(i => `${i.quantidade}x ${i.descricao}`).join('\n'))}</span>
        ${p.obs ? `<span class="obs">${esc(p.obs)}</span>` : ''}
        <span class="pe"><span class="selo ${STATUS[p.status][1]}">${STATUS[p.status][0]}</span><span class="forma"><i data-lucide="${entrega ? 'truck' : 'store'}"></i>${entrega ? 'Entrega' : 'Retirada'}</span>${falta ? `<b>falta ${brl(falta)}</b>` : p.total ? '<b class="pago">pago ✓</b>' : '<b>sem valor</b>'}</span>
      </span>
    </summary>
    <div class="detalhes">
      <dl class="contato">
        <div><dt>Telefone</dt><dd>${esc(p.telefone)}</dd></div>
        ${entrega ? `<div><dt>Endereço</dt><dd>${esc(p.endereco)}</dd></div>` : ''}
      </dl>
      <ul class="precos">${p.itens.map(i => `<li><span>${i.quantidade}x ${esc(i.descricao)}</span><span>${brl(i.quantidade * i.valorUnitario)}</span></li>`).join('')}</ul>
      <dl class="valores">
        <div><dt>Total</dt><dd>${brl(p.total)}</dd></div>
        <div><dt>Sinal</dt><dd>${brl(p.sinal)}</dd>${p.dataSinal ? `<dd class="quando">pago em ${dataBR(p.dataSinal)}</dd>` : ''}</div>
        <div><dt>Restante</dt><dd class="${falta ? 'deve' : 'pago'}">${brl(falta)}</dd>${p.recebido ? `<dd class="quando">${brl(p.recebido)} pago${p.dataRecebido ? ` em ${dataBR(p.dataRecebido)}` : ''}</dd>` : ''}</div>
      </dl>
      <div class="situacao">
        <label>Status<select data-acao="status" class="campo">${opcoesStatus(p.status)}</select></label>
        ${prox ? `<button type="button" data-acao="avancar" class="btn bg-terra">${prox[1]}</button>` : ''}
      </div>
      <div class="acoes">
        <a class="btn zap" href="${esc(linkWa(p))}" target="_blank" rel="noopener"><i data-lucide="message-circle"></i>WhatsApp</a>
        <button type="button" data-acao="editar" class="btn"><i data-lucide="pencil"></i>Editar</button>
        ${falta && p.status !== 'orcamento' ? '<button type="button" data-acao="quitar" class="btn"><i data-lucide="wallet"></i>Quitar</button>' : ''}
        ${p.recebido ? '<button type="button" data-acao="desquitar" class="btn">Desfazer quitação</button>' : ''}
      </div>
    </div>
  </details></li>`;
}
function tituloDia(iso) {
  const longo = new Date(iso + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  const ano = iso.slice(0, 4) === hoje().slice(0, 4) ? '' : ` de ${iso.slice(0, 4)}`;
  const data = longo[0].toUpperCase() + longo.slice(1) + ano;
  if (iso === hoje()) return ['Hoje', data];
  if (iso === amanha()) return ['Amanhã', data];
  return [data, ''];
}
function agenda(vis) {
  const grupos = new Map();
  for (const p of vis) {
    const chave = !aberto(p) ? 'entregues' : atrasado(p) ? 'atrasados' : p.data;
    if (!grupos.has(chave)) grupos.set(chave, []);
    grupos.get(chave).push(p);
  }
  return [...grupos].map(([chave, l]) => {
    const [titulo, data] = chave === 'atrasados' ? ['Atrasados', ''] : chave === 'entregues' ? ['Entregues', ''] : tituloDia(chave);
    return `<section class="dia${chave === 'atrasados' ? ' atraso' : ''}"><h2><span>${titulo}${data ? ` <em>${data}</em>` : ''}</span><small>${l.length} ${l.length === 1 ? 'pedido' : 'pedidos'}</small></h2><ul>${l.map(cartao).join('')}</ul></section>`;
  }).join('');
}
const opcoesStatus = s => Object.entries(STATUS).map(([k, [r]]) => `<option value="${k}"${k === s ? ' selected' : ''}>${r}</option>`).join('');

function render() {
  const h = hoje();
  $('hojeTexto').textContent = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  $('rHoje').textContent = pedidos.filter(p => p.data === h && aberto(p)).length;
  $('rAbertos').textContent = pedidos.filter(aberto).length;
  $('rReceber').textContent = brl(pedidos.filter(p => p.status !== 'orcamento').reduce((s, p) => s + resto(p), 0));
  const orc = pedidos.filter(p => p.status === 'orcamento').reduce((s, p) => s + resto(p), 0);
  $('rOrcamentos').textContent = `+ ${brl(orc)} em orçamentos`;
  $('rOrcamentos').classList.toggle('hidden', !orc);
  const na = pedidos.filter(atrasado).length;
  $('rAtrasados').textContent = na === 1 ? '1 pedido atrasado' : `${na} pedidos atrasados`;
  $('rAtrasados').classList.toggle('hidden', !na);
  document.querySelectorAll('.aba').forEach(b => b.setAttribute('aria-pressed', b.dataset.f === filtro));

  const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  const q = norm($('busca').value), digitos = /^[\d\s()+-]+$/.test(q) ? q.replace(/\D/g, '') : '';
  const regra = { todos: () => true, hoje: p => p.data === h, amanha: p => p.data === amanha(), abertos: aberto, entregues: p => !aberto(p) }[filtro];
  // Abertos primeiro (o mais próximo no topo); entregues ao final (o mais recente primeiro).
  const vis = pedidos.filter(p => regra(p) && (norm(p.nome).includes(q) || (digitos && p.telefone.replace(/\D/g, '').includes(digitos))))
    .sort((a, b) => aberto(b) - aberto(a) || (aberto(a) ? momento(a) - momento(b) : momento(b) - momento(a)));
  $('lista').innerHTML = agenda(vis);
  const semNada = { todos: 'Nenhum pedido encontrado.', hoje: 'Nenhuma entrega marcada para hoje.', amanha: 'Nenhuma entrega marcada para amanhã.', abertos: 'Nenhum pedido em aberto.', entregues: 'Nenhum pedido entregue ainda.' };
  $('vazio').textContent = !pedidos.length ? 'Nenhum pedido ainda. Toque em “Novo pedido” para começar.'
    : q ? `Nada encontrado para “${$('busca').value.trim()}” neste filtro.` : semNada[filtro];
  $('vazio').classList.toggle('hidden', vis.length > 0);
  const u = ler(CHAVE_BKP);
  $('ultimoBackup').textContent = u ? `Último backup: ${dataBR(u)}.` : 'Nenhum backup exportado ainda.';
  icones($('lista'));
}
