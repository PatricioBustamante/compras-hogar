/*
 * PRODUCT ICONS AND IDEAS
 * Every icon is original, 24 x 24 and made only of lines.
 * ICONS: name -> SVG strokes.
 * KEYWORDS: words, without accents, that lead to each icon in each language. If none matches, the initial is shown.
 * IDEAS: suggestions for each type of room, in both languages.
 */
const ICONS = {
  sofa: '<path d="M5 11V8a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v3M3 13a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v5H3zM5 18v2M19 18v2"/>',
  lamp: '<path d="M8 3h8l3 8H5zM12 11v9M8 20h8M16 11v3"/>',
  table: '<path d="M2 8h20v3H2zM5 11v9M19 11v9"/>',
  chair: '<path d="M7 3v10h10V3M7 7h10M5 13h14M7 13v8M17 13v8"/>',
  rug: '<path d="M5 5h14v14H5zM8 8h8v8H8zM7 19v2M12 19v2M17 19v2M7 3v2M12 3v2M17 3v2"/>',
  curtain: '<path d="M2 4h20M4 4v16c4-3 6-8 6-16M20 4v16c-4-3-6-8-6-16"/>',
  tv: '<path d="M2 5h20v12H2zM8 21h8M12 17v4"/>',
  picture: '<path d="M3 4h18v16H3zM6 16l4-5 3 3 2-2 3 4z"/><circle cx="15.5" cy="8.5" r="1.3"/>',
  plant: '<path d="M7 15h10l-1.5 6h-7zM12 15V8M12 10C8 10 6 8 6 4c4 0 6 2 6 6zM12 12c0-4 2-6 6-6 0 4-2 6-6 6z"/>',
  bed: '<path d="M3 5v15M3 17h18M21 20v-6a3 3 0 0 0-3-3H3M6 11V8h5v3"/>',
  pillow: '<path d="M4 7c5 1.5 11 1.5 16 0 1.3 3.3 1.3 6.7 0 10-5-1.5-11-1.5-16 0-1.3-3.3-1.3-6.7 0-10zM8 11c.7 1 .7 2 0 3"/>',
  nightstand: '<path d="M4 6h16v11H4zM4 11.500h16M11 8.800h2M11 14.200h2M6 17v4M18 17v4"/>',
  wardrobe: '<path d="M4 3h16v16H4zM12 3v16M10 10v3M14 10v3M6 19v2M18 19v2"/>',
  mirror: '<ellipse cx="12" cy="10" rx="6" ry="8"/><path d="M9.5 9l3-3M10 13l4.5-4.500M12 18v3M8 21h8"/>',
  towel: '<path d="M2 5h20M6 5v15h12V5M6 16h12M6 13.500h12"/>',
  shower: '<path d="M4 21V6a3 3 0 0 1 6 0v1M6 11a4 4 0 0 1 8 0zM7 14v2M10 14v2M13 14v2M8.5 18v2M11.5 18v2"/>',
  bin: '<path d="M4 7h16M6 7l1 14h10l1-14M9 7V4h6v3M10 11v6M14 11v6"/>',
  fridge: '<path d="M6 2h12v18H6zM6 9h12M9 5v2M9 12v3M8 20v2M16 20v2"/>',
  microwave: '<path d="M2 5h20v13H2zM5 8h10v7H5zM18.5 8.500v.01M18.5 11.500v.01M18.5 14.500v.01M5 18v2M19 18v2"/>',
  pot: '<path d="M4 10h16v7a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3zM2 12h2M20 12h2M3 10h18M10 7h4M12 7v3"/>',
  'coffee-maker': '<path d="M6 3h12v4H6zM6 7v14h12M9 11h7v4a2 2 0 0 1-2 2h-3a2 2 0 0 1-2-2zM16 12h2v3h-2M12 7v2"/>',
  plates: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/>',
  glass: '<path d="M6 3h12l-1.5 18h-9zM6.7 10h10.6"/>',
  cutlery: '<path d="M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 21V3c-3 1.5-4 5-3.5 10H17"/>',
  oven: '<path d="M4 3h16v18H4zM4 8h16M7 11h10v7H7zM8 5.500v.01M12 5.500v.01M16 5.500v.01"/>',
  washer: '<path d="M4 3h16v18H4zM4 7.500h16M7 5.200h3"/><circle cx="12" cy="14" r="4"/><path d="M8.5 14.500c2-1.5 4 1 7 0"/>',
  desk: '<path d="M2 7h20M4 7v13M20 7v13M13 7v7h7M15.5 10.500h2"/>',
  computer: '<path d="M5 5h14v10H5zM2 19h20l-2-4H4z"/>',
  shelf: '<path d="M4 3v18M20 3v18M4 8h16M4 14h16M4 20h16M7 8V4.500M9.5 8V5M16 14v-3h-3v3"/>',
  printer: '<path d="M7 8V3h10v5M4 8h16v9h-3M7 17H4V8M7 14h10v7H7z"/>',
  vacuum: '<circle cx="8" cy="17" r="4"/><path d="M8 13V9a4 4 0 0 1 8 0l3 10M16 21h6l-3-2z"/>',
  iron: '<path d="M3 18c0-5 4-8 9-8h6l3 8zM9 10V6h9M18 6v4"/>',
  kettle: '<path d="M7 9h9l2 11H5zM9 9V6h5v3M16 10c4-1 5 3 2 6M7 11L3 9M10 6V4h3v2"/>',
  blender: '<path d="M7 3h10l-1.5 11h-7zM8.5 14L7 21h10l-1.5-7M17 5h3v5h-3.500M12 17.500v.01"/>',
  toaster: '<path d="M4 9a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v9H4zM8 6V3h8v3M6 18v2M18 18v2M17 10v4"/>',
  fan: '<circle cx="12" cy="9" r="7"/><circle cx="12" cy="9" r="1.500"/><path d="M12 7.500V3.500M13.300 9.800l3.500 2M10.700 9.800l-3.500 2M12 16v5M8 21h8"/>',
  broom: '<path d="M12 2v10M8 12h8l2 9H6zM10 17v4M14 17v4"/>',
  basket: '<path d="M3 9h18l-2 11H5zM7 9l3-6M17 9l-3-6M9 13v4M12 13v4M15 13v4"/>',
  'drying-rack': '<path d="M3 5h18M4 5l14 16M20 5L6 21M7.500 9h9M9 5v3M15 5v3"/>',
  hanger: '<path d="M9.500 6a2.500 2.500 0 1 1 3.500 2.300c-.7.3-1 .7-1 1.700L2.500 17c-.8.7-.4 2 .7 2h17.600c1.100 0 1.500-1.300.7-2L12 10"/>',
  router: '<path d="M3 13h18v7H3zM7 13V5M17 13V5M7 16.500v.01M10 16.500v.01M14 16.500h4"/>',
  socket: '<path d="M4 4h16v16H4zM9 9v3M15 9v3M10 16h4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.500 2"/>',
  'cutting-board': '<path d="M4 7h16v13H4zM9 7V3h6v4M12 5v.01M8 11v5"/>'
};

