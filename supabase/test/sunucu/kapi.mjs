// Supabase'in dış kapısının taklidi: /auth, /rest ve /functions isteklerini parçalara dağıtır.
import http from 'node:http';
import { youtube } from './youtube.mjs';

const NEREYE = { auth: [55499, ''], rest: [55430, ''], functions: [55490, ''], videolar: [55491, ''], dosya: [55492, ''], hatirlat: [55493, ''], storage: [55450, ''] };
// Google ve Apple'ın bildirim sunucusunun taklidi: geleni saklar, "bitti" ile biten adres için 410 döner.
const bildirimler = [];
function bildirim(gelen, giden) {
  if (gelen.method === 'GET') return giden.end(JSON.stringify(bildirimler.splice(0)));
  const parca = [];
  gelen.on('data', (p) => parca.push(p)).on('end', () => {
    bildirimler.push({ yol: gelen.url, baslik: gelen.headers, govde: Buffer.concat(parca).toString('base64url') });
    giden.writeHead(gelen.url.endsWith('bitti') ? 410 : 201).end();
  });
}
http.createServer((gelen, giden) => {
  if (gelen.url.startsWith('/bildirim')) return bildirim(gelen, giden);
  if (gelen.url.startsWith('/youtube/')) return youtube(gelen, giden);
  let [, parca, , kalan] = /^\/(\w+)\/v1(\/)?(.*)$/.exec(gelen.url) ?? [];
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
  if (parca !== 'functions' && gelen.method === 'OPTIONS') return giden.writeHead(204, { ...cors, 'access-control-allow-headers': gelen.headers['access-control-request-headers'] ?? '*' }).end();
  if (parca === 'functions' && ['videolar', 'dosya', 'hatirlat'].includes(kalan)) parca = kalan;
  if (!NEREYE[parca]) return giden.writeHead(404).end();
  const istek = http.request(
    { port: NEREYE[parca][0], host: '127.0.0.1', method: gelen.method, path: '/' + kalan, headers: { ...gelen.headers, 'x-forwarded-for': gelen.headers['x-forwarded-for'] ?? '10.0.0.1' } },
    (y) => {
      giden.writeHead(y.statusCode, { ...y.headers, ...(!['functions', 'videolar', 'dosya', 'hatirlat'].includes(parca) && cors) });
      y.pipe(giden);
    },
  );
  istek.on('error', () => giden.writeHead(502).end());
  gelen.pipe(istek);
}).listen(55421, () => console.log('kapı 55421'));
