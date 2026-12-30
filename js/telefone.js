/* Máscara de telefone e mensagem de WhatsApp */
'use strict';

function mascaraTel(v) {
  if (v.trim().startsWith('+')) return v;            // internacional: sem máscara
  const d = v.replace(/\D/g, '').slice(0, 11);
  if (d.length <= 2) return d ? '(' + d : '';
  const corte = d.length > 10 ? 7 : 6;                // 11 dígitos: 5+4; até 10: 4+4
  const num = d.slice(2);
  return '(' + d.slice(0, 2) + ') ' + (d.length > corte ? d.slice(2, corte) + '-' + d.slice(corte) : num);
}

function aplicarMascaraTel(campo) {
  campo.addEventListener('input', () => {
    const fim = campo.selectionStart === campo.value.length;
    campo.value = mascaraTel(campo.value);
    if (fim) campo.setSelectionRange(campo.value.length, campo.value.length);
  });
}

function numeroWa(tel) {
  let d = tel.replace(/\D/g, '');
  if (tel.trim().startsWith('+')) return d;
  d = d.replace(/^0+/, '');
  return (d.length === 10 || d.length === 11) ? '55' + d : d;
}

function linkWa(p) {
  const intro = {
    orcamento: 'Segue o orçamento do seu pedido', confirmado: 'Seu pedido está confirmado',
    producao: 'Seu pedido já está em produção', pronto: 'Seu pedido está pronto', entregue: 'Seu pedido consta como entregue'
  }[p.status];
  const l = [`Olá, ${p.nome.trim().split(/\s+/)[0]}! Tudo bem?`, `${intro}:`, '',
  `*Itens:*`, ...textoItens(p.itens).split('\n').map(item => `- ${item}`)];
  if (p.obs) l.push(`*Observações:* ${p.obs}`);
  l.push(`*${p.forma === 'entrega' ? 'Entrega' : 'Retirada'}:* ${dataBR(p.data)} às ${p.hora}`);
  if (p.forma === 'entrega') l.push(`*Endereço:* ${p.endereco}`);
  l.push('', `*Valor total:* ${brl(p.total)}`, `*Sinal pago:* ${brl(p.sinal)}${p.dataSinal ? ` em ${dataBR(p.dataSinal)}` : ''}`,
    ...(p.recebido ? [`*Restante pago:* ${brl(p.recebido)}${p.dataRecebido ? ` em ${dataBR(p.dataRecebido)}` : ''}`] : []),
    `*Restante a pagar:* ${brl(resto(p))}`, '',
    p.status === 'orcamento' ? 'Posso confirmar o pedido para você?' : 'Muito obrigada pela preferência!');
  return `https://wa.me/${numeroWa(p.telefone)}?text=${encodeURIComponent(l.join('\n'))}`;
}
