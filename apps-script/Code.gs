/**
 * Home shopping list.
 * This file has the lists; Accounts.gs decides who is asking and Password.gs protects the passwords.
 * This is the backend: it lives inside the spreadsheet that works as the database. The interface is in GitHub Pages.
 * @OnlyCurrentDoc
 */

// The address of the app: where GitHub Pages publishes the interface (docs/ in the repository).
const SITE_URL = 'https://patriciobustamante.github.io/compras-hogar/';

// The spreadsheet is in Spanish. These names must match its tabs and values;
// the rest of the code uses only the English keys.
const SHEETS = { products: 'Productos', options: 'Precios', rooms: 'Salones', budget: 'Presupuesto', history: 'Historial', accounts: 'Usuarios', invitations: 'Invitaciones' };
const PRIORITIES = { high: 'Alta', medium: 'Media', low: 'Baja' };
const STATUSES = { pending: 'Pendiente', bought: 'Comprado' };

const MAX_ROOMS = 50;
const MAX_QUANTITY = 999;

const LANGUAGES = ['automatic', 'es', 'en'];
const THEMES = ['automatic', 'light', 'dark'];

/** The interface sends every request here, as JSON: { action, token, args }. The answer is { value } or { error }. */
function doPost(e) {
  const answer = respond_(function () { return answer_(JSON.parse(e.postData.contents)); });
  return ContentService.createTextOutput(JSON.stringify(answer)).setMimeType(ContentService.MimeType.JSON);
}

/** Sends old links to the interface. The first visit of all prepares the spreadsheet. */
function doGet(e) {
  setUp_();
  const invitation = cleanInvitation_(e && e.parameter && e.parameter.invitation);
  const page = HtmlService.createTemplateFromFile('Index');
  page.spanish = /^es/i.test(Session.getActiveUserLocale());
  page.link = SITE_URL + (invitation ? '?invitation=' + invitation : '');
  return page.evaluate()
    .setTitle(page.spanish ? 'Compras del departamento' : 'Home shopping list')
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

    saveOptions_(product.id, product.options, product.name);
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
      if (String(r[1]) === String(productId) && amount_(r[4])) sheet.getRange(i + 2, 8).setValue(new Date());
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
      store: String(r[3]),
      price: amount_(r[4]) || null,
      shipping: amount_(r[5]),
      link: String(r[6]),
      updated: day_(r[7])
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

/** The name of the product and the account are only there so the tab can be read; the app goes by the ids. */
function saveOptions_(productId, options, name) {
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
    const same = Number(current[4]) === Number(option.price) && Number(current[5]) === Number(option.shipping);
    sheet.getRange(i + 2, 3, 1, 7).setValues([optionColumns_(name, option, same && current[7] !== '' ? current[7] : new Date())]);
  }

  options.forEach(function (o) {
    if (o.saved) return;
    appendRow_(sheet, [text_(Utilities.getUuid()), text_(productId)].concat(optionColumns_(name, o, new Date())));
  });
}

function productColumns_(p) {
  return [text_(p.name), text_(p.room), PRIORITIES[p.priority], STATUSES[p.status], text_(p.notes)];
}

function optionColumns_(name, o, updated) {
  return [text_(name), text_(o.store), cell_(o.price), cell_(o.shipping), text_(o.link), updated, text_(account_.name)];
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
        'Tienda': o.store, 'Precio por unidad (CLP)': o.price, 'Despacho (CLP)': o.shipping, 'Enlace': o.link, 'Actualizado': o.updated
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
