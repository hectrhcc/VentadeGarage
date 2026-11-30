const express = require('express');
const session = require('cookie-session');
const multer = require('multer');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const os = require('os');
const path = require('path');
const fs = require('fs');
const db = require('./lib/db');
const {
  CATEGORIES,
  CONDITIONS,
  formatMoney,
  formatDate,
  cleanText,
  flash,
} = require('./lib/helpers');

const app = express();
const PORT = process.env.PORT || 3000;

// En Vercel el proyecto es de solo lectura: usamos /tmp para las fotos.
const UPLOAD_DIR =
  process.env.UPLOAD_DIR ||
  (process.env.VERCEL ? path.join(os.tmpdir(), 'garage-digital-uploads') : path.join(__dirname, 'uploads'));
try {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
} catch (err) {
  console.error('No se pudo crear la carpeta de fotos:', err.message);
}

// ---------- Configuración general ----------
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.disable('x-powered-by');
// Vercel termina TLS en su proxy: confiamos en X-Forwarded-Proto para que la cookie segura se emita.
app.set('trust proxy', 1);

app.use(express.urlencoded({ extended: false, limit: '200kb' }));
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(UPLOAD_DIR));
app.use(
  session({
    name: 'garage-sesion',
    keys: [process.env.SESSION_SECRET || 'garage-digital-clave-de-desarrollo-1999'],
    maxAge: 1000 * 60 * 60 * 24 * 7,
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
  })
);

app.locals.formatMoney = formatMoney;
app.locals.formatDate = formatDate;
app.locals.CATEGORIES = CATEGORIES;
app.locals.CONDITIONS = CONDITIONS;
app.locals.excerpt = (text, max = 130) =>
  text.length > max ? text.slice(0, max).replace(/\s+\S*$/, '') + '…' : text;

// ---------- Utilidades de sesión ----------
app.use((req, res, next) => {
  res.locals.currentUser = null;
  if (req.session.userId) {
    const user = db.get().users.find((u) => u.id === req.session.userId);
    if (user) {
      res.locals.currentUser = { id: user.id, username: user.username, email: user.email };
    } else {
      req.session.userId = null;
    }
  }
  res.locals.flash = req.session.flash || null;
  delete req.session.flash;
  req.session.cart = Array.isArray(req.session.cart) ? req.session.cart : [];
  res.locals.cartCount = req.session.cart.length;
  next();
});

function requireLogin(req, res, next) {
  if (!req.session.userId) {
    flash(req, 'error', 'Tenés que iniciar sesión para hacer eso.');
    return res.redirect('/ingresar');
  }
  next();
}

function findProduct(id) {
  return db.get().products.find((p) => p.id === id);
}

// ---------- Subida de fotos ----------
const MIME_EXT = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/gif': '.gif',
  'image/webp': '.webp',
};

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, UPLOAD_DIR),
    filename: (req, file, cb) =>
      cb(null, crypto.randomBytes(10).toString('hex') + MIME_EXT[file.mimetype]),
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 3 },
  fileFilter: (req, file, cb) => {
    if (MIME_EXT[file.mimetype]) return cb(null, true);
    cb(new Error('FORMATO_INVALIDO'));
  },
});

function removeFiles(files) {
  (files || []).forEach((f) => {
    fs.unlink(f.path, () => {});
  });
}

function photoUpload(req, res, next) {
  upload.array('photos', 3)(req, res, (err) => {
    if (err) {
      removeFiles(req.files);
      let text = 'No se pudieron subir las fotos. Intentá de nuevo.';
      if (err.code === 'LIMIT_UNEXPECTED_FILE' || err.code === 'LIMIT_FILE_COUNT') {
        text = 'Podés subir como máximo 3 fotos por producto.';
      } else if (err.code === 'LIMIT_FILE_SIZE') {
        text = 'Cada foto puede pesar como máximo 5 MB.';
      } else if (err.message === 'FORMATO_INVALIDO') {
        text = 'Formato no permitido. Subí archivos JPG, PNG, GIF o WEBP.';
      }
      flash(req, 'error', text);
      return res.redirect(req.get('Referer') || '/publicar');
    }
    next();
  });
}

