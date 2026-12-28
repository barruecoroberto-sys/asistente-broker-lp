// Copia el SDK web de Firebase a public/vendor. Viene armado para cargarse desde
// gstatic.com, así que se cambia esa dirección por el archivo local.
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const from = new URL('../node_modules/firebase/', import.meta.url);
const to = new URL('../public/vendor/', import.meta.url);

await mkdir(to, { recursive: true });
for (const name of ['firebase-app.js', 'firebase-auth.js']) {
  const source = await readFile(new URL(name, from), 'utf8');
  await writeFile(new URL(name, to), source.replace(
    /https:\/\/www\.gstatic\.com\/firebasejs\/[^/"']+\/firebase-app\.js/g, './firebase-app.js',
  ));
}
