// DEMO: simulates the Google spreadsheet in memory. Products, rooms and budget reset on reload; preferences stay in the browser.
// tools/build.js puts the real server code (apps-script/Code.gs) inside.
(function () {
  class Sheet {
    constructor(rows) { this.rows = rows; }
    getLastRow() { return this.rows.length; }
    getLastColumn() { return this.rows[0].length; }
    getMaxRows() { return 1000; }
    getMaxColumns() { return this.rows[0].length; }
    insertColumnsAfter(_, count) { this.rows.forEach(row => row.push(...Array(count).fill(''))); }
    setFrozenRows() {}
    insertRowsAfter() {}
    deleteRow(n) { this.rows.splice(n - 1, 1); }
    getRange(r, c, height = 1, width = 1) {
      const rows = this.rows;
      const range = {
        getValues: () => Array.from({ length: height }, (_, i) => Array.from({ length: width }, (_, j) => (rows[r - 1 + i] || [])[c - 1 + j] ?? '')),
        setValues: v => v.forEach((row, i) => {
          if (!rows[r - 1 + i]) rows[r - 1 + i] = (rows[0] || row).map(() => '');
          row.forEach((x, j) => { rows[r - 1 + i][c - 1 + j] = typeof x === 'string' ? x.replace(/^'/, '') : x; });
        }),
        setValue: x => range.setValues([[x]]),
        setDataValidation() {}
      };
      return range;
    }
  }
  const today = new Date();
  const twoMonthsAgo = new Date(today - 60 * 864e5);
  const sheets = {
    Historial: new Sheet([['Fecha', 'Origen', 'Acción', 'Tipo', 'Elemento', 'Dato', 'Antes', 'Después']]),
    Presupuesto: new Sheet([['Concepto', 'Monto (CLP)'], ['Total', 900000]]),
    Salones: new Sheet([['Salón', 'Orden', 'Presupuesto (CLP)'], ['Living', 1, 400000], ['Habitación', 2, ''], ['Baños', 3, ''], ['Cocina', 4, 90000], ['Oficina', 5, '']]),
    Productos: new Sheet([['ID', 'Producto', 'Salón', 'Prioridad', 'Estado', 'Notas', 'Creado', 'Cantidad', 'Total pagado (CLP)', 'Comprado el'],
      ['p1', 'Sofá de 3 cuerpos', 'Living', 'Alta', 'Pendiente', 'Máximo 210 cm de ancho', today, 1, '', ''],
      ['p2', 'Lámpara de pie', 'Living', 'Baja', 'Pendiente', '', today, 1, '', ''],
      ['p3', 'Cortinas blackout', 'Habitación', 'Media', 'Pendiente', '', today, 2, '', ''],
      ['p4', 'Juego de toallas', 'Baños', 'Baja', 'Comprado', '', today, 1, 14990, today],
      ['p7', 'Alfombra', 'Living', 'Media', 'Pendiente', '', today, 1, '', ''],
      ['p8', 'Almohadas', 'Habitación', 'Alta', 'Pendiente', '', today, 2, '', ''],
      ['p9', 'Hervidor', 'Cocina', 'Media', 'Comprado', '', today, 1, '', today],
      ['p5', 'Microondas', 'Cocina', 'Alta', 'Pendiente', '', today, 1, '', ''],
      ['p6', 'Silla ergonómica', 'Oficina', 'Media', 'Pendiente', 'Falta buscar precio', today, 1, '', '']]),
    Opciones: new Sheet([['ID', 'ID producto', 'Tienda', 'Valor', 'Enlace', 'Actualizado', 'Despacho (CLP)'],
      ['o1', 'p1', 'Tienda A', 349990, 'https://example.com/sofa', twoMonthsAgo, ''],
      ['o2', 'p1', 'Tienda B', 299990, 'https://example.com/sofa-b', today, 9990],
      ['o3', 'p2', 'Tienda A', 39990, 'https://example.com/lampara', today, ''],
      ['o4', 'p3', 'Tienda C', 24990, 'https://example.com/cortinas', today, ''],
      ['o5', 'p3', 'Tienda B', 29990, '', today, ''],
      ['o6', 'p4', 'Tienda C', 15990, '', today, ''],
      ['o7', 'p5', 'Tienda A', 79990, 'https://example.com/microondas', today, 9990],
      ['o9', 'p7', 'Tienda B', 59990, '', today, ''],
      ['o10', 'p8', 'Tienda C', 19990, '', today, ''],
      ['o11', 'p9', 'Tienda A', 17990, '', today, ''],
      ['o8', 'p5', 'Tienda B', 84990, '', today, '']])
  };
  const rule = new Proxy({}, { get: () => () => rule });
  const book = {
    getSheetByName: x => sheets[x] || null, getSpreadsheetTimeZone: () => '',
    getNumSheets: () => Object.keys(sheets).length,
    insertSheet: name => (sheets[name] = new Sheet([]))
  };
  const SpreadsheetApp = { getActiveSpreadsheet: () => book, flush() {}, newDataValidation: () => rule };
  const LockService = { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) };
  const properties = {};
  const PropertiesService = { getScriptProperties: () => ({
    getProperty: key => properties[key] ?? null,
    getProperties: () => ({ ...properties }),
    setProperty: (key, value) => { properties[key] = value; if (key === 'preferences:demo') localStorage.setItem('demo-preferences', value); },
    deleteProperty: key => { delete properties[key]; }
  }) };
  const Utilities = {
    getUuid: () => crypto.randomUUID(),
    formatDate: d => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, '0')).join('-'),
    parseDate: day => new Date(day + 'T00:00:00')
  };

  // Copy of the server code
  /**
 * Home shopping list.
 * This file has the lists; Accounts.gs decides who is asking and Password.gs protects the passwords.
 * This code lives inside the spreadsheet that works as the database. The interface comes from GitHub Pages.
 * @OnlyCurrentDoc
 */

// Where GitHub Pages publishes the interface (docs/ in the repository).
const SITE_URL = 'https://patriciobustamante.github.io/compras-hogar/';
// The address of the app. tools/build.js also puts it in the home page.
const APP_URL = SITE_URL + 'demo.html';

// The spreadsheet is in Spanish. These names must match its tabs and values;
// the rest of the code uses only the English keys.
const SHEETS = { products: 'Productos', options: 'Opciones', rooms: 'Salones', budget: 'Presupuesto', history: 'Historial', accounts: 'Usuarios', invitations: 'Invitaciones' };
const PRIORITIES = { high: 'Alta', medium: 'Media', low: 'Baja' };
const STATUSES = { pending: 'Pendiente', bought: 'Comprado' };

const MAX_ROOMS = 50;
const MAX_QUANTITY = 999;

const LANGUAGES = ['automatic', 'es', 'en'];
const THEMES = ['automatic', 'light', 'dark'];
const TITLES = { es: 'Compras del departamento', en: 'Home shopping list' };

function doGet(e) {
  setUp_();
  const language = /^es/i.test(Session.getActiveUserLocale()) ? 'es' : 'en';
  const page = HtmlService.createTemplateFromFile('Index');
  page.siteUrl = SITE_URL;
  page.invitation = cleanInvitation_(e && e.parameter && e.parameter.invitation);
  return page.evaluate()
    .setTitle(TITLES[language])
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/** What the app needs to open: who is using it, their preferences and their list. */
function start_() {
  return { username: account_.name, owner: account_.owner, preferences: readPreferences_(), data: getData_() };
}

/** Returns the rooms, the budget and every product with its purchase options. */
function getData_() {
  return withLock_(readAll_);
}

/** Creates or updates a product and its purchase options. */
function saveProduct_(input) {
  return change_(function () {
    const product = validateProduct_(input);
    const sheet = sheet_(SHEETS.products);

    if (product.id) {
      const row = findProduct_(product.id);
      if (!row) fail_('productMissing');
      sheet.getRange(row, 2, 1, 5).setValues([productColumns_(product)]);
      sheet.getRange(row, 8).setValue(product.quantity);
    } else {
      product.id = Utilities.getUuid();
      appendRow_(sheet, [text_(product.id)].concat(productColumns_(product), [new Date(), product.quantity, '', '', text_(account_.name)]));
    }

    saveOptions_(product.id, product.options);
  });
}

/**
 * Marks a product as bought or to buy. A bought product gets its purchase: { paid, date }, where paid may be null
 * and date defaults to today. A product that goes back to the list loses it.
 */
function setStatus_(id, status, purchase) {
  return change_(function () {
    if (!STATUSES[status]) fail_('statusInvalid');
    const columns = status === 'bought' ? purchaseColumns_(purchase || {}) : ['', ''];
    const sheet = sheet_(SHEETS.products);
    const row = findProduct_(id);
    if (!row) fail_('productMissing');
    sheet.getRange(row, 5).setValue(STATUSES[status]);
    sheet.getRange(row, 9, 1, 2).setValues([columns]);
  });
}

/** Saves what was paid in total for a bought product, and when. */
function savePurchase_(id, purchase) {
  return change_(function () {
    const columns = purchaseColumns_(purchase);
    const sheet = sheet_(SHEETS.products);
    const row = findProduct_(id);
    if (!row) fail_('productMissing');
    if (sheet.getRange(row, 5).getValues()[0][0] !== STATUSES.bought) fail_('productNotBought');
    sheet.getRange(row, 9, 1, 2).setValues([columns]);
  });
}

/** Records that the prices of a product were checked today and have not changed. */
function confirmPrices_(productId) {
  return change_(function () {
    if (!findProduct_(productId)) fail_('productMissing');
    const sheet = sheet_(SHEETS.options);
    rows_(sheet).forEach(function (r, i) {
      if (String(r[1]) === String(productId) && amount_(r[3])) sheet.getRange(i + 2, 6).setValue(new Date());
    });
  });
}

/** Saves the budget: { total, rooms: [{ name, amount }] }. A null amount means "no budget". */
function saveBudget_(input) {
  return change_(function () {
    const total = validateAmount_(input.total, 'budgetInvalid');
    const amounts = new Map((input.rooms || []).map(function (room) {
      return [String(room.name), validateAmount_(room.amount, 'budgetInvalid')];
    }));
    const current = readRooms_();
    if (amounts.size !== current.length || !current.every(function (name) { return amounts.has(name); })) fail_('roomsChanged');

    const sheet = sheet_(SHEETS.rooms);
    rows_(sheet).forEach(function (r, i) {
      if (r[0] !== '' && isMine_(r[3])) sheet.getRange(i + 2, 3).setValue(cell_(amounts.get(String(r[0]))));
    });
    const budget = sheet_(SHEETS.budget);
    const row = findBudget_();
    if (row) budget.getRange(row, 1, 1, 2).setValues([['Total', cell_(total)]]);
    else appendRow_(budget, ['Total', cell_(total), text_(account_.name)]);
  });
}

function deleteProduct_(id) {
  return change_(function () {
    const row = findProduct_(id);
    if (!row) return;
    saveOptions_(id, []);
    deleteRow_(sheet_(SHEETS.products), row);
  });
}

/**
 * Saves the whole list of rooms, in order. Products follow their room.
 * rooms: [{ original, name }], where original is the current name, or empty for a new room.
 * removed: [{ name, moveTo }], where moveTo is the new home of its products, if it has any.
 */
function saveRooms_(input) {
  return change_(function () {
    const sheet = sheet_(SHEETS.rooms);
    const products = sheet_(SHEETS.products);
    const current = readRooms_();
    const plan = planRooms_(input, current, rows_(products).filter(function (r) { return isMine_(r[10]); }).map(function (r) { return String(r[2]); }));

    // Rooms go first: the spreadsheet only accepts products in a listed room.
    const budgets = readBudgets_();
    const originals = new Map(input.rooms.map(function (room) { return [String(room.name).trim(), String(room.original || '')]; }));
    const cells = function (name, i) { return [text_(name), i + 1, cell_(budgets.get(originals.get(name))), text_(account_.name)]; };
    // Reuses this person's rows and the empty ones. The rows of other people are never touched.
    const free = [];
    rows_(sheet).forEach(function (r, i) { if (r[0] === '' || isMine_(r[3])) free.push(i + 2); });
    free.forEach(function (row, i) {
      sheet.getRange(row, 1, 1, 4).setValues([i < plan.names.length ? cells(plan.names[i], i) : ['', '', '', '']]);
    });
    appendRows_(sheet, plan.names.map(cells).slice(free.length));
    SpreadsheetApp.flush();

    rows_(products).forEach(function (r, i) {
      if (!isMine_(r[10])) return;
      const target = plan.moves.get(String(r[2]));
      if (target !== undefined && target !== String(r[2])) products.getRange(i + 2, 3).setValue(text_(target));
    });
    // Tells the history which rooms are the same one with a new name.
    return new Map(input.rooms.filter(function (room) { return room.original; }).map(function (room) {
      return [String(room.original), String(room.name).trim()];
    }));
  });
}

/** Checks the new list and returns the names and where the products of each current room go. */
function planRooms_(input, current, productRooms) {
  const names = [];
  const moves = new Map();
  const used = {};
  (input.rooms || []).forEach(function (room) {
    const name = String(room.name || '').trim();
    if (!name) fail_('roomNameRequired');
    const key = 'room:' + name.toLowerCase();
    if (used[key]) fail_('roomRepeated', name);
    used[key] = true;
    names.push(name);
    if (room.original) moves.set(String(room.original), name);
  });
  if (!names.length) fail_('roomsEmpty');
  if (names.length > MAX_ROOMS) fail_('roomsTooMany', MAX_ROOMS);

  (input.removed || []).forEach(function (room) {
    const name = String(room.name);
    const target = String(room.moveTo || '').trim();
    if (productRooms.indexOf(name) !== -1 && names.indexOf(target) === -1) fail_('roomNotEmpty', name);
    moves.set(name, target);
  });

  // Someone may have changed the rooms in the spreadsheet while the editor was open.
  const same = moves.size === current.length && current.every(function (name) { return moves.has(name); });
  if (!same) fail_('roomsChanged');
  return { names: names, moves: moves };
}

// ---------- Preferences ----------

/** Language and theme. "automatic" means "same as the device". */
function savePreferences_(preferences) {
  PropertiesService.getScriptProperties().setProperty('preferences:' + account_.name, JSON.stringify(cleanPreferences_(preferences)));
}

function readPreferences_() {
  return cleanPreferences_(JSON.parse(PropertiesService.getScriptProperties().getProperty('preferences:' + account_.name) || '{}'));
}

function cleanPreferences_(p) {
  return {
    language: LANGUAGES.indexOf(p.language) === -1 ? 'automatic' : p.language,
    theme: THEMES.indexOf(p.theme) === -1 ? 'automatic' : p.theme
  };
}

// ---------- Read ----------

/** Whether a row belongs to the person who is asking. Rows without an account belong to the owner. */
function isMine_(name) {
  const clean = cleanName_(name);
  return clean ? clean === account_.name : account_.owner;
}

/** Row of one of this person's products, or null. */
function findProduct_(id) {
  const i = rows_(sheet_(SHEETS.products)).findIndex(function (r) { return String(r[0]) === String(id) && isMine_(r[10]); });
  return i === -1 ? null : i + 2;
}

/** Row with this person's total budget, or null. */
function findBudget_() {
  const i = rows_(sheet_(SHEETS.budget)).findIndex(function (r) { return r[0] !== '' && isMine_(r[2]); });
  return i === -1 ? null : i + 2;
}

function readRooms_() {
  const names = rows_(sheet_(SHEETS.rooms))
    .filter(function (r) { return r[0] !== '' && isMine_(r[3]); })
    .sort(function (a, b) { return Number(a[1]) - Number(b[1]); })
    .map(function (r) { return String(r[0]); });
  return names.filter(function (name, i) { return names.indexOf(name) === i; });
}

/** Budget of each room that has one. */
function readBudgets_() {
  const budgets = new Map();
  rows_(sheet_(SHEETS.rooms)).forEach(function (r) {
    const name = String(r[0]);
    if (name && isMine_(r[3]) && amount_(r[2]) !== null && !budgets.has(name)) budgets.set(name, amount_(r[2]));
  });
  return budgets;
}

function readBudget_() {
  const row = findBudget_();
  return {
    total: row ? amount_(sheet_(SHEETS.budget).getRange(row, 2).getValues()[0][0]) : null,
    rooms: Array.from(readBudgets_(), function (entry) { return { name: entry[0], amount: entry[1] }; })
  };
}

function readAll_() {
  fillMissingIds_();
  const rooms = readRooms_();

  const optionsByProduct = {};
  rows_(sheet_(SHEETS.options)).forEach(function (r) {
    if (r[1] === '') return;
    const key = String(r[1]);
    (optionsByProduct[key] = optionsByProduct[key] || []).push({
      id: String(r[0]),
      store: String(r[2]),
      price: amount_(r[3]) || null,
      shipping: amount_(r[6]),
      link: String(r[4]),
      updated: day_(r[5])
    });
  });

  const products = rows_(sheet_(SHEETS.products))
    .filter(function (r) { return r[1] !== '' && isMine_(r[10]); })
    .map(function (r) {
      return {
        id: String(r[0]),
        name: String(r[1]),
        room: String(r[2]),
        priority: keyOf_(PRIORITIES, r[3]) || 'medium',
        status: keyOf_(STATUSES, r[4]) || 'pending',
        notes: String(r[5]),
        quantity: Number.isInteger(r[7]) && r[7] > 0 ? r[7] : 1,
        paid: amount_(r[8]),
        boughtOn: day_(r[9]),
        options: optionsByProduct[String(r[0])] || []
      };
    });

  return { rooms: rooms, products: products, budget: readBudget_() };
}

/** Products typed by hand in the spreadsheet have no ID, so they get one here. */
function fillMissingIds_() {
  const sheet = sheet_(SHEETS.products);
  rows_(sheet).forEach(function (r, i) {
    if (r[1] !== '' && r[0] === '') {
      sheet.getRange(i + 2, 1).setValue(text_(Utilities.getUuid()));
    }
  });
}

/** A number of the spreadsheet, or null if the cell is empty or has something else. */
function amount_(value) {
  return typeof value === 'number' && value >= 0 ? value : null;
}

/** A date of the spreadsheet as yyyy-mm-dd, or empty. */
function day_(value) {
  return value instanceof Date ? Utilities.formatDate(value, timeZone_(), 'yyyy-MM-dd') : '';
}

function timeZone_() {
  return SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
}

// ---------- Write ----------

function saveOptions_(productId, options) {
  const sheet = sheet_(SHEETS.options);
  const incoming = {};
  options.forEach(function (o) { if (o.id) incoming[o.id] = o; });

  // Bottom to top, so deleting a row does not shift the ones still to visit.
  const rows = rows_(sheet);
  for (let i = rows.length - 1; i >= 0; i--) {
    const current = rows[i];
    if (String(current[1]) !== String(productId)) continue;
    const option = incoming[String(current[0])];
    if (!option) {
      deleteRow_(sheet, i + 2);
      continue;
    }
    option.saved = true;
    const same = Number(current[3]) === Number(option.price) && Number(current[6]) === Number(option.shipping);
    sheet.getRange(i + 2, 3, 1, 5).setValues([optionColumns_(option, same && current[5] !== '' ? current[5] : new Date())]);
  }

  options.forEach(function (o) {
    if (o.saved) return;
    appendRow_(sheet, [text_(Utilities.getUuid()), text_(productId)].concat(optionColumns_(o, new Date())));
  });
}

function productColumns_(p) {
  return [text_(p.name), text_(p.room), PRIORITIES[p.priority], STATUSES[p.status], text_(p.notes)];
}

function optionColumns_(o, updated) {
  return [text_(o.store), cell_(o.price), text_(o.link), updated, cell_(o.shipping)];
}

/** What was paid and when, ready for the spreadsheet. */
function purchaseColumns_(purchase) {
  const day = purchase.date || day_(new Date());
  const date = /^\d{4}-\d{2}-\d{2}$/.test(day) ? Utilities.parseDate(day, timeZone_(), 'yyyy-MM-dd') : null;
  if (!date || day_(date) !== day) fail_('dateInvalid');
  return [cell_(validateAmount_(purchase.paid, 'paidInvalid')), date];
}

/** Returns a number from zero up, or null if there is none. */
function validateAmount_(value, code) {
  if (value === null || value === undefined || value === '') return null;
  const amount = Number(value);
  if (!(amount >= 0 && isFinite(amount))) fail_(code);
  return amount;
}

function validateProduct_(input) {
  const name = String(input.name || '').trim();
  if (!name) fail_('nameRequired');

  if (!input.room || readRooms_().indexOf(input.room) === -1) fail_('roomRequired');
  if (!PRIORITIES[input.priority]) fail_('priorityRequired');

  const options = (input.options || []).map(function (o) {
    const link = String(o.link || '').trim();
    if (link && !/^https?:\/\//i.test(link)) fail_('linkInvalid');
    const price = o.price === null || o.price === '' ? null : Number(o.price);
    if (price !== null && !(price > 0 && isFinite(price))) fail_('priceNotPositive');
    const shipping = validateAmount_(o.shipping, 'shippingInvalid');
    return { id: o.id || '', store: String(o.store || '').trim(), price: price, link: link, shipping: shipping };
  }).filter(function (o) { return o.store || o.price !== null || o.link; });

  const quantity = input.quantity === undefined ? 1 : Number(input.quantity);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) fail_('quantityInvalid', MAX_QUANTITY);

  return {
    id: input.id || '',
    name: name,
    room: input.room,
    priority: input.priority,
    status: STATUSES[input.status] ? input.status : 'pending',
    notes: String(input.notes || '').trim(),
    quantity: quantity,
    options: options
  };
}

// ---------- History ----------

/**
 * Runs a change and writes in the history tab what is different after it.
 * action may return a Map with the rooms that have a new name: old name -> new name.
 */
function change_(action) {
  return withLock_(function () {
    const history = sheet_(SHEETS.history);
    const before = readAll_();
    const renamed = action();
    SpreadsheetApp.flush();
    const after = readAll_();
    appendRows_(history, compare_(before, after, renamed));
    return after;
  });
}

/** One row for each item added or deleted, and one for each value changed. */
function compare_(before, after, renamed) {
  const old = items_(before, renamed);
  const current = items_(after);
  const rows = [];
  const add = function (action, item, field, from, to) {
    rows.push([new Date(), 'App', action, item.type, text_(item.name), field, historyCell_(from), historyCell_(to), text_(account_.name)]);
  };
  old.forEach(function (item, key) {
    if (!current.has(key)) add('Eliminado', item, 'Todo', describe_(item), '');
  });
  current.forEach(function (item, key) {
    if (!old.has(key)) return add('Agregado', item, 'Todo', '', describe_(item));
    const previous = old.get(key).fields;
    Object.keys(item.fields).forEach(function (field) {
      if (previous[field] !== item.fields[field]) add('Cambiado', item, field, previous[field], item.fields[field]);
    });
  });
  return rows;
}

/** Everything the app stores, as a Map of key -> { type, name, fields }. Field names are the columns of each tab. */
function items_(data, renamed) {
  const items = new Map();
  data.rooms.forEach(function (name, i) {
    const budget = data.budget.rooms.find(function (room) { return room.name === name; });
    const key = !renamed ? 'room:' + name : renamed.has(name) ? 'room:' + renamed.get(name) : 'deleted room:' + name;
    items.set(key, { type: 'Salón', name: name, fields: { 'Salón': name, 'Orden': i + 1, 'Presupuesto (CLP)': budget ? budget.amount : null } });
  });
  data.products.forEach(function (p) {
    items.set('product:' + p.id, { type: 'Producto', name: p.name, fields: {
      'Producto': p.name, 'Salón': p.room, 'Prioridad': PRIORITIES[p.priority], 'Estado': STATUSES[p.status], 'Notas': p.notes,
      'Cantidad': p.quantity, 'Total pagado (CLP)': p.paid, 'Comprado el': p.boughtOn
    } });
    p.options.forEach(function (o) {
      items.set('option:' + o.id, { type: 'Precio', name: p.name + (o.store ? ' · ' + o.store : ''), fields: {
        'Tienda': o.store, 'Valor (CLP)': o.price, 'Enlace': o.link, 'Actualizado': o.updated, 'Despacho (CLP)': o.shipping
      } });
    });
  });
  items.set('budget', { type: 'Presupuesto', name: 'Total', fields: { 'Monto (CLP)': data.budget.total } });
  return items;
}

function describe_(item) {
  return Object.keys(item.fields)
    .filter(function (field) { return item.fields[field] !== null && item.fields[field] !== ''; })
    .map(function (field) { return field + ': ' + item.fields[field]; })
    .join('; ');
}

function historyCell_(value) {
  return typeof value === 'string' ? text_(value) : cell_(value);
}

/** Google runs this when someone edits the spreadsheet by hand. Changes made by the app do not start it. */
function onEdit(e) {
  const range = e.range;
  const sheet = range.getSheet();
  const names = {};
  names[SHEETS.products] = ['Producto', 2];
  names[SHEETS.options] = ['Precio', 3];
  names[SHEETS.rooms] = ['Salón', 1];
  names[SHEETS.budget] = ['Presupuesto', 1];
  const item = names[sheet.getName()];
  if (!item) return;
  const single = range.getNumRows() === 1 && range.getNumColumns() === 1;
  sheet_(SHEETS.history).appendRow([
    new Date(), 'Planilla', 'Cambiado', item[0],
    single ? text_(sheet.getRange(range.getRow(), item[1]).getDisplayValue()) : '',
    single ? text_(sheet.getRange(1, range.getColumn()).getDisplayValue()) : 'Celdas ' + range.getA1Notation(),
    single ? text_(e.oldValue === undefined ? '' : String(e.oldValue)) : '',
    single ? text_(range.getDisplayValue()) : 'Varias celdas'
  ]);
}

// ---------- Spreadsheet helpers ----------

/** Stops with an error code. Its wording, in each language, is in web/text.js. */
function fail_(code, detail) {
  const error = new Error(code + (detail ? '|' + detail : ''));
  error.expected = true;
  throw error;
}

function keyOf_(map, value) {
  return Object.keys(map).find(function (key) { return map[key] === value; });
}

function sheet_(name) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if (!sheet) fail_('sheetMissing', name);
  return sheet;
}

/** Data rows, without the header. Position i is spreadsheet row i + 2. */
function rows_(sheet) {
  const last = sheet.getLastRow();
  return last < 2 ? [] : sheet.getRange(2, 1, last - 1, sheet.getLastColumn()).getValues();
}

function appendRow_(sheet, values) {
  appendRows_(sheet, [values]);
}

function appendRows_(sheet, rows) {
  if (!rows.length) return;
  const row = sheet.getLastRow() + 1;
  const missing = row + rows.length - 1 - sheet.getMaxRows();
  if (missing > 0) sheet.insertRowsAfter(sheet.getMaxRows(), missing + 50);
  sheet.getRange(row, 1, rows.length, rows[0].length).setValues(rows);
}

function deleteRow_(sheet, row) {
  // Google does not allow deleting the only row left below the header.
  if (sheet.getMaxRows() <= 2) sheet.insertRowsAfter(sheet.getMaxRows(), 50);
  sheet.deleteRow(row);
}

/** Empty cell for "no value". Zero is a value. */
function cell_(value) {
  return value === null || value === undefined ? '' : value;
}

/** The apostrophe stops the spreadsheet from reading text as a formula, date or number. */
function text_(value) {
  return value === '' ? '' : "'" + value;
}

function withLock_(action) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) fail_('busy');
  try {
    const result = action();
    SpreadsheetApp.flush();
    return result;
  } finally {
    lock.releaseLock();
  }
}