// ---------- Portada ----------
app.get('/', (req, res) => {
  const data = db.get();
  data.meta.visits = (data.meta.visits || 0) + 1;
  db.save();

  const q = cleanText(req.query.q, 80).toLowerCase();
  const cat = cleanText(req.query.cat, 40);
  const view = ['venta', 'vendidos', 'todos'].includes(req.query.view) ? req.query.view : 'venta';

  let products = data.products.slice();
  if (view === 'venta') products = products.filter((p) => p.status === 'available');
  if (view === 'vendidos') products = products.filter((p) => p.status === 'sold');
  if (cat && CATEGORIES.includes(cat)) products = products.filter((p) => p.category === cat);
  if (q) {
    products = products.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  }
  products.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  res.render('index', {
    pageTitle: 'Cachivaches en venta',
    products,
    q: req.query.q || '',
    cat,
    view,
    visits: data.meta.visits,
    totalAvailable: data.products.filter((p) => p.status === 'available').length,
  });
});

// ---------- Registro / ingreso ----------
app.get('/registro', (req, res) => {
  if (res.locals.currentUser) return res.redirect('/');
  res.render('register', { pageTitle: 'Crear cuenta', errors: [], form: {} });
});

app.post('/registro', (req, res) => {
  if (res.locals.currentUser) return res.redirect('/');
  const username = cleanText(req.body.username, 20);
  const email = cleanText(req.body.email, 120).toLowerCase();
  const password = String(req.body.password || '');
  const password2 = String(req.body.password2 || '');
  const errors = [];

  if (!/^[a-zA-Z0-9_.-]{3,20}$/.test(username)) {
    errors.push('El usuario debe tener entre 3 y 20 caracteres (letras, números, ".", "_" o "-").');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) {
    errors.push('Ingresá un correo electrónico válido.');
  }
  if (password.length < 6) errors.push('La contraseña debe tener al menos 6 caracteres.');
  if (password !== password2) errors.push('Las contraseñas no coinciden.');

  const data = db.get();
  if (data.users.some((u) => u.username.toLowerCase() === username.toLowerCase())) {
    errors.push('Ese nombre de usuario ya está en uso.');
  }
  if (data.users.some((u) => u.email === email)) {
    errors.push('Ya existe una cuenta con ese correo.');
  }

  if (errors.length) {
    return res.status(400).render('register', {
      pageTitle: 'Crear cuenta',
      errors,
      form: { username, email },
    });
  }

  const user = {
    id: crypto.randomUUID(),
    username,
    email,
    passwordHash: bcrypt.hashSync(password, 10),
    createdAt: new Date().toISOString(),
  };
  data.users.push(user);
  db.save();

  req.session.userId = user.id;
  req.session.cart = [];
  flash(req, 'ok', `¡Bienvenido/a, ${user.username}! Tu cuenta fue creada. Ya podés publicar tus cachivaches.`);
  res.redirect('/');
});

app.get('/ingresar', (req, res) => {
  if (res.locals.currentUser) return res.redirect('/');
  res.render('login', { pageTitle: 'Ingresar', errors: [], form: {} });
});

app.post('/ingresar', (req, res) => {
  if (res.locals.currentUser) return res.redirect('/');
  const username = cleanText(req.body.username, 120);
  const password = String(req.body.password || '');
  const data = db.get();
  const user = data.users.find(
    (u) => u.username.toLowerCase() === username.toLowerCase() || u.email === username.toLowerCase()
  );

  if (!user || !bcrypt.compareSync(password, user.passwordHash)) {
    return res.status(401).render('login', {
      pageTitle: 'Ingresar',
      errors: ['Usuario o contraseña incorrectos.'],
      form: { username },
    });
  }

  req.session.userId = user.id;
  req.session.cart = [];
  flash(req, 'ok', `¡Hola de nuevo, ${user.username}!`);
  res.redirect('/');
});

