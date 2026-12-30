/* Funções auxiliares: DOM, textos, valores em centavos e datas */
'use strict';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Para buscas: ignora acentos, maiúsculas e espaços nas pontas.
const semAcento = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
// Busca por nome ou, quando só há números, por telefone; serve para pedidos e clientes.
function combinaBusca({ nome, telefone }, busca) {
  const q = semAcento(busca), digitos = /^[\d\s()+-]+$/.test(q) ? q.replace(/\D/g, '') : '';
  return semAcento(nome).includes(q) || (digitos !== '' && telefone.replace(/\D/g, '').includes(digitos));
}
const brl = c => (c / 100).toLocaleString('pt-BR', {style:'currency', currency:'BRL'});
// Valores guardados em centavos. Aceita "150", "150,50", "150.50", "1.250,00" e "1.250". Retorna NaN se inválido.
function centavos(txt) {
  let s = String(txt).replace(/R\$|\s/g, '');
  if (!s) return 0;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  return /^\d+(\.\d{1,2})?$/.test(s) ? Math.round(Number(s) * 100) : NaN;
}
const valorCampo = c => c ? (c / 100).toFixed(2).replace('.', ',') : '';
const isoDia = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const hoje = () => isoDia(new Date());
const amanha = () => { const d = new Date(); d.setDate(d.getDate() + 1); return isoDia(d); };
const momento = p => new Date(`${p.data}T${p.hora}`);
const dataBR = iso => iso.split('-').reverse().join('/');
const diaSemana = iso => new Date(iso + 'T12:00').toLocaleDateString('pt-BR', {weekday:'short'}).replace('.', '');
// "recebido" é o que entrou depois do sinal, ao quitar.
const resto = p => Math.max(p.total - p.sinal - p.recebido, 0);
const aberto = p => p.status !== 'entregue';
const atrasado = p => aberto(p) && momento(p) < new Date();
const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
// Momento de uma alteração, sempre posterior ao da versão alterada, mesmo com o relógio do aparelho atrasado.
const novaVersao = (anterior = 0) => Math.max(Date.now(), anterior + 1);
const textoItens = itens => (Array.isArray(itens) ? itens : [{ descricao: String(itens || ''), quantidade: 1, valorUnitario: 0 }])
  .filter(item => item.descricao)
  .map(item => `${item.quantidade}x ${item.descricao} - ${brl(item.quantidade * item.valorUnitario)}`)
  .join('\n');

// Normaliza um registro vindo do armazenamento ou de um backup; null se inutilizável.
function avisar(msg) { $('aviso').textContent = msg; $('aviso').classList.remove('hidden'); }