/**
 * Accounts, sessions and invitations.
 *
 * Anyone with the address can call the functions of this project whose name does not end in "_", so there are only
 * three for the app: signIn, signUp and api. Everything that touches a list goes through api, which checks the session.
 */

const ACCOUNT_ACTIVE = 'Activa';
const OWNER = 'Dueño';
const GUEST = 'Invitado';

const MIN_PASSWORD = 10;
const MAX_PASSWORD = 128;
const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 15;
const SESSION_DAYS = 30;
const INVITATION_DAYS = 7;
const DAY = 24 * 60 * 60 * 1000;

const ROOMS = {
  es: ['Living', 'Habitación', 'Baños', 'Cocina', 'Oficina'],
  en: ['Living room', 'Bedroom', 'Bathroom', 'Kitchen', 'Office']
};

/** What a signed-in person can do. Each one works only on that person's list. */
function actions_() {
  // Inside a function because Google may load this file before Code.gs.
  return {
    start: start_, getData: getData_, saveProduct: saveProduct_, setStatus: setStatus_, savePurchase: savePurchase_,
    confirmPrices: confirmPrices_, deleteProduct: deleteProduct_, saveRooms: saveRooms_, saveBudget: saveBudget_,
    savePreferences: savePreferences_, changePassword: changePassword_, createInvitation: createInvitation_, signOut: signOut_
  };
}

