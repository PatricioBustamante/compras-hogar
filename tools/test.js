// Tests the server code with the simulated spreadsheet of the preview. It never touches the real one.
// Usage, from the project folder: node tools/build.js && node tools/test.js
const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

const files = ['Code', 'Accounts', 'Password'].map(name => read('apps-script/' + name + '.gs'));
const stored = {};
const localStorage = { getItem: k => stored[k] ?? null, setItem: (k, v) => { stored[k] = v; } };
const window = {};
vm.runInNewContext(read('preview/preview-server.js'), { window, localStorage, crypto, setTimeout: action => setImmediate(action), console: { error() {} } });
const { previewSheets: sheets, previewProperties: properties } = window;

const send = body => window.fetch('', { body }).then(response => response.json());
// call('api', token, action, args) or call('signIn', input), as the interface does it.
const call = (name, ...rest) => send(JSON.stringify(name === 'api' ? { token: rest[0], action: rest[1], args: rest[2] } : { action: name, args: rest }));
const ok = async (...args) => { const r = await call(...args); assert.ok(!r.error, r.error); return r.value; };
const fails = async (code, ...args) => assert.equal((await call(...args)).error?.split('|')[0], code);
const rowsOf = (sheet, name, column) => JSON.stringify(sheets[sheet].rows.filter(r => r[column] === name));

