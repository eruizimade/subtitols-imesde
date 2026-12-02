// Posa la icona de l'app al dia sense reinstal·lar-la.
//
// La icona va dins de la carcassa (Contents/Resources/electron.icns), que les actualitzacions no toquen.
// En comptes de reescriure-la (trencaria la signatura i macOS tornaria a demanar el micròfon i el Clauer),
// se li posa una icona personalitzada, com quan s'enganxa una icona a «Obtenir informació» del Finder:
// queda fora de Contents/, la signatura continua sent vàlida i el CDHash no canvia.
// El Finder, el Launchpad i el Dock la mostren (el Dock, a partir de la pròxima vegada que s'obri l'app).
//
// No fa res fora de l'app (node server.mjs), ni si l'app ja porta la icona bona (instal·lació nova),
// ni si ja s'ha fet abans. Si falla, només ho diu al registre.
import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));

const JXA = `ObjC.import('AppKit');
function run(a) {
  const img = $.NSImage.alloc.initWithContentsOfFile(a[0]);
  if (!img || img.isNil()) return 'no-img';
  return $.NSWorkspace.sharedWorkspace.setIconForFileOptions(img, a[1], 0) ? 'ok' : 'no';
}`;

const sha = (f) => { try { return crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex'); } catch { return null; } };

export function posaIcona({ dataDir, log = console.log } = {}) {
  if (process.platform !== 'darwin') return;
  const icona = path.join(DIR, 'icona.icns');
  const app = (process.execPath.match(/^(.*?\.app)\//) || [])[1];
  const want = sha(icona);
  if (!app || !want || !dataDir) return;
  // l'app ja porta aquesta icona de sèrie: no cal res
  if (sha(path.join(app, 'Contents', 'Resources', 'electron.icns')) === want) return;
  const marca = path.join(dataDir, 'icona-posada.json');
  try {
    const m = JSON.parse(fs.readFileSync(marca, 'utf8'));
    if (m.sha === want && m.app === app && fs.existsSync(path.join(app, 'Icon\r'))) return;
  } catch {}
  execFile('/usr/bin/osascript', ['-l', 'JavaScript', '-e', JXA, icona, app], { timeout: 15000 }, (err, out) => {
    const r = String(out || '').trim();
    if (err || r !== 'ok') { log(`· no s'ha pogut posar la icona nova a l'app (${err ? err.message : r})`); return; }
    try { fs.writeFileSync(marca, JSON.stringify({ sha: want, app, at: new Date().toISOString() }, null, 2)); } catch {}
    log('· icona nova posada a l’app');
  });
}