// Who is asking: { name, owner, key, row }. Google runs each call on its own, so it is never shared between people.
let account_ = null;
let session_ = '';

// ---------- Called by the app ----------

function api(token, action, args) {
  return respond_(function () {
    openSession_(token);
    const actions = actions_();
    if (!Object.prototype.hasOwnProperty.call(actions, action)) fail_('unexpected');
    return actions[action].apply(null, args || []);
  });
}

function signIn(input) {
  return respond_(function () {
    const account = checkPassword_(cleanName_(input.username), String(input.password || ''));
    if (account.status !== ACCOUNT_ACTIVE) fail_('accountBlocked');
    sheet_(SHEETS.accounts).getRange(account.row, 6).setValue(new Date());
    return { token: createSession_(account) };
  });
}

/** Creates an account with an invitation. The first one of all belongs to the owner of the spreadsheet. */
function signUp(input) {
  return respond_(function () {
    const name = cleanName_(input.username);
    const password = String(input.password || '');
    if (!/^[a-z0-9][a-z0-9._-]{2,29}$/.test(name)) fail_('usernameInvalid');
    validatePassword_(password, name);
    findInvitation_(input.invitation);
    const key = hashPassword_(password, newSecret_(), HASH_ROUNDS);

    return withLock_(function () {
      // Checked again: someone else may have used the invitation or the name in the meantime.
      const invitation = findInvitation_(input.invitation);
      const sheet = sheet_(SHEETS.accounts);
      const existing = findAccount_(name);
      if (existing) {
        // The owner clears the password of someone who forgot it, who then needs a new invitation.
        if (existing.key) fail_('usernameTaken');
        sheet.getRange(existing.row, 4).setValue(text_(key));
      } else {
        if (hasData_(name)) fail_('usernameTaken');
        const role = accounts_().length ? GUEST : OWNER;
        appendRow_(sheet, [text_(name), role, ACCOUNT_ACTIVE, text_(key), new Date(), new Date()]);
      }
      sheet_(SHEETS.invitations).getRange(invitation, 5, 1, 2).setValues([[text_(name), new Date()]]);
      SpreadsheetApp.flush();

      account_ = findAccount_(name);
      if (account_.status !== ACCOUNT_ACTIVE) fail_('accountBlocked');
      if (!readRooms_().length) {
        appendRows_(sheet_(SHEETS.rooms), (ROOMS[input.language] || ROOMS.es).map(function (room, i) {
          return [text_(room), i + 1, '', text_(name)];
        }));
      }
      return { token: createSession_(account_) };
    });
  });
}

