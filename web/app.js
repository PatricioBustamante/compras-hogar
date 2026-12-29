// The backend: the Apps Script web app (apps-script/). It checks the session in every request.
const API_URL = 'https://script.google.com/macros/s/AKfycbxKF74YqNFZpsbPnRSO79-NrdjraDuhxJJIwwVZYtV0_QDYg3M66EdGPh1MpRKuY_sR/exec';

/** Small storage of the browser. Some private modes do not allow it: then it lasts until the page closes. */
const storage = {
  values: {},
  get(key) {
    try { return localStorage.getItem('shopping-' + key); } catch (_) { return this.values[key] ?? null; }
  },
  set(key, value) {
    this.values[key] = value;
    try {
      if (value === null) localStorage.removeItem('shopping-' + key);
      else localStorage.setItem('shopping-' + key, value);
    } catch (_) { /* the copy in memory is enough */ }
  }
};

// The account keeps the preferences. The copy in the browser is for the sign-in screen.
const preferences = { language: 'automatic', theme: 'automatic', ...JSON.parse(storage.get('preferences') || '{}') };
let language;

function applyPreferences() {
  const page = document.documentElement;
  language = TEXT[preferences.language] ? preferences.language : /^es/i.test(navigator.language) ? 'es' : 'en';
  page.lang = language;
  if (preferences.theme === 'automatic') delete page.dataset.theme;
  else page.dataset.theme = preferences.theme;
  storage.set('preferences', JSON.stringify(preferences));
}
applyPreferences();

const $ = id => document.getElementById(id);
const PRIORITIES = ['high', 'medium', 'low'];
const NUMBER_FORMAT = { es: 'es-CL', en: 'en-US' };
let data = { rooms: [], products: [], budget: { total: null, rooms: [] } };
let loadState = 'loading'; // 'loading', 'ready' or 'failed'
let view = 'pending'; // 'pending', 'bought' or 'search'
let activeRoom = '';
let editing = null;
let session = storage.get('session'); // proves to the server who is asking; null when signed out

/** Text in the current language. Extra arguments fill in the ones that need data. */
function t(key, ...args) {
  const text = TEXT[language][key];
  return typeof text === 'function' ? text(...args) : text;
}

const formatNumber = n => Math.round(n).toLocaleString(NUMBER_FORMAT[language]);
const money = n => '$' + formatNumber(n);

function create(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** Sends a request to the backend. As plain text, because Google does not answer the check that browsers make before sending JSON. */
async function call(action, args, token) {
  let answer;
  try {
    const response = await fetch(API_URL, { method: 'POST', credentials: 'omit', body: JSON.stringify({ action, token, args }) });
    answer = await response.json();
  } catch (_) {
    throw new Error('connectionFailed');
  }
  if (answer.error) throw new Error(answer.error);
  return answer.value;
}

/** Does something with the list of the person who is signed in. */
async function server(name, ...args) {
  try {
    return await call(name, args, session);
  } catch (e) {
    if (e.message === 'sessionExpired') endSession(e);
    throw e;
  }
}

// One change at a time and in order, so a slow one never overwrites the next.
let lastSave = Promise.resolve();

function save(name, ...args) {
  const call = lastSave.then(() => server(name, ...args));
  lastSave = call.catch(() => {});
  return call;
}

/** Turns an error code such as "sheetMissing|Productos" into a sentence. Other errors are shown as they come. */
function errorText(error) {
  const message = String(error.message || error).replace(/^Error: /, '');
  const [code, ...detail] = message.split('|');
  const text = Object.hasOwn(TEXT[language].errors, code) ? TEXT[language].errors[code] : message;
  return typeof text === 'function' ? text(detail.join('|')) : text;
}

function showError(id, error) {
  $(id).replaceChildren(create('span', '', error ? errorText(error) : ''));
  $(id).hidden = !error;
}

function receive(newData) {
  data = newData;
  loadState = 'ready';
  if (activeRoom && !rooms().includes(activeRoom)) activeRoom = '';
  $('add').disabled = $('settings-rooms').disabled = $('settings-budget').disabled = false;
  showError('error');
  render();
}

// Includes rooms that are no longer listed but still have products. An empty name means "no room".
const rooms = () => [...new Set([...data.rooms, ...data.products.map(p => p.room)])];
const roomName = room => room || t('noRoom');
/** What a product costs in one store: every unit plus shipping. */
const costIn = (o, p) => o.price === null ? null : o.price * p.quantity + (o.shipping || 0);
const sorted = p => [...p.options].sort((a, b) => (costIn(a, p) ?? Infinity) - (costIn(b, p) ?? Infinity));
const bestCost = p => p.options.length ? costIn(sorted(p)[0], p) : null;
/** What counts in the totals: what was paid or, until that is known, the best cost. */
const amountOf = p => p.status === 'bought' && p.paid !== null ? p.paid : bestCost(p);
const sum = products => products.reduce((total, p) => total + (amountOf(p) || 0), 0);
const byPriority = (a, b) => PRIORITIES.indexOf(a.priority) - PRIORITIES.indexOf(b.priority) || a.name.localeCompare(b.name, language);

/** Today as yyyy-mm-dd, in the time of the device. */
function today() {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, '0')).join('-');
}

// At noon, so no time change moves it to another day.
const toDate = day => new Date(day + 'T12:00:00');