const KEYWORDS = {
  sofa: { es: 'sofa sillon futon', en: 'sofa couch armchair futon' },
  lamp: { es: 'lampara luz ampolleta', en: 'lamp light bulb' },
  table: { es: 'mesa mueble', en: 'table cabinet' },
  chair: { es: 'silla piso', en: 'chair stool' },
  rug: { es: 'alfombra', en: 'rug carpet mat' },
  curtain: { es: 'cortina roller', en: 'curtain blind' },
  tv: { es: 'tele tv monitor', en: 'tv television monitor' },
  picture: { es: 'cuadro', en: 'picture painting frame poster' },
  plant: { es: 'planta macetero', en: 'plant planter' },
  bed: { es: 'cama colchon sabana plumon cubrecama frazada', en: 'bed mattress sheet duvet comforter blanket' },
  pillow: { es: 'almohada cojin', en: 'pillow cushion' },
  nightstand: { es: 'velador comoda cajonera', en: 'nightstand dresser drawer' },
  wardrobe: { es: 'ropero closet armario', en: 'wardrobe closet' },
  mirror: { es: 'espejo', en: 'mirror' },
  towel: { es: 'toalla', en: 'towel' },
  shower: { es: 'ducha', en: 'shower' },
  bin: { es: 'basurero papelero', en: 'bin trash wastebasket' },
  fridge: { es: 'refrigerador freezer', en: 'fridge refrigerator freezer' },
  microwave: { es: 'microondas', en: 'microwave' },
  pot: { es: 'olla sarten', en: 'pot pan' },
  'coffee-maker': { es: 'cafetera', en: 'coffee' },
  plates: { es: 'plato vajilla loza', en: 'plate dish dinnerware bowl' },
  glass: { es: 'vaso copa taza', en: 'glass cup mug' },
  cutlery: { es: 'cubierto cuchillo', en: 'cutlery knife knive fork spoon' },
  oven: { es: 'horno cocina encimera', en: 'oven stove cooktop' },
  washer: { es: 'lavadora secadora', en: 'washer dryer' },
  desk: { es: 'escritorio', en: 'desk' },
  computer: { es: 'computador notebook', en: 'computer laptop' },
  shelf: { es: 'repisa estante librero', en: 'shelf bookcase bookshelf shelves' },
  printer: { es: 'impresora', en: 'printer' },
  vacuum: { es: 'aspiradora', en: 'vacuum' },
  iron: { es: 'plancha', en: 'iron' },
  kettle: { es: 'hervidor tetera', en: 'kettle teapot' },
  blender: { es: 'licuadora batidora juguera minipimer', en: 'blender mixer' },
  toaster: { es: 'tostador tostadora freidora', en: 'toaster fryer' },
  fan: { es: 'ventilador estufa calefactor', en: 'fan heater' },
  broom: { es: 'escoba trapero mopa pala', en: 'broom mop dustpan' },
  basket: { es: 'canasto caja organizador', en: 'basket hamper box organizer' },
  'drying-rack': { es: 'tendedero', en: 'drying' },
  hanger: { es: 'perchero colgador gancho', en: 'hanger hook coat' },
  router: { es: 'router wifi modem', en: 'router modem wifi' },
  socket: { es: 'alargador enchufe zapatilla', en: 'extension outlet socket' },
  clock: { es: 'reloj despertador', en: 'clock alarm' },
  'cutting-board': { es: 'tabla', en: 'cutting board' }
};

