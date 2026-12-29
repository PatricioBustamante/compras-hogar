// Generates css/tokens.css, dist/system.css and guide.html from tokens/, css/, icons/ and src/.
// Usage, from this folder: node build.js (requires Node.js, nothing else to install)
const fs = require('fs');
const path = require('path');
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8');
const write = (file, text) => {
  fs.mkdirSync(path.dirname(path.join(__dirname, file)), { recursive: true });
  fs.writeFileSync(path.join(__dirname, file), text);
};

const [base, light, dark] = ['base', 'light', 'dark'].map(name => JSON.parse(read('tokens/' + name + '.json')));

/** Follows a reference such as {primitive.blue.600} to its value. */
function resolve(value) {
  const reference = typeof value === 'string' && value.match(/^\{(.+)\}$/);
  if (!reference) return value;
  const token = reference[1].split('.').reduce((node, part) => node && node[part], base);
  if (!token || token.$value === undefined) throw new Error('Unknown token ' + value);
  return resolve(token.$value);
}

function toCss(value) {
  value = resolve(value);
  if (Array.isArray(value) && value[0].color) return value.map(toCss).join(', ');
  if (Array.isArray(value)) return value.map(v => /\s/.test(v) ? '"' + v + '"' : v).join(', ');
  if (value.unit) return value.value + value.unit;
  if (value.components) {
    const rgb = value.components.map(c => Math.round(c * 255));
    return value.alpha === undefined ? value.hex : 'rgb(' + rgb.join(' ') + ' / ' + value.alpha + ')';
  }
  if (value.color) return [value.offsetX, value.offsetY, value.blur, value.spread, value.color].map(toCss).join(' ');
  return String(value);
}

const lines = [];
const add = (name, value) => lines.push('  --ds-' + name + ': ' + value + ';');
for (const [name, token] of Object.entries(light.color)) {
  if (name.startsWith('$')) continue;
  if (!dark.color[name]) throw new Error('Color "' + name + '" is missing in tokens/dark.json');
  const [a, b] = [toCss(token.$value), toCss(dark.color[name].$value)];
  add('color-' + name, a === b ? a : 'light-dark(' + a + ', ' + b + ')');
}
for (const [group, node] of Object.entries(base)) {
  if (group.startsWith('$') || group === 'primitive') continue;
  if (node.$value !== undefined) { add(group, toCss(node.$value)); continue; }
  for (const [name, token] of Object.entries(node)) if (!name.startsWith('$')) add(group + '-' + name, toCss(token.$value));
}
const tokens = '/* Generated from tokens/. Do not edit: change the .json files and run node build.js */\n:root {\n  color-scheme: light dark;\n' + lines.join('\n') + '\n}\n';
write('css/tokens.css', tokens);

// The styles use an icon as a mask with icon(name).
const styles = [read('css/base.css'), read('css/components.css')].join('\n').replace(/icon\(([\w-]+)\)/g, (_, name) =>
  'url("data:image/svg+xml,' + encodeURIComponent(read('icons/' + name + '.svg').trim().replace('currentColor', '#000')) + '")');

const { version } = JSON.parse(read('package.json'));
const system = '/* Design system ' + version + '. Generated file: do not edit. */\n' + tokens + '\n' + styles;
write('dist/system.css', system);
fs.cpSync(path.join(__dirname, 'fonts'), path.join(__dirname, 'dist/fonts'), { recursive: true });

const icons = Object.fromEntries(fs.readdirSync(path.join(__dirname, 'icons')).filter(f => f.endsWith('.svg')).sort()
  .map(f => [f.slice(0, -4), read('icons/' + f).trim()]));
const usage = Object.fromEntries(Object.entries(light.color).filter(([n]) => !n.startsWith('$')).map(([n, t]) => [n, t.$description]));
write('guide.html', read('src/guide.html')
  .replace('/* SYSTEM */', () => system)
  .replace('/* DATA */', () => 'const VERSION = ' + JSON.stringify(version) + ';\n  const ICONS = ' + JSON.stringify(icons) + ';\n  const USAGE = ' + JSON.stringify(usage) + ';'));
console.log('Done: css/tokens.css, dist/system.css and guide.html');
