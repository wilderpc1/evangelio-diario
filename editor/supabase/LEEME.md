# Activar cuentas y suscripciones

Mientras `js/config.js` tenga `CUENTAS` vacío, la app funciona abierta, sin pedir cuenta.

1. Crea un proyecto en Supabase y ejecuta `esquema.sql` completo en su editor SQL (una sola vez).
2. En Authentication, pon la dirección de la app en *Site URL* y en *Redirect URLs*. Configura un servicio de correo propio (SMTP): el que viene incluido es solo para pruebas.
3. Copia la dirección del proyecto y la clave **pública** en `CUENTAS`. La clave secreta nunca va en la app.
4. Crea tu cuenta en la app y hazte administrador:
   `insert into public.administradores select id from auth.users where email = 'tu-correo';`
5. Pon tus precios y datos de cobro:
   `update public.planes set precio = 25 where id = 'basico';`
   `update public.ajustes set yape_numero = '…', yape_titular = '…', enlace_tarjeta = 'https://…', contacto = '…';`
   Un plan sin precio no se muestra. Los minutos de prueba están en `segundos_prueba` (300 = 5 minutos).
6. Los pagos se aprueban en la app: **Mi cuenta → Revisar pagos**.

**Límites.** La renovación es manual: el cliente paga cada mes y se aprueba a mano. El video se crea en el
teléfono del cliente, así que alguien con conocimientos técnicos podría saltarse el tope; nadie puede, en cambio,
darse un plan ni ver datos de otra persona. Prueba: `psql -d base_vacia -f pruebas/accesos.sql`.