app.post('/salir', (req, res) => {
  req.session = null;
  res.redirect('/');
});

// ---------- Publicar ----------
function validateProduct(body) {
  const errors = [];
  const title = cleanText(body.title, 90);
  const description = cleanText(body.description, 2000);
  const price = Math.round(Number(String(body.price || '').replace(',', '.')) * 100) / 100;
  const category = cleanText(body.category, 40);
  const condition = cleanText(body.condition, 40);
  const location = cleanText(body.location, 60);
  const status = body.status === 'sold' ? 'sold' : 'available';

  if (title.length < 4) errors.push('El título debe tener al menos 4 caracteres.');
  if (description.length < 10) errors.push('La descripción debe tener al menos 10 caracteres.');
  if (!Number.isFinite(price) || price <= 0) errors.push('Ingresá un precio mayor a 0.');
  if (price > 99999999) errors.push('El precio es demasiado alto.');
  if (!CATEGORIES.includes(category)) errors.push('Elegí una categoría válida.');
  if (!CONDITIONS.includes(condition)) errors.push('Elegí el estado del artículo.');

  return {
    errors,
    product: { title, description, price, category, condition, location, status },
  };
}

app.get('/publicar', requireLogin, (req, res) => {
  res.render('publish', { pageTitle: 'Publicar producto', errors: [], form: {}, editing: false });
});

app.post('/publicar', requireLogin, photoUpload, (req, res) => {
  const { errors, product } = validateProduct(req.body);
  if (errors.length) {
    removeFiles(req.files);
    return res.status(400).render('publish', {
      pageTitle: 'Publicar producto',
      errors,
      form: req.body,
      editing: false,
    });
  }

  const data = db.get();
  const record = {
    id: crypto.randomUUID(),
    userId: req.session.userId,
    ...product,
    photos: (req.files || []).map((f) => f.filename),
    createdAt: new Date().toISOString(),
    soldAt: product.status === 'sold' ? new Date().toISOString() : null,
  };
  data.products.push(record);
  db.save();

  flash(req, 'ok', '¡Producto publicado! Ya aparece en la vidriera.');
  res.redirect('/producto/' + record.id);
});

// ---------- Detalle ----------
app.get('/producto/:id', (req, res, next) => {
  const product = findProduct(req.params.id);
  if (!product) return next();
  const seller = db.get().users.find((u) => u.id === product.userId);
  res.render('product', {
    pageTitle: product.title,
    product,
    seller: seller ? { username: seller.username } : { username: 'desconocido' },
    isOwner: res.locals.currentUser && res.locals.currentUser.id === product.userId,
  });
});

// ---------- Editar ----------
app.get('/producto/:id/editar', requireLogin, (req, res, next) => {
  const product = findProduct(req.params.id);
  if (!product) return next();
  if (product.userId !== req.session.userId) {
    flash(req, 'error', 'Ese producto no te pertenece.');
    return res.redirect('/mis-productos');
  }
  res.render('publish', {
    pageTitle: 'Editar producto',
    errors: [],
    form: product,
    editing: true,
    product,
  });
});

