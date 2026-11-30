# EL GARAGE DIGITAL

Web de venta de garage con estética retro de fines de los 90 / principios de los 2000: navegación estilo Windows 98, cintillo de novedades, contador de visitas, tipografías de la época y paneles con relieve. Funcional de verdad: cuentas, publicaciones con hasta 3 fotos, carrito y control de vendido/en venta.

## Cómo correrlo

```bash
npm install
npm start
```

Abrí http://localhost:3000

Para desarrollo con recarga automática: `npm run dev`.

### Cuenta de demostración

- Usuario: `vecino`
- Contraseña: `vecino123`

También podés crear tu propia cuenta desde **CREAR CUENTA**.

## Funcionalidades

- Registro e ingreso con contraseña hasheada (bcryptjs) y sesión con cookie.
- Publicar productos con título, categoría, estado del artículo, precio, ubicación, descripción y **hasta 3 fotos** (JPG, PNG, GIF o WEBP, máximo 5 MB cada una).
- Editar publicaciones, conservar o borrar fotos existentes y agregar nuevas (siempre con tope de 3).
- Marcar un producto como **VENDIDO** o volver a ponerlo **EN VENTA** desde "Mis cosas".
- Vidriera con búsqueda por texto, filtro por categoría y pestañas En venta / Vendidos / Todos.
- Carrito simple: agregar, quitar y confirmar la compra. Al confirmar, los productos se marcan como vendidos y se muestra el correo de cada vendedor para coordinar pago y entrega.
- Historial de compras.
- Eliminar publicaciones propias.

## Notas técnicas

- Node.js + Express + EJS, sin build frontend.
- Datos en `data/db.json` (se crea solo, con productos de ejemplo la primera vez). Fotos en `uploads/`.
- Las sesiones se guardan en una cookie firmada (`cookie-session`), así que sobreviven a reinicios y no dependen de la memoria del servidor.
- No procesa pagos online: la compra registra el pedido y muestra el contacto del vendedor.

## Despliegue en Vercel

El proyecto funciona en Vercel tal cual: detecta la variable `VERCEL` y guarda la base y las fotos en `/tmp`, porque el resto del sistema de archivos es de solo lectura.

**Limitación:** en Vercel el disco es efímero. Los datos y las fotos se pierden cuando la función arranca en frío o se vuelve a desplegar, y cada instancia tiene su propia copia. Para uso real hace falta una base de datos y un almacenamiento de archivos externos (por ejemplo Postgres y un bucket), o desplegar en un servidor con disco persistente.

## Estructura

```
server.js            rutas, autenticación, subida de fotos y carrito
lib/db.js            almacén JSON con datos de ejemplo
lib/helpers.js       categorías, estados y formato de precios/fechas
views/               páginas EJS y partials
public/css/retro.css estética retro
public/js/app.js     vista previa de fotos, galería y confirmaciones
uploads/             fotos subidas por los usuarios
```
