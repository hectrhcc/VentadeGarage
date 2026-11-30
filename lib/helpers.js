const CATEGORIES = [
  'Electrónica',
  'Muebles',
  'Ropa y accesorios',
  'Juguetes y juegos',
  'Libros y revistas',
  'Herramientas',
  'Deportes',
  'Hogar y cocina',
  'Música y películas',
  'Otros',
];

const CONDITIONS = [
  'Nuevo',
  'Usado - como nuevo',
  'Usado - muy buen estado',
  'Usado - buen estado',
  'Usado - con detalles',
  'Para reparar / repuestos',
];

const money = new Intl.NumberFormat('es-AR', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

function formatMoney(value) {
  const n = Number(value) || 0;
  return '$ ' + money.format(n);
}

function formatDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

function cleanText(value, max) {
  return String(value || '').trim().slice(0, max);
}

function flash(req, type, text) {
  req.session.flash = { type, text };
}

module.exports = { CATEGORIES, CONDITIONS, formatMoney, formatDate, cleanText, flash };