function shortDate(day) {
  const options = { day: 'numeric', month: 'short' };
  if (day.slice(0, 4) !== today().slice(0, 4)) options.year = 'numeric';
  return toDate(day).toLocaleDateString(NUMBER_FORMAT[language], options);
}

const DAYS_UNTIL_OLD = 30;
const isOld = o => o.price !== null && Boolean(o.updated) && (toDate(today()) - toDate(o.updated)) / 864e5 > DAYS_UNTIL_OLD;

// ---------- List ----------

function render() {
  const searching = view === 'search', ready = loadState === 'ready';
  const inView = data.products.filter(p => p.status === view).sort(byPriority);
  const chosen = inView.filter(p => activeRoom === '' || p.room === activeRoom);
  $('title').textContent = $('small-title').textContent = t({ pending: 'toBuy', bought: 'bought', search: 'search' }[view]);
  $('search-form').hidden = !searching;
  $('rooms').hidden = searching || !ready;
  $('total-block').hidden = searching;
  $('budget').hidden = searching || !ready;
  document.querySelectorAll('[data-view]').forEach(b => b.dataset.view === view ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  renderTotal(chosen);
  if (ready) renderRooms();
  if (ready) renderBudget();
  $('list').replaceChildren(...(loadState === 'loading' ? [loadingRows()] : !ready ? [] : searching ? results($('search').value.trim()) : groups(chosen)).filter(Boolean));
}

/** The shape of the list while it loads. The text above says so in words. */
function loadingRows() {
  const box = create('div', 'ds-group');
  box.setAttribute('aria-hidden', 'true');
  box.append(...[1, 2, 3, 4].map(() => {
    const row = create('div', 'loading-row');
    row.append(create('span', 'ds-skeleton'), create('span', 'ds-skeleton'));
    return row;
  }));
  return box;
}

function renderTotal(products) {
  const ready = loadState === 'ready';
  $('total-title').textContent = t(view === 'bought' ? 'totalBought' : 'totalToBuy', activeRoom);
  $('total').textContent = ready ? money(sum(products)) : '$–';
  $('summary').textContent = ready ? (view === 'bought'
    ? t('summaryBought', products.length, products.filter(p => p.paid === null).length)
    : t('summary', products.length, products.filter(p => bestCost(p) === null).length))
    : t(loadState === 'failed' ? 'loadFailed' : 'loading');
}

/** Budget of a room, or of the whole list if the room is empty. Null when there is none. */
function budgetFor(room) {
  if (room) return data.budget.rooms.find(r => r.name === room)?.amount ?? null;
  if (data.budget.total !== null) return data.budget.total;
  return data.budget.rooms.length ? data.budget.rooms.reduce((total, r) => total + r.amount, 0) : null;
}

function renderBudget() {
  const box = $('budget'), budget = budgetFor(activeRoom);
  box.className = 'ds-card budget' + (budget === null ? ' budget--empty' : '');
  const arrow = create('span', 'ds-symbol');
  arrow.innerHTML = '{{icon:next}}';
  if (budget === null) return box.replaceChildren(t('setBudget', activeRoom), arrow);

  const products = data.products.filter(p => activeRoom === '' || p.room === activeRoom);
  const spent = sum(products.filter(p => p.status === 'bought')), planned = sum(products.filter(p => p.status === 'pending'));
  const left = budget - spent, rest = left - planned;
  const line = (className, ...texts) => {
    const e = create('span', className);
    e.append(...texts.map(text => typeof text === 'string' ? create('span', '', text) : text));
    return e;
  };
  // If everything does not fit in the budget, the bar shows the proportion between both parts.
  const bar = create('span', 'ds-progress__bar'), full = Math.max(budget, spent + planned) || 1;
  bar.setAttribute('aria-hidden', 'true');
  bar.append(...[spent, planned].map(part => {
    const e = create('span');
    e.style.width = part / full * 100 + '%';
    return e;
  }));
  const result = !planned ? '' : rest < 0 ? t('listExceeds', money(-rest)) : t('listFits', money(rest));
  const parts = [line('ds-progress__label', activeRoom ? t('budgetOf', activeRoom) : t('budget'), money(budget)), bar,
    line('budget__amounts', t('spent', money(spent)), left < 0 ? t('overspent', money(-left)) : t('left', money(left))),
    line('budget__result', result, arrow)];
  box.classList.toggle('budget--over', rest < 0);
  box.replaceChildren(...parts);
}

function renderRooms() {
  const position = $('rooms').scrollLeft;
  const filter = (room, label) => {
    const b = create('button', 'ds-filter', label);
    b.type = 'button';
    b.dataset.room = room;
    b.setAttribute('aria-pressed', room === activeRoom);
    b.onclick = () => {
      activeRoom = room;
      render();
      const current = [...$('rooms').children].find(x => x.dataset.room === room);
      current.focus({ preventScroll: true });
      current.scrollIntoView({ block: 'nearest', inline: 'center' });
    };
    return b;
  };
  $('rooms').replaceChildren(filter('', t('all')), ...rooms().filter(Boolean).map(room => {
    const b = filter(room, room), type = roomType(room);
    if (type) b.prepend(symbol(ROOM_TYPES[type].icon, room));
    return b;
  }), editRoomsButton());
  $('rooms').scrollLeft = position;
}

function editRoomsButton() {
  const b = create('button', 'ds-filter');
  b.type = 'button';
b.innerHTML = '{{icon:edit}}';
  b.append(t('edit'));
  b.setAttribute('aria-label', t('editRooms'));
  b.onclick = openRooms;
  return b;
}

/** Products to buy are grouped by priority; bought ones, by room. */
function groups(products) {
  if (!products.length) return [emptyState()];
  if (view === 'bought') return rooms().map(room => group(roomName(room), products.filter(p => p.room === room), false));
  return PRIORITIES.map(priority => group(t('withPriority')[priority], products.filter(p => p.priority === priority), !activeRoom));
}

function emptyState() {
  return view === 'pending'
    ? message(t('emptyToBuy', activeRoom), t('emptyToBuyHint'))
    : message(t('emptyBought', activeRoom), t('emptyBoughtHint'));
}

function message(title, text) {
  const box = create('div', 'ds-empty-state');
  box.append(create('h2', '', title), create('p', '', text));
  return box;
}

function results(query) {
  if (!query) return [];
  const found = data.products.filter(p => plain(p.name).includes(plain(query))).sort(byPriority);
  if (found.length) {
    return [group(t('toBuy'), found.filter(p => p.status === 'pending'), true),
      group(t('bought'), found.filter(p => p.status === 'bought'), true)];
  }
  const box = message(t('noResults'), t('noResultsHint', query));
  const add = create('button', 'ds-button', t('addQuery', query));
  add.type = 'button';
  add.onclick = () => openEditor(null, query);
  box.append(add);
  return [box];
}

function group(title, products, withRoom) {
  if (!products.length) return null;
  const section = create('section'), header = create('h2', 'ds-group-header'), list = create('ul', 'ds-group');
  header.append(create('span', '', title), create('span', 'ds-group-header__detail', money(sum(products))));
  list.append(...products.map(p => productItem(p, withRoom)));
  section.append(header, list);
  return section;
}

const withQuantity = p => p.name + (p.quantity > 1 ? ' × ' + p.quantity : '');

function productItem(p, withRoom) {
  const item = create('li', 'ds-item'), open = create('button', 'ds-item__action'), text = create('span', 'ds-item__text');
  const bought = p.status === 'bought', best = sorted(p)[0], price = amountOf(p);
  const detail = [withRoom && roomName(p.room), bought ? p.boughtOn && t('boughtOn', shortDate(p.boughtOn)) : price !== null && best.store].filter(Boolean).join(' · ');
  open.type = 'button';
  text.append(create('span', 'ds-item__title', withQuantity(p)));
  if (detail) text.append(create('span', 'ds-item__detail', detail));
  open.append(text, price === null ? create('span', 'ds-item__value ds-item__value--empty', t('noPrice')) : create('span', 'ds-item__value' + (bought && p.paid === null ? ' ds-item__value--empty' : ''), money(price)));
  open.onclick = () => openDetail(p);

  const checkbox = create('input', 'ds-checkbox');
  checkbox.type = 'checkbox';
  checkbox.checked = p.status === 'bought';
  checkbox.setAttribute('aria-label', t('checkboxLabel', p.name));
  checkbox.onchange = () => toggle(p);
  item.append(checkbox, open);
  return item;
}

// ---------- Mark as bought ----------

let lastChange = 0;

// Shown right away and saved in the background.
// Undo gives back the purchase that the product had.
async function toggle(p, withToast = true, purchase = null) {
  const status = p.status === 'pending' ? 'bought' : 'pending';
  const change = ++lastChange;
  const current = data.products.find(x => x.id === p.id) || p;
  const previous = { paid: current.paid, date: current.boughtOn };
  if (status === 'bought') purchase = { paid: purchase?.paid ?? null, date: purchase?.date || today() };
  Object.assign(current, { status, paid: purchase?.paid ?? null, boughtOn: purchase?.date || '' });
  const position = [...document.querySelectorAll('.ds-checkbox')].indexOf(document.activeElement);
  // Leaves time to see the check mark before the product changes lists.
  setTimeout(() => {
    render();
    const checkboxes = document.querySelectorAll('.ds-checkbox');
    if (position >= 0 && checkboxes.length) checkboxes[Math.min(position, checkboxes.length - 1)].focus({ preventScroll: true });
  }, position >= 0 ? 220 : 0);
  $('toast').hidden = !withToast;
  if (withToast) {
    $('toast-text').textContent = t(status === 'bought' ? 'nowBought' : 'nowToBuy', p.name);
    // It has actions, so it stays until it is closed or another one takes its place.
    $('undo').onclick = () => toggle(data.products.find(x => x.id === p.id) || current, false, previous);
    $('record').hidden = status !== 'bought';
    $('record').onclick = () => {
      $('toast').hidden = true;
      openPurchase(data.products.find(x => x.id === p.id) || current);
    };
  }
  try {
    const newData = await save('setStatus', p.id, status, purchase);
    if (change === lastChange) receive(newData);
  } catch (e) {
    $('toast').hidden = true;
    try { receive(await server('getData')); } catch (_) { /* the first error is the one shown */ }
    showError('error', e);
    $('error').scrollIntoView({ block: 'center' });
  }
}

// ---------- Detail with the price comparison ----------

/** One store. If it has a web link, the whole row opens it. */
function priceRow(o, p, best, compare) {
  const hasLink = /^https?:\/\//i.test(o.link);
  const row = create(hasLink ? 'a' : 'div', 'ds-row'), store = create('span', 'ds-row__text');
  const cost = costIn(o, p), price = create('span', 'ds-row__value', cost === null ? t('noPrice') : money(cost));
  store.append(create('span', '', o.store || t(hasLink ? 'viewInStore' : 'noStore')));
  if (hasLink) {
    row.href = o.link;
    row.target = '_blank';
    row.rel = 'noopener noreferrer';
    if (o.store) store.append(create('small', 'ds-row__link', t('viewInStore')));
  }
  if (cost !== null) {
    if (p.quantity > 1 || o.shipping) store.append(create('small', '', t('costDetail', p.quantity, money(o.price), o.shipping ? money(o.shipping) : '')));
    if (o.updated) store.append(create('small', isOld(o) ? 'ds-note--warning' : '', t(isOld(o) ? 'oldPrice' : 'priceDate', shortDate(o.updated))));
  }
  if (cost !== null && compare) {
    price.append(cost === best ? create('span', 'ds-badge ds-badge--success', t('bestPrice')) : create('small', '', t('priceDifference', money(cost - best))));
  }
  row.append(store, price);
  const item = create('li');
  item.append(row);
  return item;
}

function openDetail(p) {
  const options = sorted(p), best = bestCost(p);
  const about = create('div', 'about'), list = create('ul', 'ds-group');
  $('detail-name').textContent = withQuantity(p);
  about.append(symbol(iconFor(p.name), p.name), create('p', '', roomName(p.room) + ' · ' + t('withPriority')[p.priority]));
  if (options.length) {
    const compare = options.filter(o => o.price !== null).length > 1;
    list.append(...options.map(o => priceRow(o, p, best, compare)));
    if (p.status === 'pending' && options.some(isOld)) list.append(confirmRow(p));
  } else {
    list.append(create('li', 'ds-row', t('noPricesYet')));
  }
  const parts = [about, ...(p.status === 'bought' ? purchaseSection(p) : []), create('h3', 'ds-group-header', t('prices')), list];
  if (p.notes) {
    const box = create('div', 'ds-group');
    box.append(create('p', 'ds-row ds-row--prose', p.notes));
    parts.push(create('h3', 'ds-group-header', t('note')), box);
  }
  $('detail-body').replaceChildren(...parts);

  showError('detail-error');
  $('buy').textContent = t(p.status === 'bought' ? 'moveBack' : 'markBought');
  $('buy').onclick = () => { $('detail').close(); toggle(p); };
  $('edit').onclick = () => { $('detail').close(); openEditor(p); };
  if (!$('detail').open) $('detail').showModal();
  $('detail-body').parentElement.scrollTop = 0;
}

/** For old prices that were checked and are still right. */
function confirmRow(p) {
  const item = create('li'), b = create('button', 'ds-link', t('pricesUnchanged'));
  b.type = 'button';
  b.onclick = async () => {
    b.disabled = true;
    try {
      receive(await save('confirmPrices', p.id));
      const updated = data.products.find(x => x.id === p.id);
      if ($('detail').open && updated) openDetail(updated);
    } catch (e) {
      b.disabled = false;
      showError('detail-error', e);
    }
  };
  item.append(b);
  return item;
}

// ---------- Purchase ----------

function purchaseSection(p) {
  const box = create('div', 'ds-group');
  const row = (label, value) => {
    const e = create('div', 'ds-row');
    e.append(create('span', '', label), create('span', 'ds-row__value', value || t('notRecorded')));
    return e;
  };
  const edit = create('button', 'ds-row', t(p.paid === null ? 'recordPayment' : 'editPurchase'));
  edit.type = 'button';
  edit.onclick = () => { $('detail').close(); openPurchase(p); };
  box.append(row(t('totalPaid'), p.paid !== null && money(p.paid)), row(t('purchaseDate'), p.boughtOn && shortDate(p.boughtOn)), edit);
  return [create('h3', 'ds-group-header', t('purchase')), box];
}

function openPurchase(p) {
  const cost = bestCost(p);
  $('paid').value = p.paid === null ? '' : formatNumber(p.paid);
  $('paid').placeholder = cost === null ? '$0' : money(cost);
  $('bought-on').value = p.boughtOn || today();
  showError('purchase-error');
  $('purchase-form').onsubmit = e => {
    e.preventDefault();
    sendForm('purchase', 'purchase-error', 'save-purchase', 'savePurchase', () => {
      if (!$('bought-on').value) throw new Error('dateInvalid');
      return [p.id, { paid: readAmount($('paid').value, 'paidInvalid'), date: $('bought-on').value }];
    });
  };
  $('purchase').showModal();
  $('paid').focus();
}

// ---------- Budget ----------

function openBudget() {
  const show = amount => amount === null ? '' : formatNumber(amount);
  $('budget-total').value = show(data.budget.total);
  $('budget-rooms').replaceChildren(...data.rooms.map(room => field(room, 'room-budget', show(budgetFor(room)), { inputMode: 'numeric', placeholder: '$0' })));
  showError('budget-error');
  renderAssigned();
  $('budget-editor').showModal();
}

const readBudget = () => ({
  total: readAmount($('budget-total').value, 'budgetInvalid'),
  rooms: [...document.querySelectorAll('.room-budget')].map((input, i) => ({ name: data.rooms[i], amount: readAmount(input.value, 'budgetInvalid') }))
});

/** Compares, while typing, what the rooms add up to with the total. */
function renderAssigned() {
  let text = '';
  try {
    const { total, rooms } = readBudget();
    const assigned = rooms.reduce((sum, r) => sum + (r.amount || 0), 0);
    if (assigned) text = total !== null && assigned > total ? t('assignedOver', money(assigned), money(assigned - total)) : t('assigned', money(assigned));
  } catch (_) { /* saving will say what to fix */ }
  $('budget-assigned').textContent = text;
}

/** Sends the form of a sheet and closes it once saved. */
async function sendForm(sheet, error, button, name, getArguments, use = receive) {
  const controls = [...$(sheet).querySelectorAll('button, input')];
  if ($(button).disabled) return;
  showError(error);
  try {
    const args = getArguments();
    controls.forEach(c => { c.disabled = true; });
    $(button).textContent = t('saving');
    const newData = await save(name, ...args);
    lastChange++; // an earlier answer still on its way is older than this one
    use(newData);
    $(sheet).close();
  } catch (e) {
    showError(error, e);
    $(error).scrollIntoView({ block: 'center' });
  } finally {
    controls.forEach(c => { c.disabled = false; });
    $(button).textContent = t('save');
  }
}

// ---------- Editor ----------

function field(label, className, value, attributes) {
  const row = create('label', 'ds-field'), input = create('input', 'ds-input ' + className);
  Object.assign(input, { autocomplete: 'off', value: value }, attributes);
  row.append(create('span', '', label), input);
  return row;
}

function addOption(o = { id: '', store: '', price: null, link: '', shipping: null }) {
  const box = create('div', 'ds-card'), fields = create('div', 'ds-fields store-fields'), amounts = create('div', 'pair');
  box.dataset.id = o.id;
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', t('priceInStore'));
  const remove = create('button', 'ds-link ds-link--danger remove-store', t('removeStore'));
  remove.type = 'button';
  remove.onclick = () => { box.remove(); $('add-store').focus(); };
  amounts.append(
    field(t('price'), 'option-price', o.price === null ? '' : formatNumber(o.price), { inputMode: 'numeric', placeholder: '$0' }),
    field(t('shipping'), 'option-shipping', o.shipping === null ? '' : formatNumber(o.shipping), { inputMode: 'numeric', placeholder: '$0' }));
  fields.append(field(t('store'), 'option-store', o.store, { placeholder: t('storePlaceholder') }), amounts,
    field(t('link'), 'option-link', o.link, { inputMode: 'url', placeholder: t('optional') }));
  box.append(fields, remove);
  $('options').append(box);
  return box;
}

/** Ideas for the chosen room that are not in it yet, in either language. */
function suggestions(room) {
  const owned = data.products.filter(p => p.room === room).map(p => plain(p.name));
  return (IDEAS[roomType(room)] || []).filter(idea => !owned.includes(plain(idea.es)) && !owned.includes(plain(idea.en))).map(idea => idea[language]);
}

function renderIdeas() {
  const text = plain($('name').value);
  const ideas = editing ? [] : suggestions($('room').value).filter(n => plain(n).includes(text) && plain(n) !== text).slice(0, 6);
  $('ideas').hidden = !ideas.length;
  $('ideas').replaceChildren(...ideas.map(n => {
    const b = create('button', 'ds-filter', n);
    b.type = 'button';
    b.onclick = () => { $('name').value = n; renderIdeas(); $('room').focus(); };
    return b;
  }));
}

function openEditor(p, name = '') {
  editing = p;
  $('editor-title').textContent = t(p ? 'editProduct' : 'newProduct');
  $('name').value = p ? p.name : name;
  $('notes').value = p ? p.notes : '';
  $('quantity').value = p ? p.quantity : 1;
  $('priorities').replaceChildren(...PRIORITIES.map(priority => {
    const label = create('label', 'ds-radio'), input = create('input');
    Object.assign(input, { type: 'radio', name: 'priority', value: priority, checked: priority === (p ? p.priority : 'medium') });
    label.append(input, t('priorities')[priority]);
    return label;
  }));
  $('room').replaceChildren(...data.rooms.map(room => create('option', '', room)));
  $('room').value = p ? p.room : (data.rooms.includes(activeRoom) ? activeRoom : data.rooms[0]);
  $('options').replaceChildren();
  (p && p.options.length ? sorted(p) : [undefined]).forEach(o => addOption(o));
  $('delete-area').hidden = !p;
  showError('form-error');
  renderIdeas();
  $('editor').showModal();
  $('editor-body').scrollTop = 0;
}

// Accepts "149.990", "149,990", "$149990" or "149.990,00".
function readPrice(text) {
  const clean = text.trim();
  if (!clean) return null;
  const digits = clean.replace(/[.,]\d{1,2}$/, '').replace(/[$\s.,]/g, '');
  if (!/^\d+$/.test(digits) || Number(digits) === 0) throw new Error('priceInvalid|' + clean);
  return Number(digits);
}

/** Like readPrice, but zero is fine. The code names the error of each field. */
function readAmount(text, code) {
  const clean = text.trim();
  if (/^\$?\s*0+$/.test(clean)) return 0;
  try { return readPrice(clean); } catch (_) { throw new Error(code); }
}

function changeQuantity(step) {
  const current = Number($('quantity').value);
  $('quantity').value = Math.min(999, Math.max(1, (Number.isInteger(current) ? current : 1) + step));
}

function readForm() {
  return {
    id: editing ? editing.id : '',
    status: editing ? editing.status : 'pending',
    name: $('name').value,
    room: $('room').value,
    priority: document.querySelector('[name=priority]:checked').value,
    notes: $('notes').value,
    quantity: Number($('quantity').value),
    options: [...$('options').children].map(box => {
      const link = box.querySelector('.option-link').value.trim();
      return {
        id: box.dataset.id,
        store: box.querySelector('.option-store').value,
        price: readPrice(box.querySelector('.option-price').value),
        shipping: readAmount(box.querySelector('.option-shipping').value, 'shippingInvalid'),
        link: link && !/^[a-z]+:/i.test(link) ? 'https://' + link : link
      };
    })
  };
}

async function submit(name, getArgument) {
  const buttons = [$('save'), $('delete'), $('cancel')];
  showError('form-error');
  buttons.forEach(b => b.disabled = true);
  $('save').textContent = t('saving');
  try {
    receive(await save(name, getArgument()));
    $('editor').close();
    if (view === 'search') $('search').value = '';
    render();
  } catch (e) {
    showError('form-error', e);
    $('form-error').scrollIntoView({ block: 'center' });
  } finally {
    buttons.forEach(b => b.disabled = false);
    $('save').textContent = t('save');
  }
}

// ---------- Rooms ----------

// Working copy of the rooms. Nothing changes until it is saved.
// original is empty in a new room; moveTo is the draft room that receives the products of a removed one.
let draft = [];

const productsIn = room => data.products.filter(p => p.room === room.original).length;

function openRooms() {
  draft = data.rooms.map(name => ({ original: name, name, removed: false, moveTo: null }));
  showError('rooms-error');
  renderDraft();
  $('rooms-editor').showModal();
  $('rooms-body').scrollTop = 0;
}

function renderDraft() {
  $('room-list').replaceChildren(...draft.map((room, i) => {
    const item = create('li');
    item.append(...(room.removed ? removedRows(room) : [roomRow(room, i)]));
    return item;
  }));
}

function roomRow(room, i) {
  const row = create('div', 'ds-row room-row'), input = create('input', 'ds-input'), remove = create('button', 'ds-icon-button ds-icon-button--plain');
  const drawSymbol = () => symbol(ROOM_TYPES[roomType(room.name)]?.icon, room.name.trim() || '?');
  Object.assign(input, { value: room.name, autocomplete: 'off', maxLength: 40, placeholder: t('roomName') });
  input.setAttribute('aria-label', t('roomName'));
  input.oninput = () => {
    room.name = input.value;
    row.firstChild.replaceWith(drawSymbol());
    remove.setAttribute('aria-label', t('removeRoom', room.name.trim()));
    document.querySelectorAll('#room-list option[value="' + i + '"]').forEach(o => { o.textContent = room.name; });
  };
  remove.type = 'button';
  remove.setAttribute('aria-label', t('removeRoom', room.name.trim()));
  remove.innerHTML = '{{icon:delete}}';
  remove.disabled = draft.filter(r => !r.removed).length === 1;
  remove.onclick = () => {
    draft.forEach(r => { if (r.moveTo === room) r.moveTo = null; });
    if (room.original) room.removed = true;
    else draft.splice(i, 1);
    renderDraft();
    (document.querySelector('#room-list [data-room="' + i + '"]') || $('add-room')).focus();
  };
  row.append(drawSymbol(), input, remove);
  return row;
}

/** A removed room can be restored until the list is saved. If it has products, they need a new room. */
function removedRows(room) {
  const i = draft.indexOf(room), count = productsIn(room);
  const row = create('div', 'ds-row room-row'), text = create('span', 'ds-row__text'), undo = create('button', 'ds-link', t('undo'));
  text.append(create('s', '', room.original), create('small', '', t('roomRemoved')));
  undo.type = 'button';
  undo.dataset.room = i;
  undo.onclick = () => {
    Object.assign(room, { removed: false, moveTo: null });
    renderDraft();
    $('room-list').children[i].querySelector('input').focus();
  };
  row.append(text, undo);
  if (!count) return [row];

  const move = create('label', 'ds-field'), box = create('span', 'ds-select'), select = create('select', 'ds-input');
  const options = draft.flatMap((r, j) => r.removed ? [] : [Object.assign(create('option', '', r.name), { value: j })]);
  select.append(Object.assign(create('option', '', t('choose')), { value: '' }), ...options);
  select.value = room.moveTo ? draft.indexOf(room.moveTo) : '';
  select.onchange = () => { room.moveTo = select.value === '' ? null : draft[select.value]; };
  box.append(select);
  move.append(create('span', '', t('moveProducts', count)), box);
  return [row, move];
}

function readDraft() {
  // A new room left without a name is ignored.
  const kept = draft.filter(r => !r.removed && (r.original || r.name.trim()));
  const removed = draft.filter(r => r.removed);
  const unnamed = removed.find(r => productsIn(r) && !(r.moveTo && r.moveTo.name.trim()));
  if (unnamed) throw new Error('roomNotEmpty|' + unnamed.original);
  return {
    rooms: kept.map(r => ({ original: r.original, name: r.name.trim() })),
    removed: removed.map(r => ({ name: r.original, moveTo: r.moveTo ? r.moveTo.name.trim() : '' }))
  };
}

async function saveRooms() {
  const controls = [...$('rooms-form').querySelectorAll('button, input, select')].filter(c => !c.disabled);
  showError('rooms-error');
  try {
    const input = readDraft();
    controls.forEach(c => { c.disabled = true; });
    $('save-rooms').textContent = t('saving');
    const newData = await save('saveRooms', input);
    lastChange++; // an earlier answer still on its way has the old rooms
    activeRoom = input.rooms.find(r => r.original && r.original === activeRoom)?.name || '';
    receive(newData);
    $('rooms-editor').close();
  } catch (e) {
    showError('rooms-error', e);
    $('rooms-error').scrollIntoView({ block: 'center' });
  } finally {
    controls.forEach(c => { c.disabled = false; });
    $('save-rooms').textContent = t('save');
  }
}

// ---------- Settings ----------

/** Writes the fixed text of the page in the current language. */
function renderText() {
  document.querySelectorAll('[data-text]').forEach(e => { e.textContent = t(e.dataset.text); });
  document.querySelectorAll('[data-label]').forEach(e => e.setAttribute('aria-label', t(e.dataset.label)));
  document.querySelectorAll('[data-placeholder]').forEach(e => { e.placeholder = t(e.dataset.placeholder); });
}

// One save at a time, so the last choice is the one that stays.
let saving = Promise.resolve();

function choosePreference(name, value) {
  preferences[name] = value;
  applyPreferences();
  renderText();
  render();
  $('toast').hidden = true;
  if (loadState === 'failed') showLoadError();
  else showError('error');
  showError('settings-error');
  const chosen = { ...preferences };
  saving = saving.then(() => server('savePreferences', chosen)).catch(() => showError('settings-error', t('preferencesNotSaved')));
}

function openSettings() {
  ['language', 'theme'].forEach(name => {
    document.querySelector('[name=' + name + '][value=' + preferences[name] + ']').checked = true;
  });
  showError('settings-error');
  $('settings').showModal();
}

// ---------- Account ----------

let creating = false; // whether the access screen creates an account or signs in

function showAccess(withInvitation, error) {
  creating = withInvitation;
  const signedOut = !session;
  ['bar', 'content', 'tabs'].forEach(id => { $(id).hidden = signedOut; });
  $('access').hidden = !signedOut;
  if (!signedOut) return;
  $('toast').hidden = true;
  const [start, emphasis] = t(creating ? 'signUpTitle' : 'signInTitle');
  $('access-title').replaceChildren(start, create('em', '', emphasis));
  $('access-intro').textContent = t(creating ? 'signUpIntro' : 'signInIntro');
  $('access-send').textContent = t(creating ? 'signUp' : 'signIn');
  $('access-switch').textContent = t(creating ? 'haveAccount' : 'haveInvitation');
  $('invitation-row').hidden = $('access-hint').hidden = !creating;
  $('password').autocomplete = creating ? 'new-password' : 'current-password';
  showPassword(false);
  showError('access-error', error);
}

function showPassword(visible) {
  $('password').type = visible ? 'text' : 'password';
  $('show-password').textContent = t(visible ? 'hidePassword' : 'showPassword');
}

function startSession(answer) {
  session = answer.token;
  storage.set('session', session);
}

/** Forgets everything about the person who was signed in. */
function endSession(error) {
  session = null;
  storage.set('session', null);
  data = { rooms: [], products: [], budget: { total: null, rooms: [] } };
  loadState = 'loading';
  view = 'pending';
  activeRoom = '';
  lastChange++;
  $('search').value = '';
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  render();
  showAccess(false, error);
}

async function sendAccess() {
  const controls = [...$('access').querySelectorAll('button, input')];
  const input = { username: $('username').value, password: $('password').value, invitation: $('invitation').value, language };
  showError('access-error');
  controls.forEach(c => { c.disabled = true; });
  $('access-send').textContent = t(creating ? 'signingUp' : 'signingIn');
  try {
    startSession(await call(creating ? 'signUp' : 'signIn', [input]));
    $('password').value = $('invitation').value = '';
    showAccess(false);
    load();
    scrollTo(0, 0);
  } catch (e) {
    showError('access-error', e);
    $('access-error').scrollIntoView({ block: 'center' });
  } finally {
    controls.forEach(c => { c.disabled = false; });
    $('access-send').textContent = t(creating ? 'signUp' : 'signIn');
  }
}

async function signOut() {
  const closed = save('signOut'); // after the changes still on their way
  $('sign-out').disabled = true;
  try { await closed; } catch (_) { /* this device forgets the session anyway */ }
  $('sign-out').disabled = false;
  if (session) endSession();
}

function openPassword() {
  ['current-password', 'new-password', 'repeat-password'].forEach(id => { $(id).value = ''; });
  $('password-account').value = $('account-name').textContent;
  showError('password-error');
  $('password-editor').showModal();
}

async function openInvite() {
  const copy = $('copy-invite');
  $('invite-link').value = '';
  copy.textContent = t('creatingInvitation');
  copy.disabled = true;
  showError('invite-error');
  $('invite').showModal();
  try {
    $('invite-link').value = (await save('createInvitation')).link;
    copy.disabled = false;
  } catch (e) {
    showError('invite-error', e);
  }
  copy.textContent = t('copyLink');
}

async function copyInvite() {
  const input = $('invite-link');
  try {
    await navigator.clipboard.writeText(input.value);
  } catch (_) {
    // Some browsers do not allow this way of copying.
    input.select();
    if (!document.execCommand('copy')) return;
  }
  $('copy-invite').textContent = t('linkCopied');
}

// ---------- Start ----------

let loadError;

function showLoadError() {
  showError('error', loadError);
  const retry = create('button', 'ds-link', t('tryAgain'));
  retry.type = 'button';
  retry.onclick = load;
  $('error').append(retry);
}

function load() {
  loadState = 'loading';
  showError('error');
  render();
  server('start').then(start => {
    Object.assign(preferences, start.preferences);
    applyPreferences();
    renderText();
    $('account-name').textContent = start.username;
    $('settings-invite').hidden = !start.owner;
    receive(start.data);
  }).catch(e => {
    if (!session) return; // the access screen already says why
    loadState = 'failed';
    loadError = e;
    render();
    showLoadError();
  });
}

$('form').onsubmit = e => { e.preventDefault(); if (!$('save').disabled) submit('saveProduct', readForm); };
$('delete').onclick = () => $('delete-alert').showModal();
$('keep').onclick = () => $('delete-alert').close();
$('confirm-delete').onclick = () => { $('delete-alert').close(); submit('deleteProduct', () => editing.id); };
$('cancel').onclick = () => $('editor').close();
$('name').oninput = $('room').onchange = renderIdeas;
$('add-store').onclick = () => addOption().querySelector('.option-store').focus();
$('close-toast').onclick = () => { $('toast').hidden = true; };
$('close-detail').onclick = () => $('detail').close();
$('add').onclick = () => openEditor(null, view === 'search' ? $('search').value.trim() : '');
$('open-settings').onclick = openSettings;
$('settings-rooms').onclick = () => { $('settings').close(); openRooms(); };
$('cancel-rooms').onclick = () => $('rooms-editor').close();
$('rooms-form').onsubmit = e => { e.preventDefault(); if (!$('save-rooms').disabled) saveRooms(); };
$('add-room').onclick = () => {
  draft.push({ original: '', name: '', removed: false, moveTo: null });
  renderDraft();
  $('room-list').lastChild.querySelector('input').focus();
};
$('less').onclick = () => changeQuantity(-1);
$('more').onclick = () => changeQuantity(1);
$('cancel-purchase').onclick = () => $('purchase').close();
$('budget').onclick = openBudget;
$('settings-budget').onclick = () => { $('settings').close(); openBudget(); };
$('cancel-budget').onclick = () => $('budget-editor').close();
$('budget-form').oninput = renderAssigned;
$('budget-form').onsubmit = e => {
  e.preventDefault();
  sendForm('budget-editor', 'budget-error', 'save-budget', 'saveBudget', () => [readBudget()]);
};
$('close-settings').onclick = () => $('settings').close();
document.querySelectorAll('[name=language], [name=theme]').forEach(input => input.onchange = () => choosePreference(input.name, input.value));
addEventListener('languagechange', () => { if (preferences.language === 'automatic') { applyPreferences(); renderText(); render(); showAccess(creating); } });
$('access-form').onsubmit = e => { e.preventDefault(); if (!$('access-send').disabled) sendAccess(); };
$('access-switch').onclick = () => { showAccess(!creating); $(creating && !$('invitation').value ? 'invitation' : 'username').focus(); };
$('show-password').onclick = () => showPassword($('password').type === 'password');
$('sign-out').onclick = signOut;
$('settings-password').onclick = () => { $('settings').close(); openPassword(); };
$('cancel-password').onclick = () => $('password-editor').close();
$('password-form').onsubmit = e => {
  e.preventDefault();
  sendForm('password-editor', 'password-error', 'save-password', 'changePassword', () => {
    if ($('new-password').value !== $('repeat-password').value) throw new Error('passwordsDiffer');
    return [$('current-password').value, $('new-password').value];
  }, startSession);
};
$('settings-invite').onclick = () => { $('settings').close(); openInvite(); };
$('close-invite').onclick = () => $('invite').close();
$('copy-invite').onclick = copyInvite;
document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => {
  view = b.dataset.view;
  $('toast').hidden = true;
  render();
  scrollTo(0, 0);
  if (view === 'search') $('search').focus();
});
$('search').oninput = render;
$('search-form').onsubmit = e => { e.preventDefault(); $('search').blur(); };
new IntersectionObserver(([title]) => $('bar').classList.toggle('ds-bar--compact', !title.isIntersecting), { rootMargin: '-60px 0px 0px' }).observe($('title'));
renderText();
const invitation = new URLSearchParams(location.search).get('invitation') || '';
if (invitation) history.replaceState(null, '', location.pathname); // it works once, so it should not stay in the address
$('invitation').value = invitation;
render();
showAccess(Boolean(invitation));
if (session) load();