/**
 * Answers { value } or { error }, so the app always gets the code of the error.
 * Failures nobody expected are only recorded in the log, because they could reveal details of the spreadsheet.
 */
function respond_(action) {
  try {
    const value = action();
    return { value: value === undefined ? null : value };
  } catch (error) {
    if (error.expected) return { error: error.message };
    console.error(error.stack || String(error));
    return { error: 'unexpected' };
  }
}

// ---------- Accounts ----------

function accounts_() {
  return rows_(sheet_(SHEETS.accounts)).map(function (r, i) {
    return { name: cleanName_(r[0]), owner: r[1] === OWNER, status: String(r[2]), key: String(r[3]), row: i + 2 };
  }).filter(function (account) { return account.name; });
}

function findAccount_(name) {
  return accounts_().find(function (account) { return account.name === name; });
}

function cleanName_(value) {
  return String(value === undefined || value === null ? '' : value).trim().toLowerCase();
}

/** A list left behind by a deleted account must not go to whoever takes the same name. */
function hasData_(name) {
  return [[SHEETS.products, 10], [SHEETS.rooms, 3], [SHEETS.budget, 2]].some(function (place) {
    return rows_(sheet_(place[0])).some(function (r) { return cleanName_(r[place[1]]) === name; });
  });
}

function validatePassword_(password, name) {
  if (password.length < MIN_PASSWORD || password.length > MAX_PASSWORD) fail_('passwordLength', MIN_PASSWORD);
  if (password.toLowerCase().indexOf(name) !== -1 || /^(.)\1*$/.test(password)) fail_('passwordWeak');
}