const IDEAS = {
  living: [
    { es: 'Sofá', en: 'Sofa' },
    { es: 'Mesa de centro', en: 'Coffee table' },
    { es: 'Lámpara de pie', en: 'Floor lamp' },
    { es: 'Alfombra', en: 'Rug' },
    { es: 'Cortinas', en: 'Curtains' },
    { es: 'Televisor', en: 'TV' },
    { es: 'Cojines', en: 'Cushions' },
    { es: 'Cuadro', en: 'Picture' },
    { es: 'Planta', en: 'Plant' },
    { es: 'Librero', en: 'Bookcase' },
    { es: 'Mesa de comedor', en: 'Dining table' },
    { es: 'Sillas de comedor', en: 'Dining chairs' },
    { es: 'Mueble de TV', en: 'TV cabinet' },
    { es: 'Perchero', en: 'Coat rack' },
    { es: 'Espejo', en: 'Mirror' },
    { es: 'Reloj de pared', en: 'Wall clock' },
    { es: 'Ventilador', en: 'Fan' },
    { es: 'Router wifi', en: 'Wifi router' }
  ],
  bedroom: [
    { es: 'Cama', en: 'Bed' },
    { es: 'Colchón', en: 'Mattress' },
    { es: 'Almohadas', en: 'Pillows' },
    { es: 'Sábanas', en: 'Sheets' },
    { es: 'Plumón', en: 'Duvet' },
    { es: 'Velador', en: 'Nightstand' },
    { es: 'Cómoda', en: 'Dresser' },
    { es: 'Ropero', en: 'Wardrobe' },
    { es: 'Lámpara de velador', en: 'Bedside lamp' },
    { es: 'Cortinas', en: 'Curtains' },
    { es: 'Frazada', en: 'Blanket' },
    { es: 'Espejo', en: 'Mirror' },
    { es: 'Colgadores', en: 'Hangers' },
    { es: 'Alfombra', en: 'Rug' },
    { es: 'Despertador', en: 'Alarm clock' },
    { es: 'Estufa', en: 'Heater' }
  ],
  bathroom: [
    { es: 'Toallas', en: 'Towels' },
    { es: 'Espejo', en: 'Mirror' },
    { es: 'Cortina de ducha', en: 'Shower curtain' },
    { es: 'Basurero', en: 'Bin' },
    { es: 'Repisa', en: 'Shelf' },
    { es: 'Alfombra de baño', en: 'Bath mat' },
    { es: 'Ducha', en: 'Shower head' },
    { es: 'Canasto de ropa', en: 'Laundry basket' },
    { es: 'Ganchos', en: 'Hooks' },
    { es: 'Organizador', en: 'Organizer' }
  ],
  kitchen: [
    { es: 'Refrigerador', en: 'Fridge' },
    { es: 'Microondas', en: 'Microwave' },
    { es: 'Horno', en: 'Oven' },
    { es: 'Ollas', en: 'Pots' },
    { es: 'Sartén', en: 'Pan' },
    { es: 'Hervidor', en: 'Kettle' },
    { es: 'Cafetera', en: 'Coffee maker' },
    { es: 'Platos', en: 'Plates' },
    { es: 'Vasos', en: 'Glasses' },
    { es: 'Cubiertos', en: 'Cutlery' },
    { es: 'Basurero', en: 'Bin' },
    { es: 'Tostador', en: 'Toaster' },
    { es: 'Licuadora', en: 'Blender' },
    { es: 'Cuchillos', en: 'Knives' },
    { es: 'Tabla de cortar', en: 'Cutting board' },
    { es: 'Tazas', en: 'Mugs' },
    { es: 'Copas', en: 'Wine glasses' },
    { es: 'Freidora de aire', en: 'Air fryer' },
    { es: 'Organizador', en: 'Organizer' }
  ],
  office: [
    { es: 'Escritorio', en: 'Desk' },
    { es: 'Silla de escritorio', en: 'Desk chair' },
    { es: 'Monitor', en: 'Monitor' },
    { es: 'Computador', en: 'Computer' },
    { es: 'Impresora', en: 'Printer' },
    { es: 'Lámpara de escritorio', en: 'Desk lamp' },
    { es: 'Estante', en: 'Shelf' },
    { es: 'Papelero', en: 'Wastebasket' },
    { es: 'Alargador', en: 'Extension cord' },
    { es: 'Organizador', en: 'Organizer' },
    { es: 'Reloj', en: 'Clock' }
  ],
  laundry: [
    { es: 'Lavadora', en: 'Washer' },
    { es: 'Secadora', en: 'Dryer' },
    { es: 'Aspiradora', en: 'Vacuum' },
    { es: 'Plancha', en: 'Iron' },
    { es: 'Tendedero', en: 'Drying rack' },
    { es: 'Escoba', en: 'Broom' },
    { es: 'Trapero', en: 'Mop' },
    { es: 'Canasto de ropa', en: 'Laundry basket' }
  ]
};

