// Regenerates lucide.json (and LICENSE) from Lucide; hand-drawn icons live in custom-icons.js. Fetch the two sources first:
//   npm pack lucide-static && tar -xzf lucide-static-*.tgz          # -> ./package (svg data + tags)
//   git clone --depth 1 --filter=blob:none --sparse https://github.com/lucide-icons/lucide
//   git -C lucide sparse-checkout set --no-cone '/icons/*.json' '/categories/*.json'   # categories + aliases
// Then: node import-lucide.js ./package ./lucide && node build.js
import { copyFileSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const [pkg, repo] = process.argv.slice(2);
assert(pkg && repo, 'usage: node import-lucide.js <lucide-static dir> <lucide repo dir>');
const read = f => JSON.parse(readFileSync(f, 'utf8'));

const categories = Object.fromEntries(readdirSync(join(repo, 'categories'))
  .filter(f => f.endsWith('.json'))
  .map(f => [f.slice(0, -5), read(join(repo, 'categories', f)).title]));

const icons = Object.entries(read(join(pkg, 'icon-nodes.json')))
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([name, nodes]) => {
    const meta = read(join(repo, 'icons', `${name}.json`));
    const svg = nodes.map(([tag, attrs]) => `<${tag}${Object.entries(attrs).map(([k, v]) => {
      assert(!/["<>&]/.test(v), `${name}: unsafe attribute value`);
      return ` ${k}="${v}"`;
    }).join('')}/>`).join('');
    return {
      name,
      svg,
      categories: meta.categories.filter(c => c in categories),
      tags: (meta.tags ?? []).filter(t => !t.startsWith('$')), // drop Lucide's internal $group: markers
      aliases: (meta.aliases ?? []).map(a => a.name ?? a),
    };
  });

writeFileSync('lucide.json', `{"categories":${JSON.stringify(categories)},\n"icons":[\n${icons.map(i => JSON.stringify(i)).join(',\n')}\n]}\n`);
copyFileSync(join(pkg, 'LICENSE'), 'LICENSE');
console.log(`imported ${icons.length} icons, ${Object.keys(categories).length} categories`);