app.post('/producto/:id/editar', requireLogin, photoUpload, (req, res, next) => {
  const product = findProduct(req.params.id);
  if (!product) return next();
  if (product.userId !== req.session.userId) {
    removeFiles(req.files);
    flash(req, 'error', 'Ese producto no te pertenece.');
    return res.redirect('/mis-productos');
  }

  const { errors, product: fields } = validateProduct(req.body);

  let kept = product.photos.filter(
    (photo) => req.body['keep_' + photo] === '1'
  );
  const newPhotos = (req.files || []).map((f) => f.filename);
  if (kept.length + newPhotos.length > 3) {
    errors.push('Máximo 3 fotos en total. Destildá alguna foto vieja o subí menos archivos.');
  }

  if (errors.length) {
    removeFiles(req.files);
    return res.status(400).render('publish', {
      pageTitle: 'Editar producto',
      errors,
      form: { ...product, ...req.body, photos: product.photos },
      editing: true,
      product,
    });
  }

  const removed = product.photos.filter((p) => !kept.includes(p));
  removed.forEach((photo) => fs.unlink(path.join(UPLOAD_DIR, photo), () => {}));

  const wasSold = product.status === 'sold';
  Object.assign(product, fields);
  product.photos = kept.concat(newPhotos);
  if (fields.status === 'sold' && !wasSold) product.soldAt = new Date().toISOString();
  if (fields.status === 'available') product.soldAt = null;

  db.save();
  flash(req, 'ok', 'Cambios guardados correctamente.');
  res.redirect('/mis-productos');
});

// ---------- Estado / borrar ----------
app.post('/producto/:id/estado', requireLogin, (req, res, next) => {
  const product = findProduct(req.params.id);
  if (!product) return next();
  if (product.userId !== req.session.userId) {
    flash(req, 'error', 'Ese producto no te pertenece.');
    return res.redirect('/mis-productos');
  }
  product.status = product.status === 'available' ? 'sold' : 'available';
  product.soldAt = product.status === 'sold' ? new Date().toISOString() : null;

  // Si se marcó como vendido, lo sacamos de todos los carritos abiertos no es posible
  // con MemoryStore; el carrito lo ignora al confirmar.
  db.save();
  flash(
    req,
    'ok',
    product.status === 'sold'
      ? 'Producto marcado como VENDIDO. Ya no aparece para comprar.'
      : 'Producto puesto nuevamente EN VENTA.'
  );
  res.redirect(req.get('Referer') || '/mis-productos');
});

app.post('/producto/:id/eliminar', requireLogin, (req, res, next) => {
  const product = findProduct(req.params.id);
  if (!product) return next();
  if (product.userId !== req.session.userId) {
    flash(req, 'error', 'Ese producto no te pertenece.');
    return res.redirect('/mis-productos');
  }
  const data = db.get();
  data.products = data.products.filter((p) => p.id !== product.id);
  product.photos.forEach((photo) => fs.unlink(path.join(UPLOAD_DIR, photo), () => {}));
  req.session.cart = req.session.cart.filter((id) => id !== product.id);
  db.save();
  flash(req, 'ok', 'Publicación eliminada.');
  res.redirect('/mis-productos');
});

// ---------- Mis productos ----------
app.get('/mis-productos', requireLogin, (req, res) => {
  const products = db
    .get()
    .products.filter((p) => p.userId === req.session.userId)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  res.render('my-products', { pageTitle: 'Mis publicaciones', products });
});

// ---------- Carrito ----------
function cartProducts(req) {
  const data = db.get();
  const items = [];
  const unavailable = [];
  const pruned = [];

  req.session.cart.forEach((id) => {
    const product = data.products.find((p) => p.id === id);
    if (!product) return;
    if (product.status !== 'available' || product.userId === req.session.userId) {
      unavailable.push(product);
      pruned.push(id);
      return;
    }
    items.push({ product, seller: data.users.find((u) => u.id === product.userId) });
  });
  req.session.cart = req.session.cart.filter((id) => !pruned.includes(id));
  return { items, unavailable };
}

app.post('/carrito/agregar/:id', requireLogin, (req, res, next) => {
  const product = findProduct(req.params.id);
  if (!product) return next();
  if (product.status !== 'available') {
    flash(req, 'error', 'Ese producto ya fue vendido.');
    return res.redirect('/producto/' + product.id);
  }
  if (product.userId === req.session.userId) {
    flash(req, 'error', 'No podés comprar tu propio producto.');
    return res.redirect('/producto/' + product.id);
  }
  if (req.session.cart.includes(product.id)) {
    flash(req, 'ok', 'Ese producto ya está en tu carrito.');
  } else {
    req.session.cart.push(product.id);
    flash(req, 'ok', `"${product.title}" se agregó al carrito.`);
  }
  res.redirect('/carrito');
});