/** Returns the account if the password is right. The attempt counts before checking, so parallel ones do not escape the limit. */
function checkPassword_(name, password) {
  const account = findAccount_(name);
  if (password.length > MAX_PASSWORD) fail_('signInInvalid');
  if (!account || !account.key) {
    hashPassword_(password, 'unknown', HASH_ROUNDS); // takes the same time as a real check
    fail_('signInInvalid');
  }
  const properties = PropertiesService.getScriptProperties();
  const attemptsKey = 'attempts:' + name;
  withLock_(function () {
    const attempts = JSON.parse(properties.getProperty(attemptsKey) || '{"count":0,"until":0}');
    if (attempts.until > Date.now()) fail_('tooManyAttempts', Math.ceil((attempts.until - Date.now()) / 60000));
    attempts.count++;
    if (attempts.count >= MAX_ATTEMPTS) {
      attempts.count = 0;
      attempts.until = Date.now() + LOCK_MINUTES * 60000;
    }
    properties.setProperty(attemptsKey, JSON.stringify(attempts));
  });
  if (!passwordMatches_(password, account.key)) fail_('signInInvalid');
  properties.deleteProperty(attemptsKey);
  return account;
}

/** Closes the sessions on every other device, and returns a new one for this one. */
function changePassword_(current, password) {
  const name = account_.name;
  password = String(password || '');
  validatePassword_(password, name);
  checkPassword_(name, String(current || ''));
  const key = hashPassword_(password, newSecret_(), HASH_ROUNDS);
  return withLock_(function () {
    const account = findAccount_(name);
    sheet_(SHEETS.accounts).getRange(account.row, 4).setValue(text_(key));
    account.key = key;
    signOut_();
    return { token: createSession_(account) };
  });
}

