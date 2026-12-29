/** Sincronização com Supabase (PostgREST simulado via route): carga, merge, grava só o que mudou, zerar */
const { chromium } = require('playwright');
require('./_no_prod'); // nunca escrever no Supabase de produção
const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '../index.html');
let fail = 0;
const ok = (n, c, d = '') => { if (!c) fail++; console.log(`${c ? '✔' : '✘'} ${n}${d ? ' — ' + d : ''}`); };
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--allow-file-access-from-files', '--no-sandbox'] });
  const ctx = await b.newContext(); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  const db = { ov: { '1': { justificativa: 'nuvem', updatedAt: '2026-01-01T00:00:00Z' } }, au: [{ id: 'a1', ts: '2026-01-01T00:00:00Z', action: 'edit' }], meta: [] };
  const writes = [];
  await p.route('**/rest/v1/**', async r => {
    const u = new globalThis.URL(r.request().url()), t = u.pathname.split('/').pop(), m = r.request().method();
    const j = body => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    if (m === 'GET') return j(t === 'alvaras_overrides' ? Object.entries(db.ov).map(([reg_id, data]) => ({ reg_id, data })) : t === 'alvaras_audit' ? db.au.map(data => ({ id: data.id, data })) : db.meta);
    const body = r.request().postDataJSON(); writes.push({ m, t, body });
    if (m === 'POST' && t === 'alvaras_overrides') body.forEach(x => db.ov[x.reg_id] = x.data);
    if (m === 'POST' && t === 'alvaras_audit') body.forEach(x => db.au.push(x.data));
    if (m === 'DELETE') { if (t === 'alvaras_overrides') db.ov = {}; if (t === 'alvaras_audit') db.au = []; }
    r.fulfill({ status: 201, body: '' });
  });
  // navegador com edição local que a nuvem não tem
  await p.addInitScript(() => { if (!localStorage.getItem('seed')) { localStorage.setItem('seed', '1');
    localStorage.setItem('painelLic_overrides', JSON.stringify({ '2': { justificativa: 'local', updatedAt: '2026-02-01T00:00:00Z' } }));
    localStorage.setItem('painelLic_auditLog', JSON.stringify([{ id: 'l1', ts: '2026-02-01T00:00:00Z', action: 'edit' }])); } });
  await p.goto(URL);
  await p.waitForFunction(() => document.querySelectorAll('#mainTbody tr').length > 0 && syncState === 'synced', { timeout: 10000 });
  ok('Carregou overrides da nuvem + local', await p.evaluate(() => Object.keys(overrides).sort().join() === '1,2'));
  ok('Auditoria = união por id', await p.evaluate(() => auditLog.map(e => e.id).sort().join() === 'a1,l1'));
  ok('Edição só-local foi enviada à nuvem (nada se perde)', db.ov['2'] && db.au.some(x => x.id === 'l1'));
  ok('Não reenviou o que já estava na nuvem', !writes.some(w => w.t === 'alvaras_overrides' && w.body.some(x => x.reg_id === '1')));
  writes.length = 0;
  const id = await p.evaluate(() => activeDados.registros[0].id);
  await p.evaluate(id => { openEditModal(id); document.getElementById('popJust').value = 'nova'; saveEdit(); }, id);
  await p.waitForFunction(() => syncState === 'synced' && !syncTimer || true); await p.waitForTimeout(2200);
  const wOv = writes.filter(w => w.t === 'alvaras_overrides'), wAu = writes.filter(w => w.t === 'alvaras_audit');
  ok('Editar grava só 1 linha em alvaras_overrides', wOv.length === 1 && wOv[0].body.length === 1 && wOv[0].body[0].reg_id === String(id));
  ok('Auditoria nova gravada (1 evento)', wAu.length === 1 && wAu[0].body.length === 1);
  p.once('dialog', d => d.accept());
  writes.length = 0;
  await p.evaluate(() => zerarPainel()); await p.waitForTimeout(500);
  ok('Zerar apaga overrides/auditoria e registra zerado_em', writes.some(w => w.m === 'DELETE' && w.t === 'alvaras_overrides') && writes.some(w => w.m === 'DELETE' && w.t === 'alvaras_audit') && writes.some(w => w.t === 'alvaras_meta' && w.body[0].key === 'zerado_em') && Object.keys(db.ov).length === 0);
  ok('Sem erros de JS', errs.length === 0, errs.join(';'));
  await b.close(); process.exit(fail ? 1 : 0);
})();
