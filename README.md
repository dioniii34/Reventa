# NEXO Gear

Tienda de demostración de periféricos gaming con precios en pesos uruguayos. Incluye búsqueda por modelo o marca, categorías, carrito, cuentas e historial de pedidos. El pago con tarjeta o transferencia es simulado.

## Iniciar en tu PC

Necesitás Node.js 22.13 o posterior. En Windows, descargá el proyecto desde **Code → Download ZIP**, extraé la carpeta y hacé doble clic en `Iniciar-tienda.cmd`. El navegador se abre automáticamente. Dejá la ventana de la tienda abierta mientras la usás.

También podés abrir una terminal en la carpeta del proyecto y ejecutar `npm start`. Abrí la dirección que indique la terminal. El proyecto usa las funciones integradas de Node.js y arranca sin instalar dependencias.

## Editar el catálogo

Los modelos, precios y descripciones están en `dist/catalog.js`. Las imágenes de las fichas están en `dist/assets/products/`. Reiniciá el servidor después de cambiar precios para que el total del pedido coincida con el catálogo.

Las cuentas y los pedidos de prueba se guardan en una base SQLite local dentro de `.nexo/`. Para probar todo el recorrido de compra, abrí la tienda desde el servidor.
