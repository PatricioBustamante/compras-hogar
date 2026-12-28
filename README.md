# Home shopping list

A phone app that lists what is left to buy for each room, compares prices between stores and sorts by priority. The code is in English. The app is in Spanish and English, with light and dark themes.

- [Open the app](https://patriciobustamante.github.io/compras-hogar/) (the list is private: only its owner can open it)
- [Demo with sample data](https://patriciobustamante.github.io/compras-hogar/demo.html)

## How it works

| Piece | What it does |
|---|---|
| GitHub | Keeps the main version of the code. The folder on the computer is a clone. |
| GitHub Pages | Publishes `docs/`: the interface, a home page and the demo. It never has personal data. |
| Google Apps Script | Opens the app, only for the owner's Google account, and reads and writes the spreadsheet. |
| Google Sheets | The database, with a history of every change. |

The app opens at the Apps Script address. That page is almost empty: it loads the interface (`app.js`) from GitHub Pages and talks to the spreadsheet with `google.script.run`. Google checks the account before anything loads, so there are no passwords or keys in the code. A page on GitHub Pages could not call a private Apps Script directly, and opening the script to everyone would expose the list.

Whoever can change `docs/app.js` in this repository can change what the app does with the data, so protect the GitHub account with two-factor authentication.

## Folders

| Folder | Contents |
|---|---|
| `web/` | Source of the interface: page, styles, text, icons and code. |
| `apps-script/` | Code that runs on Google. These are the only files uploaded there. |
| `design-system/` | Independent, reusable project with its own `README.md`. It knows nothing about this app. |
| `tools/` | `build.js` generates `docs/`. `demo-server.js` simulates the spreadsheet for the demo. |
| `docs/` | Generated, except `preview.png`. GitHub Pages publishes it. Do not edit it by hand. |

## Publish a change

**Interface** (`web/`, `design-system/`):

1. `node tools/build.js`
2. Commit and `git push`. GitHub Pages publishes it in a minute or two, and phones may keep the previous version for about 10 minutes.

**Server** (`apps-script/`): build and push as above, because the demo includes this code, and also upload it with [clasp](https://github.com/google/clasp):

1. The first time: `clasp login`, and copy `.clasp.example.json` to `.clasp.json` with the id of the Apps Script project.
2. `clasp push`. It replaces everything in the online project, so do not edit the code there.
3. `clasp update-deployment DEPLOYMENT_ID`. The id is the long part of the app address in `web/home.html`. The address stays the same.

If a change touches both sides, keep the server compatible with the previous interface until the new one is out.

`.clasp.json` and the login (`~/.clasprc.json`) stay out of the repository.

## Use

- **To buy** groups products by priority. The rooms at the top filter the list.
- Tap a product to compare prices. Each store shows the full cost: price per unit × quantity + shipping. Prices older than 30 days are flagged, and one tap confirms they have not changed.
- Tap its circle to mark it as bought, which can be undone. **Add payment** records the total paid and the date. Until then, the totals use the best cost.
- The budget card, also in Settings, sets a total and an amount per room. If the total is empty, the sum of the rooms is used.
- **Edit**, at the end of the rooms or in Settings, adds, renames and deletes rooms. Products follow a renamed room, and a deleted room asks where to move its products.
- The magnifying glass searches the whole list, and **+** adds a product.
- **Bought** groups products by room.
- The gear opens **Settings**: language (Automatic, Español, English) and appearance (Automatic, Light, Dark). The choice is stored in the Google account, so it follows the person to other devices.

## Spreadsheet

The app needs these tabs, with these columns in this order:

| Tab | Columns |
|---|---|
| `Productos` | ID, Producto, Salón, Prioridad, Estado, Notas, Creado, Cantidad, Total pagado (CLP), Comprado el |
| `Opciones` | ID, ID producto, Tienda, Valor (CLP), Enlace, Actualizado, Despacho (CLP) |
| `Salones` | Salón, Orden, Presupuesto (CLP) |
| `Presupuesto` | Concepto, Monto (CLP) |
| `Historial` | Fecha, Origen, Acción, Tipo, Elemento, Dato, Antes, Después |

The names and the values `Alta`, `Media`, `Baja`, `Pendiente` and `Comprado` stay in Spanish, whatever the app language. `Code.gs` maps them to English keys at the top of the file. Do not rename or reorder them in the spreadsheet without changing them there.

`Historial` gets one row for each item added or deleted and for each value changed, with the value before and after. `Origen` says where the change was made: `App`, or `Planilla` when someone edits the spreadsheet by hand. Rows or columns inserted or deleted by hand are not recorded there; Google's own version history has them.

## Text and languages

Every visible text is in `web/text.js`. To add a language:

1. Copy the `en` block, translate it and keep the same keys.
2. Add its code to `LANGUAGES` and `TITLES` in `Code.gs`, and to `NUMBER_FORMAT` in `web/app.js` and the language list in `web/page.html`.
3. Add its words to `KEYWORDS` and `IDEAS` in `web/icons.js`.

Products, rooms, stores and notes are personal data and are never translated.

## Change the design

- **For every project:** change `design-system/`, following its `README.md`.
- **Only for this app:** redefine the variables in `web/styles.css`. Product icons and ideas are in `web/icons.js`.

Then run `node tools/build.js`.