// ---------- Sessions ----------

// Only a hash of each session is stored, so reading the storage is not enough to use one.
// Each session remembers which password opened it: changing or clearing the password closes it.

function createSession_(account) {
  const properties = PropertiesService.getScriptProperties();
  const stored = properties.getProperties();
  Object.keys(stored).forEach(function (key) {
    if (key.indexOf('session:') === 0 && JSON.parse(stored[key]).expires < Date.now()) properties.deleteProperty(key);
  });
  const token = newSecret_();
  properties.setProperty('session:' + sha256_(token), JSON.stringify({
    account: account.name, key: sha256_(account.key), expires: Date.now() + SESSION_DAYS * DAY
  }));
  return token;
}

function openSession_(token) {
  if (typeof token !== 'string' || !/^[0-9a-f]{64}$/.test(token)) fail_('sessionExpired');
  session_ = 'session:' + sha256_(token);
  const session = JSON.parse(PropertiesService.getScriptProperties().getProperty(session_) || 'null');
  if (!session || session.expires < Date.now()) fail_('sessionExpired');
  const account = findAccount_(session.account);
  if (!account || !account.key || account.status !== ACCOUNT_ACTIVE || sha256_(account.key) !== session.key) fail_('sessionExpired');
  account_ = account;
}

function signOut_() {
  PropertiesService.getScriptProperties().deleteProperty(session_);
}

