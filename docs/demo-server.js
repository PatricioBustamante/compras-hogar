// DEMO: simulates the Google spreadsheet in memory. Products, rooms and budget reset on reload; preferences stay in the browser.
// tools/build.js puts the real server code (apps-script/Code.gs) inside.
(function () {
  class Sheet {
    constructor(rows) { this.rows = rows; }
    getLastRow() { return this.rows.length; }
    getLastColumn() { return this.rows[0].length; }
    getMaxRows() { return 1000; }
    insertRowsAfter() {}
    deleteRow(n) { this.rows.splice(n - 1, 1); }
    getRange(r, c, height = 1, width = 1) {
      const rows = this.rows;
      const range = {
        getValues: () => Array.from({ length: height }, (_, i) => Array.from({ length: width }, (_, j) => (rows[r - 1 + i] || [])[c - 1 + j] ?? '')),
        setValues: v => v.forEach((row, i) => {
          if (!rows[r - 1 + i]) rows[r - 1 + i] = rows[0].map(() => '');
          row.forEach((x, j) => { rows[r - 1 + i][c - 1 + j] = typeof x === 'string' ? x.replace(/^'/, '') : x; });
        }),
        setValue: x => range.setValues([[x]])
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
  let n = 0;
  const SpreadsheetApp = { getActiveSpreadsheet: () => ({ getSheetByName: x => sheets[x] || null, getSpreadsheetTimeZone: () => '' }), flush() {} };
  const LockService = { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) };
  const PropertiesService = { getUserProperties: () => ({ setProperties: p => localStorage.setItem('demo-preferences', JSON.stringify(p)) }) };
  const Utilities = {
    getUuid: () => 'demo-' + (++n),
    formatDate: d => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, '0')).join('-'),
    parseDate: day => new Date(day + 'T00:00:00')
  };

  // Copy of Code.gs
  /**
 * Home shopping list.
 * This code lives inside the spreadsheet that works as the database. The interface comes from GitHub Pages.
 * @OnlyCurrentDoc
 */

// Where GitHub Pages publishes the interface (docs/ in the repository).
const SITE_URL = 'https://patriciobustamante.github.io/compras-hogar/';

// The spreadsheet is in Spanish. These names must match its tabs and values;
// the rest of the code uses only the English keys.
const SHEETS = { products: 'Productos', options: 'Opciones', rooms: 'Salones', budget: 'Presupuesto', history: 'Historial' };
const PRIORITIES = { high: 'Alta', medium: 'Media', low: 'Baja' };
const STATUSES = { pending: 'Pendiente', bought: 'Comprado' };

const MAX_ROOMS = 50;
const MAX_QUANTITY = 999;

const LANGUAGES = ['automatic', 'es', 'en'];
const THEMES = ['automatic', 'light', 'dark'];
const TITLES = { es: 'Compras del departamento', en: 'Home shopping list' };

function doGet() {
  let language = readPreferences_().language;
  if (language === 'automatic') language = /^es/i.test(Session.getActiveUserLocale()) ? 'es' : 'en';
  const page = HtmlService.createTemplateFromFile('Index');
  page.siteUrl = SITE_URL;
  return page.evaluate()
    .setTitle(TITLES[language])
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/** Returns the rooms, the budget and every product with its purchase options. */
function getData() {
  return withLock_(readAll_);
}

/** Creates or updates a product and its purchase options. */
function saveProduct(input) {
  return change_(function () {
    const product = validateProduct_(input);
    const sheet = sheet_(SHEETS.products);

    if (product.id) {
      const row = findRow_(sheet, product.id);
      if (!row) fail_('productMissing');
      sheet.getRange(row, 2, 1, 5).setValues([productColumns_(product)]);
      sheet.getRange(row, 8).setValue(product.quantity);
    } else {
      product.id = Utilities.getUuid();
      appendRow_(sheet, [text_(product.id)].concat(productColumns_(product), [new Date(), product.quantity]));
    }

    saveOptions_(product.id, product.options);
  });
}

/**
 * Marks a product as bought or to buy. A bought product gets its purchase: { paid, date }, where paid may be null
 * and date defaults to today. A product that goes back to the list loses it.
 */
function setStatus(id, status, purchase) {
  return change_(function () {
    if (!STATUSES[status]) fail_('statusInvalid');
    const columns = status === 'bought' ? purchaseColumns_(purchase || {}) : ['', ''];
    const sheet = sheet_(SHEETS.products);
    const row = findRow_(sheet, id);
    if (!row) fail_('productMissing');
    sheet.getRange(row, 5).setValue(STATUSES[status]);
    sheet.getRange(row, 9, 1, 2).setValues([columns]);
  });
}

/** Saves what was paid in total for a bought product, and when. */
function savePurchase(id, purchase) {
  return change_(function () {
    const columns = purchaseColumns_(purchase);
    const sheet = sheet_(SHEETS.products);
    const row = findRow_(sheet, id);
    if (!row) fail_('productMissing');
    if (sheet.getRange(row, 5).getValues()[0][0] !== STATUSES.bought) fail_('productNotBought');
    sheet.getRange(row, 9, 1, 2).setValues([columns]);
  });
}

/** Records that the prices of a product were checked today and have not changed. */
function confirmPrices(productId) {
  return change_(function () {
    const sheet = sheet_(SHEETS.options);
    rows_(sheet).forEach(function (r, i) {
      if (String(r[1]) === String(productId) && amount_(r[3])) sheet.getRange(i + 2, 6).setValue(new Date());
    });
  });
}

/** Saves the budget: { total, rooms: [{ name, amount }] }. A null amount means "no budget". */
function saveBudget(input) {
  return change_(function () {
    const total = validateAmount_(input.total, 'budgetInvalid');
    const amounts = new Map((input.rooms || []).map(function (room) {
      return [String(room.name), validateAmount_(room.amount, 'budgetInvalid')];
    }));
    const current = readRooms_();
    if (amounts.size !== current.length || !current.every(function (name) { return amounts.has(name); })) fail_('roomsChanged');

    const sheet = sheet_(SHEETS.rooms);
    rows_(sheet).forEach(function (r, i) {
      if (r[0] !== '') sheet.getRange(i + 2, 3).setValue(cell_(amounts.get(String(r[0]))));
    });
    sheet_(SHEETS.budget).getRange(2, 1, 1, 2).setValues([['Total', cell_(total)]]);
  });
}

function deleteProduct(id) {
  return change_(function () {
    saveOptions_(id, []);
    const sheet = sheet_(SHEETS.products);
    const row = findRow_(sheet, id);
    if (row) deleteRow_(sheet, row);
  });
}

/**
 * Saves the whole list of rooms, in order. Products follow their room.
 * rooms: [{ original, name }], where original is the current name, or empty for a new room.
 * removed: [{ name, moveTo }], where moveTo is the new home of its products, if it has any.
 */
function saveRooms(input) {
  return change_(function () {
    const sheet = sheet_(SHEETS.rooms);
    const products = sheet_(SHEETS.products);
    const current = readRooms_();
    const plan = planRooms_(input, current, rows_(products).map(function (r) { return String(r[2]); }));

    // Rooms go first: the spreadsheet only accepts products in a listed room.
    const budgets = readBudgets_();
    const originals = new Map(input.rooms.map(function (room) { return [String(room.name).trim(), String(room.original || '')]; }));
    const height = Math.max(sheet.getLastRow() - 1, plan.names.length);
    if (height + 1 > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), height + 1 - sheet.getMaxRows());
    const values = [];
    for (let i = 0; i < height; i++) {
      const name = plan.names[i];
      values.push(i < plan.names.length ? [text_(name), i + 1, cell_(budgets.get(originals.get(name)))] : ['', '', '']);
    }
    sheet.getRange(2, 1, height, 3).setValues(values);
    SpreadsheetApp.flush();

    rows_(products).forEach(function (r, i) {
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
function savePreferences(preferences) {
  PropertiesService.getUserProperties().setProperties(cleanPreferences_(preferences));
}

function readPreferences_() {
  return cleanPreferences_(PropertiesService.getUserProperties().getProperties());
}

function cleanPreferences_(p) {
  return {
    language: LANGUAGES.indexOf(p.language) === -1 ? 'automatic' : p.language,
    theme: THEMES.indexOf(p.theme) === -1 ? 'automatic' : p.theme
  };
}

// ---------- Read ----------

function readRooms_() {
  const names = rows_(sheet_(SHEETS.rooms))
    .filter(function (r) { return r[0] !== ''; })
    .sort(function (a, b) { return Number(a[1]) - Number(b[1]); })
    .map(function (r) { return String(r[0]); });
  return names.filter(function (name, i) { return names.indexOf(name) === i; });
}

/** Budget of each room that has one. */
function readBudgets_() {
  const budgets = new Map();
  rows_(sheet_(SHEETS.rooms)).forEach(function (r) {
    const name = String(r[0]);
    if (name && amount_(r[2]) !== null && !budgets.has(name)) budgets.set(name, amount_(r[2]));
  });
  return budgets;
}

function readBudget_() {
  return {
    total: amount_(sheet_(SHEETS.budget).getRange(2, 2).getValues()[0][0]),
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
    .filter(function (r) { return r[1] !== ''; })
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
    rows.push([new Date(), 'App', action, item.type, text_(item.name), field, historyCell_(from), historyCell_(to)]);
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

/** Stops with an error code. Its wording, in each language, is in Text.html. */
function fail_(code, detail) {
  throw new Error(code + (detail ? '|' + detail : ''));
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

function findRow_(sheet, id) {
  const i = rows_(sheet).findIndex(function (r) { return String(r[0]) === String(id); });
  return i === -1 ? null : i + 2;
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
  lock.waitLock(15000);
  try {
    const result = action();
    SpreadsheetApp.flush();
    return result;
  } finally {
    lock.releaseLock();
  }
}

  const functions = { getData, saveProduct, setStatus, savePurchase, confirmPrices, deleteProduct, saveRooms, saveBudget, savePreferences };
  const runner = (success, failure) => new Proxy({}, { get: (_, k) =>
    k === 'withSuccessHandler' ? f => runner(f, failure) :
    k === 'withFailureHandler' ? f => runner(success, f) :
    (...args) => setTimeout(() => {
      let r;
      try { r = JSON.parse(JSON.stringify(functions[k](...args) ?? null)); } catch (e) { return failure(e); }
      success(r);
    }, 150) });
  window.google = { script: { run: runner() } };
  window.preferences = JSON.parse(localStorage.getItem('demo-preferences')) || { language: 'automatic', theme: 'automatic' };
  window.demoSheets = sheets; // To look at the simulated spreadsheet from the browser console.
})();
