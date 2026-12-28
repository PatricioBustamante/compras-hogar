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
    if (!/^[a-z0-9][a-z0-9._%+@-]{2,59}$/.test(name)) fail_('usernameInvalid');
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
        sheet.getRange(existing.row, 2).setValue(text_(key));
      } else {
        if (hasData_(name)) fail_('usernameTaken');
        const role = accounts_().length ? GUEST : OWNER;
        appendRow_(sheet, [text_(name), text_(key), role, ACCOUNT_ACTIVE, new Date(), new Date()]);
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
    return { name: cleanName_(r[0]), key: String(r[1]), owner: r[2] === OWNER, status: String(r[3]), row: i + 2 };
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
  if (password.toLowerCase().indexOf(name.split('@')[0]) !== -1 || /^(.)\1*$/.test(password)) fail_('passwordWeak');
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
    sheet_(SHEETS.accounts).getRange(account.row, 2).setValue(text_(key));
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
    accounts.getRange(1, 1, 1, 6).setValues([['Usuario', 'Contraseña protegida', 'Rol', 'Estado', 'Creada', 'Último ingreso']]);
    accounts.setFrozenRows(1);
    accounts.getRange(2, 4, accounts.getMaxRows() - 1, 1).setDataValidation(SpreadsheetApp.newDataValidation()
      .requireValueInList([ACCOUNT_ACTIVE, 'Bloqueada'], true).setAllowInvalid(false).build());
  });
}
