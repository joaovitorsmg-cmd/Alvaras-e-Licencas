/** Aba Renovações: faixas, prazos da planilha, janela p/ Aprovado, CSV com 0 */
const { chromium } = require('playwright');
require('./_no_prod'); // nunca escrever no Supabase de produção
const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '../index.html');
let fail = 0;
const ok = (n, c, d = '') => { if (!c) fail++; console.log(`${c ? '✔' : '✘'} ${n}${d ? ' — ' + d : ''}`); };
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--allow-file-access-from-files', '--no-sandbox'] });
  const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(URL);
  await p.waitForFunction(() => document.querySelectorAll('#mainTbody tr').length > 0, { timeout: 10000 });
  const r = await p.evaluate(() => {
    const iso = d => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
    const mk = (docKey, dias) => { const d = new Date(); d.setHours(0,0,0,0); d.setDate(d.getDate() + dias);
      return deriveRegistro({ id: 'x', filialId: 1, docKey, docNome: docKey, status: 'Aprovado', dataVencimento: iso(d) }); };
    return {
      renasem: mk('LICENCA RENASEM', 100), bomb: mk('ALVARA DO CORPO DE BOMBEIROS', 100), venc: mk('ALVARA MUNICIPAL (PREFEITURA)', -5),
      prox: mk('ALVARA MUNICIPAL (PREFEITURA)', 45), iniciar: mk('LICENCA SECRETARIA DE MEIO AMBIENTE', 100), agora: mk('LICENCA IBAMA', 5),
      sem: mk('LICENCA ESTADUAL PARA SEMENTES', 5), desconhecido: mk('DOC QUE NAO EXISTE', 5),
    };
  });
  ok('RENASEM 120d → aprovado em janela (iniciar)', r.renasem.faixaRenov === 'iniciar' && r.renasem.emJanelaRenovacao);
  ok('Bombeiros 100d → fora da janela de 90d, abre em até 30d', !r.bomb.emJanelaRenovacao && r.bomb.faixaRenov === 'proximo');
  ok('Vencido', r.venc.faixaRenov === 'vencido');
  ok('Município 45d → abre em até 30d', r.prox.faixaRenov === 'proximo');
  ok('Meio ambiente 100d → iniciar', r.iniciar.faixaRenov === 'iniciar');
  ok('IBAMA 5d → agora', r.agora.faixaRenov === 'agora');
  ok('Sementes (substituída) sem cobrança', r.sem.faixaRenov === null);
  ok('Doc sem prazo na planilha não gera faixa', r.desconhecido.faixaRenov === null);
  await p.click('[data-tab="renovacoes"]');
  const cards = await p.$$eval('#rnKpis .kpi-card', e => e.length);
  ok('5 cards (4 faixas + total)', cards === 5);
  ok('Cards da faixa "Em breve"', await p.$eval('#rnKpis', e => /EM BREVE/i.test(e.innerText) && /janela abre em até 30 dias/.test(e.innerText)));
  const total = +(await p.$eval('#rnKpis .kpi-card:last-child .kpi-value', e => e.textContent));
  await p.click('#rnKpis .kpi-card:nth-child(2)');
  const linhas = await p.$$eval('#rnTbody tr', e => e.length);
  ok('Filtro por faixa reduz a tabela', linhas > 0 && linhas <= total, `${linhas}/${total}`);
  await p.selectOption('#rnGroup', 'auditor');
  ok('Agrupar por auditor cria cabeçalhos', (await p.$$eval('#rnTbody tr td[colspan="10"]', e => e.length)) > 0);
  const dl = p.waitForEvent('download'); await p.click('#tab-renovacoes >> text=CSV Cobrança');
  await p.selectOption('#rnGroup', '');
  const nObrig = await p.$$eval('#rnTbody tr', e => e.length);
  await p.selectOption('#rnObrig', '1');
  ok('Filtro Somente obrigatórios', (await p.$$eval('#rnTbody tr .obrig-badge', e => e.length)) === (await p.$$eval('#rnTbody tr', e => e.length)) && (await p.$$eval('#rnTbody tr', e => e.length)) <= nObrig);
  await p.selectOption('#rnObrig', '0');
  ok('Filtro Não obrigatórios', (await p.$$eval('#rnTbody tr .obrig-badge', e => e.length)) === 0);
  await p.click('#tab-renovacoes >> text=Limpar');
  await p.click('#rnPillNorte');
  ok('Pill Norte filtra por região', await p.evaluate(() => rnFiltered(false).every(r => r.branch.regiao === 'NORTE')));
  await p.click('#rnPillAll');
  await p.fill('#rnBusca', 'ibama');
  ok('Busca por texto', await p.evaluate(() => rnFiltered(false).length > 0 && rnFiltered(false).every(r => /IBAMA/.test(r.docNome))));
  await p.fill('#rnBusca', '');
  await p.click('#rnTable th[data-rn="venc"]');
  ok('Ordenar por vencimento', await p.evaluate(() => { const v = rnSortList(rnFiltered(false), '').map(r => r.dataVencimento); return v.every((x, i) => !i || v[i - 1] <= x); }));
  await p.selectOption('#rnAuditor', '__none');
  ok('Filtro (Sem auditor)', await p.evaluate(() => rnFiltered(false).every(r => !r.branch.auditor)));
  await p.click('#tab-renovacoes >> text=Limpar');
  ok('CSV gerado', (await dl).suggestedFilename() === 'renovacoes_cobranca.csv');
  ok('esc escapa apóstrofo', await p.evaluate(() => esc("D'Ávila") === 'D&#39;Ávila'));
  ok('Sem erros de JS', errs.length === 0, errs.join(';'));
  await b.close(); process.exit(fail ? 1 : 0);
})();