app.post('/carrito/quitar/:id', requireLogin, (req, res) => {
  req.session.cart = req.session.cart.filter((id) => id !== req.params.id);
  flash(req, 'ok', 'Producto quitado del carrito.');
  res.redirect('/carrito');
});

app.get('/carrito', requireLogin, (req, res) => {
  const { items, unavailable } = cartProducts(req);
  const total = items.reduce((sum, it) => sum + it.product.price, 0);
  if (unavailable.length) {
    flash(req, 'error', 'Algunos productos ya no están disponibles y fueron quitados del carrito.');
    res.locals.flash = { type: 'error', text: 'Algunos productos ya no están disponibles y fueron quitados del carrito.' };
  }
  res.render('cart', { pageTitle: 'Tu carrito', items, total });
});

app.post('/carrito/comprar', requireLogin, (req, res) => {
  const { items } = cartProducts(req);
  if (!items.length) {
    flash(req, 'error', 'Tu carrito está vacío.');
    return res.redirect('/carrito');
  }

  // Revalidar stock exacto por las dudas
  const stillAvailable = items.every((it) => it.product.status === 'available');
  if (!stillAvailable) {
    flash(req, 'error', 'Uno de los productos se vendió mientras completabas la compra.');
    return res.redirect('/carrito');
  }

  const buyer = db.get().users.find((u) => u.id === req.session.userId);
  const order = {
    id: crypto.randomUUID(),
    buyerId: buyer.id,
    buyerName: buyer.username,
    buyerEmail: buyer.email,
    items: items.map((it) => ({
      productId: it.product.id,
      title: it.product.title,
      price: it.product.price,
      photo: it.product.photos[0] || null,
      sellerId: it.product.userId,
      sellerName: it.seller ? it.seller.username : 'desconocido',
      sellerEmail: it.seller ? it.seller.email : '',
    })),
    total: Math.round(items.reduce((sum, it) => sum + it.product.price, 0) * 100) / 100,
    createdAt: new Date().toISOString(),
  };

  const data = db.get();
  order.items.forEach((it) => {
    const product = data.products.find((p) => p.id === it.productId);
    if (product) {
      product.status = 'sold';
      product.soldAt = order.createdAt;
    }
  });
  data.orders.push(order);
  req.session.cart = [];
  db.save();

  res.redirect('/confirmacion/' + order.id);
});

app.get('/confirmacion/:id', requireLogin, (req, res, next) => {
  const order = db.get().orders.find((o) => o.id === req.params.id);
  if (!order) return next();
  if (order.buyerId !== req.session.userId) {
    flash(req, 'error', 'Ese pedido no te pertenece.');
    return res.redirect('/');
  }
  res.render('confirmed', { pageTitle: 'Compra registrada', order });
});

app.get('/mis-compras', requireLogin, (req, res) => {
  const orders = db
    .get()
    .orders.filter((o) => o.buyerId === req.session.userId)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  res.render('my-orders', { pageTitle: 'Mis compras', orders });
});

// ---------- Rutas inexistentes: volver a la vidriera ----------
app.use((req, res) => {
  res.redirect('/');
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).send(`<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><title>Un momento :: EL GARAGE DIGITAL</title></head>
<body style="font-family: Verdana, Tahoma, sans-serif; text-align: center; padding: 40px; background: #000a24; color: #ffffcc;">
  <p>Estamos acomodando las cajas un segundo. <a href="/" style="color: #ffe600;">Volver a la vidriera</a>.</p>
</body></html>`);
});

app.listen(PORT, () => {
  console.log(`Garage Digital escuchando en http://localhost:${PORT}`);
});
