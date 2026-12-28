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
  /* CODE */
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