(async function () {
  // Google lets anyone call every function whose name does not end in "_".
  const open = files.flatMap(code => [...code.matchAll(/^(?:async )?function\*? *(\w+)/gm)].map(m => m[1])).filter(name => !name.endsWith('_'));
  assert.deepEqual(open.sort(), ['doGet', 'doPost', 'onEdit']);
  assert.ok(!files.some(code => /^(const|let|var) \w+ = (async )?(function|\()/m.test(code)), 'functions must not hide in variables');

  // Password hashing gives the same result as Node.js.
  const hashing = vm.runInNewContext(files[2] + ';({ pbkdf2_, sha256_ })');
  for (const text of ['a', 'ñandú 🏠', 'x'.repeat(64), 'y'.repeat(65), 'z'.repeat(200)]) {
    assert.equal(hashing.sha256_(text), crypto.createHash('sha256').update(text).digest('hex'));
    for (const rounds of [1, 2, 500]) assert.equal(hashing.pbkdf2_(text, 'salt', rounds), crypto.pbkdf2Sync(text, 'salt', rounds, 32, 'sha256').toString('hex'));
  }

  // Start as a new spreadsheet, without the account of the preview.
  sheets.Usuarios.rows.splice(1);
  Object.keys(properties).forEach(key => delete properties[key]);
  const before = JSON.stringify([sheets.Productos.rows, sheets.Salones.rows]);
  assert.ok(sheets.Productos.rows.slice(1).every(r => !r[10]), 'rows that were already there keep no account');

  // The owner uses the invitation of the spreadsheet and gets the list that was there.
  const first = sheets.Invitaciones.rows[1][0];
  const password = 'una frase tranquila';
  await fails('invitationInvalid', 'signUp', { username: 'pat', password, invitation: 'AAAA-AAAA-AAAA' });
  await fails('invitationInvalid', 'signUp', { username: 'pat', password, invitation: '' });
  await fails('usernameInvalid', 'signUp', { username: '=pat', password, invitation: first });
  await fails('passwordLength', 'signUp', { username: 'pat', password: 'corta', invitation: first });
  await fails('passwordWeak', 'signUp', { username: 'pat', password: 'pat12345678', invitation: first });
  await fails('passwordWeak', 'signUp', { username: 'pat@example.com', password: 'pat12345678', invitation: first });
  await fails('usernameInvalid', 'signUp', { username: 'pat perez@example.com', password, invitation: first });
  let owner = (await ok('signUp', { username: ' Pat ', password, invitation: first.toLowerCase() })).token;
  const ownerStart = await ok('api', owner, 'start', []);
  assert.equal(ownerStart.owner, true);
  assert.equal(ownerStart.data.products.length, 9);
  assert.equal(ownerStart.data.budget.total, 900000);
  assert.equal(JSON.stringify([sheets.Productos.rows, sheets.Salones.rows]), before);
  await fails('invitationInvalid', 'signUp', { username: 'intruso', password, invitation: first });

  // A guest starts with an empty list.
  const invitation = await ok('api', owner, 'createInvitation', []);
  assert.equal(invitation.link, 'https://patriciobustamante.github.io/compras-hogar/?invitation=' + invitation.code);
  await fails('usernameTaken', 'signUp', { username: 'PAT', password, invitation: invitation.code });
  const ana = (await ok('signUp', { username: 'ana', password, invitation: invitation.code, language: 'en' })).token;
  const anaStart = await ok('api', ana, 'start', []);
  assert.deepEqual([anaStart.owner, anaStart.data.products.length, anaStart.data.budget.total, anaStart.data.rooms[1]], [false, 0, null, 'Bedroom']);
  await fails('ownerOnly', 'api', ana, 'createInvitation', []);

  // Nobody reaches the list without a session.
  for (const token of [null, '', 'x', 'a'.repeat(64), { length: 64 }]) {
    for (const action of ['start', 'getData', 'deleteProduct', 'createInvitation']) await fails('sessionExpired', 'api', token, action, ['p1']);
  }
  for (const action of ['constructor', 'readAll_', '__proto__', undefined]) await fails('unexpected', 'api', ana, action, []);

  for (const body of ['', 'null', '[]', '{"action":"signIn"}', '{"action":"start"}']) assert.ok(['unexpected', 'sessionExpired'].includes((await send(body)).error));

  // One person cannot read or change the list of another, even knowing the ids.
  const ownerData = () => JSON.stringify(sheets.Productos.rows.filter(r => r[10] !== 'ana')) + JSON.stringify(sheets.Precios.rows.filter(r => /^p\d$/.test(r[1])))
    + JSON.stringify(sheets.Salones.rows.filter(r => r[0] && r[3] !== 'ana')) + JSON.stringify(sheets.Presupuesto.rows.filter(r => r[2] !== 'ana'));
  const untouched = ownerData();
  const product = { name: 'Mesa', room: 'Kitchen', priority: 'high', options: [{ store: 'T', price: 10, link: '', shipping: null }] };
  await fails('productMissing', 'api', ana, 'saveProduct', [{ ...product, id: 'p1' }]);
  await fails('productMissing', 'api', ana, 'setStatus', ['p1', 'bought']);
  await fails('productMissing', 'api', ana, 'savePurchase', ['p4', { paid: 1 }]);
  await fails('productMissing', 'api', ana, 'confirmPrices', ['p1']);
  await ok('api', ana, 'deleteProduct', ['p1']);
  await fails('roomRequired', 'api', ana, 'saveProduct', [{ ...product, room: 'Baños' }]);
  await fails('roomsChanged', 'api', ana, 'saveRooms', [{ rooms: [{ original: 'Living', name: 'Mine' }], removed: [] }]);

  // Her own changes work and stay in her list.
  let data = await ok('api', ana, 'saveProduct', [product]);
  assert.equal(data.products.length, 1);
  const { id, options } = data.products[0];
  const priceRow = () => sheets.Precios.rows.at(-1);
  assert.deepEqual([priceRow()[1], ...priceRow().slice(2, 7), priceRow()[8]], [id, 'Mesa', 'T', 10, '', '', 'ana']);
  data = await ok('api', ana, 'saveProduct', [{ ...product, id, name: 'Mesa grande', options: [{ ...options[0], shipping: 3, link: 'https://example.com' }] }]);
  assert.deepEqual(priceRow().slice(2, 7), ['Mesa grande', 'T', 10, 3, 'https://example.com']);
  assert.deepEqual([data.products[0].options[0].shipping, data.products[0].options[0].link], [3, 'https://example.com']);
  await ok('api', ana, 'confirmPrices', [id]);
  data = await ok('api', ana, 'saveRooms', [{
    rooms: [{ original: 'Kitchen', name: 'Cocina' }, { original: 'Office', name: 'Office' }, ...['A', 'B', 'C', 'D'].map(name => ({ original: '', name }))],
    removed: ['Living room', 'Bedroom', 'Bathroom'].map(name => ({ name, moveTo: '' }))
  }]);
  assert.deepEqual(data.rooms, ['Cocina', 'Office', 'A', 'B', 'C', 'D']);
  assert.equal(data.products[0].room, 'Cocina');
  data = await ok('api', ana, 'saveBudget', [{ total: 500, rooms: data.rooms.map((name, i) => ({ name, amount: i === 0 ? 100 : null })) }]);
  assert.deepEqual(data.budget, { total: 500, rooms: [{ name: 'Cocina', amount: 100 }] });
  data = await ok('api', ana, 'setStatus', [data.products[0].id, 'bought', { paid: 9 }]);
  data = await ok('api', ana, 'saveRooms', [{ rooms: [{ original: 'Cocina', name: 'Cocina' }], removed: ['Office', 'A', 'B', 'C', 'D'].map(name => ({ name, moveTo: '' })) }]);
  assert.deepEqual([data.rooms, data.products[0].paid], [['Cocina'], 9]);
  assert.equal(ownerData(), untouched);

  // And the owner's changes stay in the owner's.
  const anaRows = () => rowsOf('Productos', 'ana', 10) + rowsOf('Salones', 'ana', 3) + rowsOf('Presupuesto', 'ana', 2);
  const anaBefore = anaRows();
  let mine = (await ok('api', owner, 'getData', []));
  mine = await ok('api', owner, 'saveBudget', [{ total: 1, rooms: mine.rooms.map(name => ({ name, amount: 7 })) }]);
  mine = await ok('api', owner, 'saveRooms', [{ rooms: [...mine.rooms.map(name => ({ original: name, name: name === 'Cocina' ? 'Kitchen' : name })), { original: '', name: 'Patio' }], removed: [] }]);
  mine = await ok('api', owner, 'deleteProduct', ['p2']);
  assert.deepEqual([mine.products.length, mine.budget.total, mine.rooms.length], [8, 1, 6]);
  assert.equal(anaRows(), anaBefore);

  // Preferences belong to each account.
  await ok('api', ana, 'savePreferences', [{ language: 'en', theme: 'dark' }]);
  assert.equal((await ok('api', ana, 'start', [])).preferences.theme, 'dark');
  assert.equal((await ok('api', owner, 'start', [])).preferences.theme, 'automatic');

  // Wrong passwords: same answer whether the account exists or not, and a pause after five.
  await fails('signInInvalid', 'signIn', { username: 'nadie', password });
  for (let i = 0; i < 5; i++) await fails('signInInvalid', 'signIn', { username: 'ana', password: 'incorrecta ' + i });
  await fails('tooManyAttempts', 'signIn', { username: 'ana', password });
  await fails('tooManyAttempts', 'api', ana, 'changePassword', [password, 'otra frase larga']);
  properties['attempts:ana'] = JSON.stringify({ count: 0, until: Date.now() - 1 });
  const phone = (await ok('signIn', { username: 'ANA', password })).token;
  assert.equal(properties['attempts:ana'], undefined);

  // Changing the password closes every other session.
  await fails('signInInvalid', 'api', ana, 'changePassword', ['no es esta', 'otra frase larga']);
  const renewed = (await ok('api', ana, 'changePassword', [password, 'otra frase larga'])).token;
  await fails('sessionExpired', 'api', ana, 'start', []);
  await fails('sessionExpired', 'api', phone, 'start', []);
  await ok('api', renewed, 'start', []);
  await fails('signInInvalid', 'signIn', { username: 'ana', password });

  // Sessions end by signing out, by date and by blocking the account.
  const row = sheets.Usuarios.rows.find(r => r[0] === 'ana');
  row[3] = 'Bloqueada';
  await fails('sessionExpired', 'api', renewed, 'start', []);
  await fails('accountBlocked', 'signIn', { username: 'ana', password: 'otra frase larga' });
  row[3] = 'Activa';
  await ok('api', renewed, 'signOut', []);
  await fails('sessionExpired', 'api', renewed, 'start', []);
  const old = (await ok('signIn', { username: 'ana', password: 'otra frase larga' })).token;
  Object.keys(properties).filter(k => k.startsWith('session:') && JSON.parse(properties[k]).account === 'ana')
    .forEach(k => { properties[k] = JSON.stringify({ ...JSON.parse(properties[k]), expires: Date.now() - 1 }); });
  await fails('sessionExpired', 'api', old, 'start', []);

  // Forgotten password: the owner clears the cell and sends a new invitation. The list is still there.
  row[1] = '';
  await fails('signInInvalid', 'signIn', { username: 'ana', password: '' });
  const again = await ok('api', owner, 'createInvitation', []);
  const back = (await ok('signUp', { username: 'ana', password: 'tercera frase larga', invitation: again.code })).token;
  assert.equal((await ok('api', back, 'start', [])).data.products.length, 1);

  // An email works as a username.
  const mail = await ok('api', owner, 'createInvitation', []);
  await ok('signUp', { username: 'Eva.Paz+casa@example.com', password, invitation: mail.code });
  const eva = (await ok('signIn', { username: 'eva.paz+casa@example.com', password })).token;
  assert.equal((await ok('api', eva, 'start', [])).data.products.length, 0);

  // An expired invitation does not work, and nobody inherits the list of a deleted account.
  const late = await ok('api', owner, 'createInvitation', []);
  const lateRow = sheets.Invitaciones.rows.at(-1);
  const expires = lateRow[3];
  lateRow[3] = new Date(Date.now() - 1);
  await fails('invitationInvalid', 'signUp', { username: 'beto', password, invitation: late.code });
  lateRow[3] = expires;
  sheets.Usuarios.rows = sheets.Usuarios.rows.filter(r => r[0] !== 'ana');
  await fails('sessionExpired', 'api', back, 'start', []);
  await fails('usernameTaken', 'signUp', { username: 'ana', password, invitation: late.code });

  // No password or session is stored as it is, and the history has no credentials.
  const everything = JSON.stringify([Object.values(sheets).map(s => s.rows), properties]);
  for (const secret of [password, 'otra frase larga', 'tercera frase larga', owner, back]) assert.ok(!everything.includes(secret));
  const history = JSON.stringify(sheets.Historial.rows);
  assert.ok(!/pbkdf2|Usuario|Invitaci/.test(history));
  assert.ok(sheets.Historial.rows.slice(1).every(r => ['pat', 'ana'].includes(r[8])));
  assert.match(sheets.Usuarios.rows[1][1], /^pbkdf2-sha256\$600000\$[0-9a-f]{64}\$[0-9a-f]{64}$/);

  // Both languages have the same texts.
  const text = vm.runInNewContext(read('web/text.js') + ';TEXT');
  const keys = o => Object.entries(o).flatMap(([k, v]) => typeof v === 'object' ? keys(v).map(x => k + '.' + x) : k);
  assert.deepEqual(keys(text.es), keys(text.en));
  console.log('All tests passed');
})().catch(error => { console.error(error); process.exit(1); });
