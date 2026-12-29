// Merges lucide.json with custom-icons.js, validates every icon, and writes
// dist/icons.json (the merged data the site reads), dist/index.js (React components) and dist/index.d.ts.
// Run: node build.js
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import * as custom from './custom-icons.js';

const TAGS = new Set(['path', 'circle', 'rect', 'line', 'polyline', 'polygon', 'ellipse']);
const ATTRS = new Set(['d', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'width', 'height', 'points', 'fill']);
const pascal = name => name.replace(/(^|-)(\w)/g, (_, __, c) => c.toUpperCase());

// '<path d="M5 12h14"/>' -> [['path', { d: 'M5 12h14' }]]; throws on anything it can't read.
function parse(name, body) {
  const nodes = [...body.matchAll(/<(\w+)((?: [\w-]+="[^"]*")*)\/>/g)];
  assert.equal(nodes.map(m => m[0]).join(''), body, `${name}: body has markup outside <tag .../> elements`);
  return nodes.map(([, tag, attrs]) => {
    assert(TAGS.has(tag), `${name}: unsupported tag <${tag}>`);
    const a = Object.fromEntries([...attrs.matchAll(/([\w-]+)="([^"]*)"/g)].map(m => [m[1], m[2]]));
    for (const k in a) assert(ATTRS.has(k), `${name}: unsupported attribute ${k}`);
    return [tag, a];
  });
}

const lucide = JSON.parse(readFileSync('lucide.json', 'utf8'));
const categories = { ...lucide.categories, ...custom.categories };
for (const [cat, names] of Object.entries(custom.members)) for (const n of names) {
  const icon = lucide.icons.find(i => i.name === n);
  assert(icon, `custom-icons.js: ${cat} lists unknown Lucide icon ${n}`);
  icon.categories.push(cat);
}
const icons = [...lucide.icons, ...custom.icons].sort((a, b) => a.name.localeCompare(b.name));
const exported = new Map(); // export name -> icon that owns it
const claim = (id, name) => { assert(!exported.has(id), `${name}: export ${id} already used by ${exported.get(id)}`); exported.set(id, name); return id; };

const js = [
  `import { createElement, forwardRef } from 'react';`,
  ``,
  `export function createIcon(name, nodes) {`,
  `  const Icon = forwardRef(({ size = 24, color = 'currentColor', strokeWidth = 0.5, absoluteStrokeWidth, className, children, ...rest }, ref) =>`,
  `    createElement('svg', {`,
  `      ref, xmlns: 'http://www.w3.org/2000/svg', width: size, height: size, viewBox: '0 0 24 24',`,
  `      fill: 'none', stroke: color, strokeLinecap: 'round', strokeLinejoin: 'round',`,
  `      strokeWidth: absoluteStrokeWidth ? (Number(strokeWidth) * 24) / Number(size) : strokeWidth,`,
  `      className: ['kucedr-icon', 'kucedr-icon-' + name, className].filter(Boolean).join(' '),`,
  `      'aria-hidden': rest['aria-label'] || rest.title ? undefined : true,`,
  `      ...rest,`,
  `    }, ...nodes.map(([tag, attrs], i) => createElement(tag, { key: i, ...attrs })), children));`,
  `  Icon.displayName = name.replace(/(^|-)(\\w)/g, (_, __, c) => c.toUpperCase());`,
  `  return Icon;`,
  `}`,
  ``,
];
const dts = [
  `import type { ForwardRefExoticComponent, RefAttributes, SVGProps } from 'react';`,
  ``,
  `export interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'ref'> {`,
  `  size?: number | string;`,
  `  color?: string;`,
  `  strokeWidth?: number | string;`,
  `  absoluteStrokeWidth?: boolean;`,
  `}`,
  `export type IconComponent = ForwardRefExoticComponent<IconProps & RefAttributes<SVGSVGElement>>;`,
  `export declare function createIcon(name: string, nodes: [string, Record<string, string>][]): IconComponent;`,
  ``,
];
const seen = new Set();
for (const { name, svg, aliases, categories: cats } of icons) {
  assert(!seen.has(name), `duplicate icon name ${name}: rename it in custom-icons.js`);
  seen.add(name);
  assert.match(name, /^[a-z0-9]+(-[a-z0-9]+)*$/, `bad name ${name}`);
  for (const c of cats) assert(c in categories, `${name}: unknown category ${c}`);
  const id = claim(pascal(name) + 'Icon', name);
  // Every icon is exported as Name and NameIcon; Lucide's aliases (e.g. Home for House) too.
  const names = [...new Set([name, ...aliases].flatMap(n => [pascal(n), pascal(n) + 'Icon']))].filter(n => n !== id).map(n => claim(n, name));
  js.push(`export const ${id} = /*#__PURE__*/ createIcon(${JSON.stringify(name)}, ${JSON.stringify(parse(name, svg))});`);
  dts.push(`export declare const ${id}: IconComponent;`);
  const list = `export { ${names.map(n => `${id} as ${n}`).join(', ')} };`;
  js.push(list);
  dts.push(list);
}

mkdirSync('dist', { recursive: true });
writeFileSync('dist/icons.json', `{"categories":${JSON.stringify(categories)},\n"icons":[\n${icons.map(i => JSON.stringify(i)).join(',\n')}\n]}\n`);
writeFileSync('dist/index.js', js.join('\n') + '\n');
writeFileSync('dist/index.d.ts', dts.join('\n') + '\n');
console.log(`built ${icons.length} icons (${custom.icons.length} custom, ${exported.size} exports) in ${Object.keys(categories).length} categories`);