function newSecret_() {
  return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
}

// ---------- Invitations ----------

/** Only the owner can invite. Each invitation works once, for a week. */
function createInvitation_() {
  if (!account_.owner) fail_('ownerOnly');
  return withLock_(function () { return addInvitation_(new Date(Date.now() + INVITATION_DAYS * DAY)); });
}

function addInvitation_(expires) {
  // 12 characters out of 32, without the ones that look alike.
  const hash = sha256_(newSecret_());
  let code = '';
  for (let i = 0; i < 12; i++) code += 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[parseInt(hash.substr(i * 2, 2), 16) % 32];
  const link = APP_URL + '?invitation=' + code;
  appendRow_(sheet_(SHEETS.invitations), [text_(code), text_(link), new Date(), expires, '', '']);
  return { code: code, link: link };
}

function cleanInvitation_(value) {
  const code = String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return code.length === 12 ? code : '';
}

/** Row of an invitation that can still be used. */
function findInvitation_(value) {
  const code = cleanInvitation_(value);
  const i = code ? rows_(sheet_(SHEETS.invitations)).findIndex(function (r) {
    return cleanInvitation_(r[0]) === code && r[4] === '' && (r[3] === '' || (r[3] instanceof Date && r[3].getTime() > Date.now()));
  }) : -1;
  if (i === -1) fail_('invitationInvalid');
  return i + 2;
}

// ---------- First use ----------

/**
 * Prepares a spreadsheet that has no accounts yet. It only adds columns and tabs.
 * Rows without an account belong to the owner, so the list that was already there stays as it is.
 */
function setUp_() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  if (book.getSheetByName(SHEETS.accounts)) return;
  withLock_(function () {
    if (book.getSheetByName(SHEETS.accounts)) return;
    [[SHEETS.products, 11], [SHEETS.rooms, 4], [SHEETS.budget, 3], [SHEETS.history, 9]].forEach(function (place) {
      const sheet = sheet_(place[0]);
      if (sheet.getMaxColumns() < place[1]) sheet.insertColumnsAfter(sheet.getMaxColumns(), place[1] - sheet.getMaxColumns());
      sheet.getRange(1, place[1]).setValue('Cuenta');
    });
    // The list of valid rooms had a limit of rows that several people could reach.
    const products = sheet_(SHEETS.products);
    products.getRange(2, 3, products.getMaxRows() - 1, 1).setDataValidation(SpreadsheetApp.newDataValidation()
      .requireValueInRange(sheet_(SHEETS.rooms).getRange('A2:A'), true).setAllowInvalid(false).build());

    const invitations = book.getSheetByName(SHEETS.invitations) || book.insertSheet(SHEETS.invitations, book.getNumSheets());
    if (invitations.getLastRow() < 1) {
      invitations.getRange(1, 1, 1, 6).setValues([['Código', 'Enlace', 'Creada', 'Vence', 'Usada por', 'Usada el']]);
      invitations.setFrozenRows(1);
      addInvitation_(''); // for the owner, the only one who can read it
    }
    // Last, because this tab means that everything is ready.
    const accounts = book.insertSheet(SHEETS.accounts, book.getNumSheets());
    accounts.getRange(1, 1, 1, 6).setValues([['Usuario', 'Rol', 'Estado', 'Contraseña protegida', 'Creada', 'Último ingreso']]);
    accounts.setFrozenRows(1);
    accounts.getRange(2, 3, accounts.getMaxRows() - 1, 1).setDataValidation(SpreadsheetApp.newDataValidation()
      .requireValueInList([ACCOUNT_ACTIVE, 'Bloqueada'], true).setAllowInvalid(false).build());
  });
}

/**
 * Password hashing: PBKDF2-HMAC-SHA256, written here because Apps Script has no built-in version and calling
 * Utilities once per round would be far too slow. tools/test.js compares it with the one in Node.js.
 */

// OWASP's minimum for this algorithm. Each password keeps its own number, so raising it does not break the old ones.
const HASH_ROUNDS = 600000;

