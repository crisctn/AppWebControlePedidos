/* Validação dos registros e persistência no localStorage; estado dos pedidos */
'use strict';

function validar(p) {
  if (!p || typeof p !== 'object') return null;
  const txt = v => typeof v === 'string' ? v : '';
  if (!txt(p.nome).trim() || !/^\d{4}-\d{2}-\d{2}$/.test(p.data) || !/^\d{2}:\d{2}$/.test(p.hora)) return null;
  const n = v => Number.isFinite(v) && v >= 0 ? Math.round(v) : 0;
  if (isNaN(new Date(`${p.data}T${p.hora}`))) return null;
  let itens;
  if (Array.isArray(p.itens)) {
    itens = p.itens.map(item => {
      const it = {
        descricao: txt(item && item.descricao).trim(),
        quantidade: Math.max(1, Math.round(n(item && item.quantidade))),
        valorUnitario: n(item && item.valorUnitario)
      };
      // Produto do cadastro; pedidos anteriores ao cadastro não o têm.
      const produtoId = txt(item && item.produtoId);
      return produtoId ? { produtoId, ...it } : it;
    }).filter(item => item.descricao);
  } else if (txt(p.itens).trim()) {
    itens = [{ descricao: txt(p.itens).trim(), quantidade: 1, valorUnitario: n(p.total) }];
  } else {
    itens = [];
  }
  const total = itens.length
    ? itens.reduce((soma, item) => soma + item.quantidade * item.valorUnitario, 0)
    : n(p.total);
  return { id: txt(p.id) || novoId(), nome: txt(p.nome), telefone: txt(p.telefone), data: p.data, hora: p.hora,
    itens, obs: txt(p.obs), total, sinal: n(p.sinal),
    dataSinal: n(p.sinal) && /^\d{4}-\d{2}-\d{2}$/.test(p.dataSinal) ? p.dataSinal : '',
    recebido: n(p.recebido),
    dataRecebido: n(p.recebido) && /^\d{4}-\d{2}-\d{2}$/.test(p.dataRecebido) ? p.dataRecebido : '',
    forma: p.forma === 'entrega' ? 'entrega' : 'retirada', endereco: txt(p.endereco),
    status: Object.hasOwn(STATUS, p.status) ? p.status : 'orcamento', atualizado: n(p.atualizado) };
}

const ler = k => { try { return localStorage.getItem(k); } catch { return null; } };
function carregar() {
  let bruto;
  try { bruto = localStorage.getItem(CHAVE); }
  catch { avisar('Este navegador não permite salvar dados aqui. Abra o arquivo no Chrome, fora do modo anônimo.'); return []; }
  if (!bruto) return [];
  try {
    const arr = JSON.parse(bruto);
    if (!Array.isArray(arr)) throw 0;
    const bons = arr.map(validar).filter(Boolean);
    if (bons.length !== arr.length) throw bons;
    return bons;
  } catch (e) {
    try { localStorage.setItem(CHAVE + '.danificado.' + Date.now(), bruto); } catch {}
    avisar('Parte dos dados salvos não pôde ser lida. Uma cópia foi preservada no navegador; restaure seu último backup.');
    return Array.isArray(e) ? e : [];
  }
}
// Pedidos excluídos neste aparelho ({ id: momento da exclusão }), para não voltarem ao juntar um backup antigo.
function lerExcluidos() {
  try {
    const o = JSON.parse(ler(CHAVE_EXCLUIDOS));
    return new Map(o && typeof o === 'object' ? Object.entries(o) : []);
  } catch { return new Map(); }
}
function gravarExcluidos(mapa) {
  try { localStorage.setItem(CHAVE_EXCLUIDOS, JSON.stringify(Object.fromEntries(mapa))); } catch {}
}

let pedidos = carregar(), filtro = 'todos', editando = null;

function gravarPedidos() {
  try { localStorage.setItem(CHAVE, JSON.stringify(pedidos)); return true; }
  catch { avisar('ATENÇÃO: não foi possível salvar no navegador. Exporte um backup agora para não perder os pedidos.'); return false; }
}
// Grava uma alteração feita neste aparelho e a encaminha ao servidor, se houver.
function salvar() {
  const ok = gravarPedidos();
  if (ok) agendarSincronizacao();
  return ok;
}