// Words, without accents, that lead to each type of room. They can be anywhere in the name ("Baño de visitas").
const ROOM_TYPES = {
  living: { icon: 'sofa', names: ['living', 'sala', 'salon', 'estar'] },
  bedroom: { icon: 'bed', names: ['habitacion', 'dormitorio', 'pieza', 'bedroom', 'bedrooms'] },
  bathroom: { icon: 'shower', names: ['bano', 'banos', 'bathroom', 'bathrooms'] },
  kitchen: { icon: 'pot', names: ['cocina', 'kitchen'] },
  office: { icon: 'desk', names: ['oficina', 'escritorio', 'estudio', 'office', 'study'] },
  laundry: { icon: 'washer', names: ['logia', 'lavanderia', 'laundry'] },
  // These types have an icon but no ideas yet.
  dining: { icon: 'table', names: ['comedor', 'dining'] },
  outdoors: { icon: 'plant', names: ['terraza', 'balcon', 'patio', 'jardin', 'terrace', 'balcony', 'garden'] },
  storage: { icon: 'shelf', names: ['bodega', 'despensa', 'storage', 'pantry'] },
  closet: { icon: 'wardrobe', names: ['closet', 'vestidor'] },
  entry: { icon: 'mirror', names: ['entrada', 'recibidor', 'pasillo', 'hall', 'hallway', 'entryway'] }
};

const plain = text => text.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/** Type of a room from the first word that is known, or undefined. */
function roomType(room) {
  const typeOf = word => Object.keys(ROOM_TYPES).find(type => ROOM_TYPES[type].names.includes(word));
  return plain(room).split(/[^a-z0-9]+/).map(typeOf).find(Boolean);
}

/** Icon for a product name, or undefined. */
function iconFor(name) {
  const words = plain(name).split(/[^a-z0-9]+/).filter(Boolean);
  const find = (word, language) => Object.keys(ICONS).find(icon => KEYWORDS[icon][language].split(' ').some(k =>
    word === k || word === k + 's' || word === k + 'es' || (k === 'tele' && word.startsWith('televis'))));
  // Spanish names start with the object ("mesa de centro"); English ones end with it ("coffee table").
  return words.map(w => find(w, 'es')).find(Boolean) || words.reverse().map(w => find(w, 'en')).find(Boolean);
}

/** Symbol with an icon or, without one, the initial of the name. */
function symbol(icon, name) {
  const box = document.createElement('span');
  box.className = 'ds-symbol';
  box.setAttribute('aria-hidden', 'true');
  if (icon) box.innerHTML = '<svg viewBox="0 0 24 24">' + ICONS[icon] + '</svg>';
  else box.textContent = [...name.trim()][0].toUpperCase();
  return box;
}
