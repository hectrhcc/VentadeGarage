const fs = require('fs');
const os = require('os');
const path = require('path');
const bcrypt = require('bcryptjs');

// En Vercel el proyecto es de solo lectura: usamos /tmp para los datos.
const DATA_DIR =
  process.env.DATA_DIR ||
  (process.env.VERCEL ? path.join(os.tmpdir(), 'garage-digital') : path.join(__dirname, '..', 'data'));
const DB_FILE = path.join(DATA_DIR, 'db.json');

let state = null;

function seed() {
  const now = Date.now();
  const userId = 'u-demo-vecino';
  return {
    meta: { visits: 1042 },
    users: [
      {
        id: userId,
        username: 'vecino',
        email: 'vecino@garage.local',
        passwordHash: bcrypt.hashSync('vecino123', 10),
        createdAt: new Date(now).toISOString(),
      },
    ],
    products: [
      {
        id: 'p-demo-tv',
        userId,
        title: 'Televisor CRT 21" con control remoto',
        description:
          'Funciona perfecto, tiene entrada RCA y video componente. Ideal para el cuarto o para jugar a la Play 2. Incluye control remoto original. Se retira por el barrio, sin envío.',
        price: 45000,
        category: 'Electrónica',
        condition: 'Usado - muy buen estado',
        location: 'Villa Urquiza',
        photos: [],
        status: 'available',
        createdAt: new Date(now - 1000 * 60 * 60 * 26).toISOString(),
        soldAt: null,
      },
      {
        id: 'p-demo-sillon',
        userId,
        title: 'Sillón de dos cuerpos tapizado',
        description:
          'Sillón de los años 90, tapizado azul, sin roturas. Tiene marcas de uso normales. Lo vendo porque cambiamos el living. Hay que pasar a buscarlo con flete.',
        price: 60000,
        category: 'Muebles',
        condition: 'Usado - buen estado',
        location: 'Palermo',
        photos: [],
        status: 'available',
        createdAt: new Date(now - 1000 * 60 * 60 * 50).toISOString(),
        soldAt: null,
      },
      {
        id: 'p-demo-libros',
        title: 'Lote de 12 libros de ciencia ficción',
        description:
          'Lote de bolsillo, ediciones de los 80 y 90. Autores varios. Todos completos y legibles. Vendo el lote entero, no separo.',
        price: 8000,
        category: 'Libros',
        condition: 'Usado - leído',
        location: 'Caballito',
        photos: [],
        status: 'sold',
        createdAt: new Date(now - 1000 * 60 * 60 * 90).toISOString(),
        soldAt: new Date(now - 1000 * 60 * 60 * 20).toISOString(),
      },
    ],
    orders: [],
  };
}

function load() {
  if (state) return state;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  } catch (err) {
    console.error('No se pudo crear la carpeta de datos:', err.message);
  }
  if (!fs.existsSync(DB_FILE)) {
    state = seed();
    save();
  } else {
    try {
      state = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    } catch (err) {
      throw new Error('No se pudo leer data/db.json: ' + err.message);
    }
    state.meta = state.meta || { visits: 0 };
    state.users = state.users || [];
    state.products = state.products || [];
    state.orders = state.orders || [];
  }
  return state;
}

function save() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = DB_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
    fs.renameSync(tmp, DB_FILE);
  } catch (err) {
    // Si el disco no es escribible, seguimos con los datos en memoria.
    console.error('No se pudo guardar la base de datos:', err.message);
  }
}

function get() {
  return load();
}

module.exports = { get, save, DATA_DIR };
