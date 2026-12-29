# Home shopping list

A phone app that lists what is left to buy for each room, compares prices between stores and sorts by priority. The code is in English. The app is in Spanish and English, with light and dark themes.

- [Open the app](https://patriciobustamante.github.io/compras-hogar/) (each person has a private list and needs an invitation)

## How it works

| Piece | What it does |
|---|---|
| GitHub | Keeps the main version of the code. The folder on the computer is a clone. |
| GitHub Pages | The frontend. Publishes `docs/`, the whole interface. It never has personal data. |
| Google Apps Script | The backend. Checks who is asking, and reads and writes the spreadsheet. It has no interface. |
| Google Sheets | The database, with a history of every change. |

The app opens and stays at the GitHub Pages address. For each action, the interface sends a POST request to the Apps Script web app (`API_URL`, in `web/app.js`) with `{ action, token, args }`, and gets `{ value }` or `{ error }` as JSON. The script runs as the owner of the spreadsheet and accepts requests from anyone, so the session, checked in every request, is what protects the lists. There are no passwords or keys in the code.

Opening the Apps Script address only shows a button to the app, for old links.

The browser keeps the session for `patriciobustamante.github.io`, which every GitHub Pages site of this account shares. Whoever can change this repository, or publish code in another of those sites, could reach the session, so protect the GitHub account with two-factor authentication.

## Accounts

- **Invitations.** Only the owner creates them, in Settings > Invite someone. Each link works once, for 7 days. The first invitation is in the `Invitaciones` tab, which appears when the owner opens the Apps Script address for the first time: the first account is the owner's and gets every row without an account.
- **Lists.** Each account sees and changes only its own products, rooms and budget. The owner of the spreadsheet can see all of them there.
- **Passwords.** The spreadsheet has only the result of PBKDF2-HMAC-SHA256 with 600,000 rounds and a random salt, which cannot be turned back into the password. After 5 wrong attempts the account pauses for 15 minutes.
- **Sessions.** They last 30 days. Only a hash of each one is stored, in the properties of the script. Changing the password closes the ones on other devices.
- **Forgotten password.** Clear its `Contraseña protegida` cell and send a new invitation. The person creates the account again with the same username and keeps the list.
- **Block someone.** Set `Estado` to `Bloqueada`. It works right away. Do not change a username: the rows of the list are tied to it.

Requests enter through `doPost`. `signIn` and `signUp` are the only actions that work without a session. Add new actions to the list in `Accounts.gs`. Anyone can also call the functions whose name does not end in `_`, so never add another one of those. `tools/test.js` checks this.

## Folders

| Folder | Contents |
|---|---|
| `web/` | Source of the interface: page, styles, text, icons and code. |
| `apps-script/` | Code that runs on Google. These are the only files uploaded there. |
| `design-system/` | Independent, reusable project with its own `README.md`. It knows nothing about this app. |
| `tools/` | `build.js` generates `docs/`. `preview-server.js` simulates the spreadsheet. `test.js` tests the server with it. |
| `preview/` | Generated and not published. `preview.html` opens the app on the computer with sample data, to look at a change before publishing it. |
| `docs/` | Generated, except `preview.png`. GitHub Pages publishes it. Do not edit it by hand. |

## Publish a change

**Interface** (`web/`, `design-system/`):

1. `node tools/build.js && node tools/test.js`
2. Commit and `git push`. GitHub Pages publishes it in a minute or two, and phones may keep the previous version for about 10 minutes.

**Server** (`apps-script/`): build, test and push as above, and also upload it with [clasp](https://github.com/google/clasp):

1. The first time: `clasp login`, and copy `.clasp.example.json` to `.clasp.json` with the id of the Apps Script project.
2. `clasp push`. It replaces everything in the online project, so do not edit the code there.
3. `clasp update-deployment DEPLOYMENT_ID`. The id is the long part of `API_URL`, in `web/app.js`. The address stays the same.

If a change touches both sides, keep the server compatible with the previous interface until the new one is out.

`.clasp.json` and the login (`~/.clasprc.json`) stay out of the repository.

## Use

- **One screen.** What is left to buy, grouped by room; under it, what was bought, the latest first; and at the end, ideas for each room. The rooms at the top filter everything.
- **Tap a product once it is bought.** Tap it again under **Bought** to bring it back. Both can be undone. **Add payment** records the total paid and the date. Until then, the totals use the best cost.
- **Press and hold a product, or tap its three dots,** to compare prices and change its quantity or priority. Each store shows the full cost: price per unit × quantity + shipping. Prices older than 30 days are flagged, and one tap confirms they have not changed.
- **What do you need?** adds and searches. Type a name and press Enter, or tap an idea. "2 chairs" adds two. It stays open to add several in a row. A new product goes to the chosen room, or to the one that suits it.
- The button at the top right changes between tiles and a list with checkboxes. Each device remembers its own.
- The budget card, also in Settings, sets a total and an amount per room. If the total is empty, the sum of the rooms is used.
- **Edit**, at the end of the rooms or in Settings, adds, renames and deletes rooms. Products follow a renamed room, and a deleted room asks where to move its products.
- The gear opens **Settings**: language (Automatic, Español, English) and appearance (Automatic, Light, Dark), and the account: invitations, password and sign out. The choice is stored with the account, so it follows the person to other devices.

## Spreadsheet

The app needs these tabs, with these columns in this order:

| Tab | Columns |
|---|---|
| `Productos` | ID, Producto, Salón, Prioridad, Estado, Notas, Creado, Cantidad, Total pagado (CLP), Comprado el, Cuenta |
| `Precios` | ID, ID producto, Producto, Tienda, Precio por unidad (CLP), Despacho (CLP), Enlace, Actualizado, Cuenta |
| `Salones` | Salón, Orden, Presupuesto (CLP), Cuenta |
| `Presupuesto` | Concepto, Monto (CLP), Cuenta |
| `Historial` | Fecha, Origen, Acción, Tipo, Elemento, Dato, Antes, Después, Cuenta |
| `Usuarios` | Usuario, Contraseña protegida, Rol, Estado, Creada, Último ingreso |
| `Invitaciones` | Código, Enlace, Creada, Vence, Usada por, Usada el |

The app adds the last two tabs and the `Cuenta` columns by itself. A row without `Cuenta` belongs to the owner. `Producto` and `Cuenta` in `Precios` are only there to make it readable: the app goes by the ids, in the collapsed columns.

The `Guía` tab explains the spreadsheet to its owner. The app does not use it, nor the order, colors or widths of the tabs.

The names and the values `Alta`, `Media`, `Baja`, `Pendiente` and `Comprado` stay in Spanish, whatever the app language. `Code.gs` maps them to English keys at the top of the file. Do not rename or reorder them in the spreadsheet without changing them there.

`Historial` gets one row for each item added or deleted and for each value changed, with the value before and after. `Origen` says where the change was made: `App`, or `Planilla` when someone edits the spreadsheet by hand. Accounts and invitations are never recorded there. Rows or columns inserted or deleted by hand are not recorded there; Google's own version history has them.

## Text and languages

Every visible text is in `web/text.js`. To add a language:

1. Copy the `en` block, translate it and keep the same keys.
2. Add its code to `LANGUAGES` in `Code.gs`, to `ROOMS` in `Accounts.gs`, and to `NUMBER_FORMAT` in `web/app.js` and the language list in `web/page.html`.
3. Add its words to `KEYWORDS` and `IDEAS` in `web/icons.js`.

Products, rooms, stores and notes are personal data and are never translated.

## Change the design

- **For every project:** change `design-system/`, following its `README.md`.
- **Only for this app:** redefine the variables in `web/styles.css`. Product icons and ideas are in `web/icons.js`.

`{{icon:name}}` in `web/page.html` and `web/app.js` becomes an icon of the design system.

Then run `node tools/build.js`.