const SHA256_START = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
const SHA256_K = new Int32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);

/** Returns "pbkdf2-sha256$rounds$salt$hash", the only form in which a password is stored. */
function hashPassword_(password, salt, rounds) {
  return ['pbkdf2-sha256', rounds, salt, pbkdf2_(password.normalize('NFKC'), salt, rounds)].join('$');
}

function passwordMatches_(password, stored) {
  const parts = String(stored).split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2-sha256' || !(Number(parts[1]) > 0)) return false;
  const hash = hashPassword_(password, parts[2], Number(parts[1]));
  // Always compares every character, so the time taken says nothing about how many are right.
  let difference = hash.length ^ stored.length;
  for (let i = 0; i < hash.length; i++) difference |= hash.charCodeAt(i) ^ stored.charCodeAt(i);
  return difference === 0;
}

function sha256_(text) {
  return hex_(digest_(SHA256_START, bytes_(text), 0));
}

/** One block of 32 bytes, in hexadecimal. */
function pbkdf2_(password, salt, rounds) {
  let key = bytes_(password);
  if (key.length > 64) key = wordBytes_(digest_(SHA256_START, key, 0));
  const pad = function (value) {
    const block = new Int32Array(16);
    for (let i = 0; i < 64; i++) block[i >> 2] |= ((key[i] || 0) ^ value) << (24 - 8 * (i % 4));
    const state = new Int32Array(SHA256_START);
    compress_(state, block);
    return state;
  };
  const inner = pad(0x36);
  const outer = pad(0x5c);

  // Every round hashes 32 bytes after a 64-byte key, so the rest of the block never changes.
  const block = new Int32Array(16);
  block[8] = 0x80000000;
  block[15] = 96 * 8;
  const state = new Int32Array(8);
  const outerHash = function (words) {
    block.set(words);
    state.set(outer);
    compress_(state, block);
  };
  outerHash(digest_(inner, bytes_(salt).concat([0, 0, 0, 1]), 64));
  const result = new Int32Array(state);
  for (let round = 1; round < rounds; round++) {
    block.set(state);
    state.set(inner);
    compress_(state, block);
    outerHash(state);
    for (let i = 0; i < 8; i++) result[i] ^= state[i];
  }
  return hex_(result);
}

/** Hashes the bytes that follow the ones already included in "start". */
function digest_(start, bytes, already) {
  const state = new Int32Array(start);
  const words = new Int32Array(Math.ceil((bytes.length + 9) / 64) * 16);
  bytes.concat([0x80]).forEach(function (byte, i) { words[i >> 2] |= byte << (24 - 8 * (i % 4)); });
  words[words.length - 1] = (already + bytes.length) * 8;
  for (let i = 0; i < words.length; i += 16) compress_(state, words.subarray(i, i + 16));
  return state;
}

const SHA256_W = new Int32Array(64);

function compress_(state, block) {
  const w = SHA256_W;
  const k = SHA256_K;
  for (let i = 0; i < 16; i++) w[i] = block[i];
  for (let i = 16; i < 64; i++) {
    const x = w[i - 15];
    const y = w[i - 2];
    w[i] = w[i - 16] + w[i - 7]
      + ((x >>> 7 | x << 25) ^ (x >>> 18 | x << 14) ^ x >>> 3)
      + ((y >>> 17 | y << 15) ^ (y >>> 19 | y << 13) ^ y >>> 10) | 0;
  }
  let a = state[0], b = state[1], c = state[2], d = state[3], e = state[4], f = state[5], g = state[6], h = state[7];
  for (let i = 0; i < 64; i++) {
    const t1 = h + ((e >>> 6 | e << 26) ^ (e >>> 11 | e << 21) ^ (e >>> 25 | e << 7)) + (e & f ^ ~e & g) + k[i] + w[i] | 0;
    const t2 = ((a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10)) + (a & b ^ a & c ^ b & c) | 0;
    h = g; g = f; f = e; e = d + t1 | 0; d = c; c = b; b = a; a = t1 + t2 | 0;
  }
  state[0] += a; state[1] += b; state[2] += c; state[3] += d; state[4] += e; state[5] += f; state[6] += g; state[7] += h;
}

/** Text as UTF-8 bytes. Apps Script has no TextEncoder. */
function bytes_(text) {
  return Array.from(unescape(encodeURIComponent(text)), function (c) { return c.charCodeAt(0); });
}

function wordBytes_(words) {
  return [].concat.apply([], Array.from(words, function (word) { return [word >>> 24, word >>> 16 & 255, word >>> 8 & 255, word & 255]; }));
}

function hex_(words) {
  return Array.from(words, function (word) { return (word >>> 0).toString(16).padStart(8, '0'); }).join('');
}

  const functions = { signIn, signUp, api };
  const runner = (success, failure) => new Proxy({}, { get: (_, k) =>
    k === 'withSuccessHandler' ? f => runner(f, failure) :
    k === 'withFailureHandler' ? f => runner(success, f) :
    (...args) => setTimeout(() => {
      let r;
      try { r = JSON.parse(JSON.stringify(functions[k](...args) ?? null)); } catch (e) { return failure(e); }
      success(r);
    }, 150) });
  window.google = { script: { run: runner() } };
  window.invitation = '';

  // The demo opens with the session of an account called "demo", which owns the sample list.
  setUp_();
  appendRow_(sheet_(SHEETS.accounts), ['demo', OWNER, ACCOUNT_ACTIVE, 'demo', new Date(), new Date()]);
  localStorage.setItem('shopping-session', createSession_(findAccount_('demo')));
  if (localStorage.getItem('demo-preferences')) properties['preferences:demo'] = localStorage.getItem('demo-preferences');
  window.demoSheets = sheets; // To look at the simulated spreadsheet from the browser console, and for tools/test.js.
  window.demoProperties = properties;
})();
