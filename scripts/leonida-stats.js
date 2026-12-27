// Statistiques Leonida (téléchargements, abonnements, avis) depuis l'API App Store Connect.
// Le résultat est chiffré avec une clé publique : rien de lisible dans le journal public.
const crypto = require('crypto'), zlib = require('zlib');
const PUB = Buffer.from('LS0tLS1CRUdJTiBQVUJMSUMgS0VZLS0tLS0KTUlJQklqQU5CZ2txaGtpRzl3MEJBUUVGQUFPQ0FROEFNSUlCQ2dLQ0FRRUF3VnpMY2ZHcHhtalpRbUt3S3FhTgowLyt1RkVFNXRUaWZKY29qSW91Wm0zSURRQ0RVZmZpdFZKWXlBbkMzbHlvSFpKUHpWaTJnVURITEtFNkFQYk1YCkRMdnczc2hkTCtjbnFuV3NMeENtTG04dE5MeEtqaEoxSDVCdW5tVUhDaElmZ0tTTmV5c2ZZcHpHd3RXbldqODUKMlNBb1BTRU91cE44cnJzcDJKR29JODc2TWR5REdUM3hMdVgvSzZxSFdoeXpEbDZGWWs3QlYxZmF6bkVyM1JNLwpjMTBVbVFkWWtXZU80cnBTZFFrWGt3ZVRQaUhFSDRCNCttMm94bDMzSHBmZ2x2M0cyMUtvSFYwNlpLM1oyV2JUCnJaeUU0Zm1yQnZkOGV5azZYZUdwaVo2ZDBsazduc0ZkVG84d3FYVVhIMS9qOTZnZXdGRUtIOGo5Q2lQbGFNemEKTndJREFRQUIKLS0tLS1FTkQgUFVCTElDIEtFWS0tLS0tCg==', 'base64').toString();
const APP = '6836866801', VENDOR = process.env.VENDOR || '95185239';
let key = (process.env.KEY || '').trim();
if (!key.includes('BEGIN PRIVATE KEY')) { try { const d = Buffer.from(key, 'base64').toString(); if (d.includes('BEGIN PRIVATE KEY')) key = d } catch (e) {} }
const b = o => Buffer.from(JSON.stringify(o)).toString('base64url');
function tok() { const h = b({ alg: 'ES256', kid: process.env.KID, typ: 'JWT' }), n = Math.floor(Date.now() / 1000), p = b({ iss: process.env.ISS, iat: n, exp: n + 1100, aud: 'appstoreconnect-v1' });
  return h + '.' + p + '.' + crypto.sign('sha256', Buffer.from(h + '.' + p), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url') }
async function api(path, raw) { const r = await fetch('https://api.appstoreconnect.apple.com' + path, { headers: { Authorization: 'Bearer ' + tok(), Accept: raw ? 'application/a-gzip' : 'application/json' } });
  if (!r.ok) return { err: r.status + ' ' + (await r.text()).slice(0, 300) };
  if (raw) return { tsv: zlib.gunzipSync(Buffer.from(await r.arrayBuffer())).toString() };
  return r.json() }
(async () => {
  const out = { genere: new Date().toISOString(), ventes: {}, abonnements: {}, evenements: {}, avis: null, erreurs: [] };
  const today = new Date();
  for (let d = new Date('2026-12-07'); d < today; d.setUTCDate(d.getUTCDate() + 1)) {
    const day = d.toISOString().slice(0, 10);
    const s = await api(`/v1/salesReports?filter[frequency]=DAILY&filter[reportType]=SALES&filter[reportSubType]=SUMMARY&filter[vendorNumber]=${VENDOR}&filter[reportDate]=${day}&filter[version]=1_1`, true);
    if (s.tsv) out.ventes[day] = s.tsv; else out.erreurs.push('ventes ' + day + ' ' + s.err);
    const a = await api(`/v1/salesReports?filter[frequency]=DAILY&filter[reportType]=SUBSCRIPTION&filter[reportSubType]=SUMMARY&filter[vendorNumber]=${VENDOR}&filter[reportDate]=${day}&filter[version]=1_4`, true);
    if (a.tsv) out.abonnements[day] = a.tsv; else out.erreurs.push('abos ' + day + ' ' + a.err);
    const e = await api(`/v1/salesReports?filter[frequency]=DAILY&filter[reportType]=SUBSCRIPTION_EVENT&filter[reportSubType]=SUMMARY&filter[vendorNumber]=${VENDOR}&filter[reportDate]=${day}&filter[version]=1_4`, true);
    if (e.tsv) out.evenements[day] = e.tsv; else out.erreurs.push('evts ' + day + ' ' + e.err);
  }
  const rv = await api(`/v1/apps/${APP}/customerReviews?limit=50&sort=-createdDate`);
  out.avis = rv.data ? rv.data.map(x => x.attributes) : rv.err;
  const z = zlib.gzipSync(JSON.stringify(out));
  const k = crypto.randomBytes(32), iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', k, iv);
  const enc = Buffer.concat([c.update(z), c.final()]);
  const ek = crypto.publicEncrypt({ key: PUB, oaepHash: 'sha256' }, k);
  console.log('STATS_CHIFFREES ' + [ek, iv, c.getAuthTag(), enc].map(x => x.toString('base64')).join('.'));
  console.log('Jours lus :', Object.keys(out.ventes).length, '· erreurs :', out.erreurs.length);
})();
