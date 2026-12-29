/**
 * Segurança: impede que QUALQUER teste escreva no Supabase de produção.
 * Intercepta todo contexto criado por chromium.launch(): requests *.supabase.co viram um stub vazio.
 * Uso: require('./_no_prod') logo após require('playwright').
 */
const { chromium } = require('playwright');
const orig = chromium.launch.bind(chromium);
chromium.launch = async (...args) => {
  const browser = await orig(...args);
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (opts) => {
    const ctx = await newContext(opts);
    await ctx.route(/supabase\.co/, r => {
      const get = r.request().method() === 'GET';
      r.fulfill({ status: get ? 200 : 201, contentType: 'application/json', body: get ? '[]' : '' });
    });
    return ctx;
  };
  return browser;
};
