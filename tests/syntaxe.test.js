// La syntaxe de tous les modules de la page, analysés comme modules ES sans être exécutés.
// (node --check ne suffit pas : sur un fichier qui contient des import, Node 24 ne signale pas certaines erreurs de syntaxe.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const web = fileURLToPath(new URL('../web/', import.meta.url));
const verificateur = `
  import { readFileSync } from 'node:fs';
  import vm from 'node:vm';
  const fautes = [];
  for (const f of process.argv.slice(1)) {
    try { new vm.SourceTextModule(readFileSync(f, 'utf8'), { identifier: f }); } catch (e) { fautes.push(f.split('/').pop() + ' : ' + e.message); }
  }
  console.log(JSON.stringify(fautes));
`;

test('syntaxe des modules de web/', () => {
  const fichiers = readdirSync(web).filter(f => f.endsWith('.js')).map(f => web + f);
  const r = spawnSync(process.execPath, ['--experimental-vm-modules', '--no-warnings', '--input-type=module', '-e', verificateur, ...fichiers],
    { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout), []);
  assert.ok(fichiers.length > 10);
});
