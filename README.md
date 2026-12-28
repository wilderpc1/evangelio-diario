# ✝ Evangelio Diario: diseños y videos automáticos de las lecturas de la Misa (Perú)

Todos los días, **sin que tengas que tocar nada**, este sistema:

1. Busca las lecturas del día: 1ª lectura, salmo, 2ª lectura los domingos y solemnidades, y evangelio.
2. Calcula el **tiempo litúrgico, el ciclo (A/B/C, año I/II) y el color** (morado, blanco, verde, rojo o rosa). Los diseños cambian de color solos.
3. Crea un **carrusel** 4:5 para Instagram y Facebook (portada, lecturas, salmo, evangelio y frase final) y una **historia** 9:16.
4. Crea dos **videos verticales** con el texto en pantalla sincronizado con la voz:
   - `evangelio.mp4`, para TikTok, Reels y YouTube Shorts.
   - `lecturas.mp4`, con todas las lecturas, para YouTube y Facebook.
5. Usa **tu voz** si subiste la grabación. Si no, usa una **voz con IA peruana gratuita** (`es-PE-CamilaNeural` o `es-PE-AlexNeural`).
6. **Publica** en Instagram, Facebook y YouTube, deja el video en tus borradores de TikTok y **te lo manda todo a Telegram**.

**Costo: S/ 0.** Todo corre gratis en GitHub Actions.

```
21:00 (Lima) → te llega a Telegram la VISTA PREVIA de mañana (para revisar o grabar tu voz)
05:10 (Lima) → se genera y publica el día en todas las redes
```

Ejemplos en la carpeta [`muestras/`](muestras/).

---

## Paso 1: Crea tu cuenta de GitHub y sube este proyecto (15 min)
1. Crea una cuenta gratis en <https://github.com>.
2. Arriba a la derecha haz clic en **+ → New repository**. Ponle de nombre `evangelio-diario` y márcalo **Public**. Tiene que ser público para que GitHub Pages y las horas de automatización sean gratis.
3. En el repositorio nuevo, haz clic en **"uploading an existing file"** y arrastra **todo el contenido de esta carpeta**, menos `node_modules`. Luego haz clic en **Commit changes**.
   > La carpeta `.github` empieza con punto y algunos sistemas la ocultan. Verifica que se haya subido `.github/workflows/diario.yml`.
4. Ve a **Settings → Pages → Build and deployment → Source** y elige **GitHub Actions**.

## Paso 2: Personaliza tu cuenta (2 min)
Edita `config.json` desde GitHub (botón del lápiz ✏️):
- `"cuenta"`: tu usuario de Instagram (ya configurado: `@juanxxiiihuancavelica`). Aparece en el carrusel y las historias.
- `"cuentaVideo"`: tu usuario de TikTok (ya configurado: `@juanxxiiihvca`). Aparece en los videos.
- `"voz"`: `es-PE-CamilaNeural` (mujer) o `es-PE-AlexNeural` (hombre).
- `"hashtags"` y `"llamado"`: el texto de tus publicaciones.
- En `"publicar"` puedes poner `false` en cualquier red que no quieras usar.

## Paso 3: Telegram, para recibir todo en tu celular (5 min). Empieza por aquí
Solo con este paso ya recibes todos los días los videos y textos listos para subir.
1. En Telegram busca **@BotFather**, escribe `/newbot` y sigue las instrucciones. Te dará un **token**.
2. Escríbele cualquier mensaje a tu bot nuevo.
3. Abre en el navegador `https://api.telegram.org/bot<TOKEN>/getUpdates` y copia el número `"chat":{"id": ...}`.
4. En GitHub ve a **Settings → Secrets and variables → Actions → New repository secret** y crea estos dos secrets:
   - `TELEGRAM_TOKEN`
   - `TELEGRAM_CHAT_ID`

## Paso 4: Prueba que todo funciona
Ve a **Actions → Lecturas del día → Run workflow** y déjalo con `publicar` desmarcado. En unos 5 minutos te llegan el video y la historia a Telegram. Además, en la página de la ejecución puedes descargar todos los archivos en **Artifacts**.

Desde ese momento se ejecuta **solo todos los días**.

---

## Paso 5: Facebook + Instagram (30 min, una sola vez)
Requisitos: una **página de Facebook** y una cuenta de **Instagram profesional** (de creador o empresa) **vinculada a esa página**.
1. Entra a <https://developers.facebook.com>, crea una **app** (tipo "Empresa") y agrégale el producto **Instagram Graph API**.
2. Abre el **Explorador de la API Graph**, elige tu app y pide estos permisos:
   - `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`
   - `instagram_basic`, `instagram_content_publish`, `business_management`
3. Genera el token y conviértelo en un token de larga duración con el **Depurador de tokens → "Extender token de acceso"**.
4. Con ese token, consulta `me/accounts`. Ahí aparecen el `id` de tu página y su `access_token`; este último **no caduca**.
5. Consulta `<ID_PAGINA>?fields=instagram_business_account` para obtener el ID de Instagram.
6. Crea estos secrets en GitHub:
   - `META_TOKEN`: el token de la página.
   - `FB_PAGE_ID`
   - `IG_USER_ID`

## Paso 6: YouTube (30 min, una sola vez)
1. Entra a <https://console.cloud.google.com>, crea un proyecto y activa **YouTube Data API v3**.
2. Configura la **Pantalla de consentimiento OAuth** como **Externa**. Agrega tu correo y pulsa **"Publicar la app"**. Si se queda en modo de prueba, el permiso vence cada 7 días.
3. En **Credenciales → Crear ID de cliente OAuth**, elige el tipo **Aplicación web** y como URI de redirección pon `https://developers.google.com/oauthplayground`.
4. Entra a <https://developers.google.com/oauthplayground>. En la ruedita ⚙️ marca **"Use your own OAuth credentials"** y pega tu ID y secreto.
5. Elige el permiso `https://www.googleapis.com/auth/youtube.upload` y autoriza. Luego pulsa **"Exchange authorization code for tokens"** y copia el **refresh token**.
6. Crea estos secrets en GitHub:
   - `YT_CLIENT_ID`
   - `YT_CLIENT_SECRET`
   - `YT_REFRESH_TOKEN`

> ⚠️ **Importante:** YouTube deja como **privados** los videos subidos por apps nuevas que no han sido auditadas. Para que salgan públicos, llena el **formulario de auditoría de la API de YouTube**, que es gratuito. Mientras tanto, puedes cambiarlos a público desde YouTube Studio con un toque.

## Paso 7: TikTok (opcional)
TikTok es la red más cerrada:
- Crea una app en <https://developers.tiktok.com> con **Content Posting API** y el permiso `video.upload`.
- Obtén un **refresh token**, que dura 365 días.
- Crea estos secrets en GitHub:
  - `TIKTOK_CLIENT_KEY`
  - `TIKTOK_CLIENT_SECRET`
  - `TIKTOK_REFRESH_TOKEN`

Con esto, el video llega a tus **borradores de TikTok**: abres la notificación, pegas el texto y publicas. TikTok solo permite publicación 100 % directa a apps que aprueba tras una revisión.

👉 **Mientras tanto, el camino más simple:** el video ya te llega a Telegram. Descárgalo y súbelo a TikTok; tardas 30 segundos.

---

## 🎙️ Usar tu propia voz
Graba con la grabadora de tu celular y sube el audio a GitHub antes de las 05:00. Puedes usar el botón **Add file → Upload files**, también desde el navegador del celular. La ruta debe ser así:
```
voz/2026-12-24/evangelio.m4a
voz/2026-12-24/primera.m4a
voz/2026-12-24/salmo.m4a
voz/2026-12-24/segunda.m4a   (solo domingos y solemnidades)
voz/2026-12-24/reflexion.m4a (opcional)
```
- Formatos aceptados: mp3, m4a, wav, ogg, opus y aac.
- Puedes grabar solo el evangelio; el resto lo leerá la voz IA.
- Empieza con el encabezado ("Lectura del santo evangelio según san Lucas") y termina con "Palabra del Señor".
- El volumen se ajusta automáticamente.

**Música de fondo (opcional):** sube una pista libre de derechos como `recursos/musica.mp3`. Puedes sacarla, por ejemplo, de la Biblioteca de audio de YouTube. Se mezcla suave por debajo de la voz.

## ✍️ Reflexión del día
Cada publicación termina con un momento de oración:
- **Si escribes tu reflexión**, se usa la tuya. Crea el archivo `reflexiones/AAAA-MM-DD.txt`, por ejemplo `reflexiones/2026-12-24.txt`, con 3 a 6 líneas. Aparece:
  - como diapositiva en el carrusel;
  - al final de los dos videos, leída con tu voz si subes `voz/AAAA-MM-DD/reflexion.m4a`, o si no con la voz IA;
  - en la descripción de todas las redes.
- **Si no escribes nada**, se agrega sola una pregunta **"Para meditar"**, distinta cada día, que invita a comentar. Esto también ayuda al alcance de las publicaciones.

Consejo: escribe varias reflexiones de una vez el domingo, y desde el celular súbelas con **Add file → Create new file**.

## 🎨 Tu logo y tu fondo
- **Logo:** sube `recursos/logo.png`, de preferencia con fondo transparente. Reemplaza la cruz en la portada, la historia y los videos.
- **Imagen de fondo:** sube `recursos/fondo.jpg`, por ejemplo un vitral, una textura o una foto de tu parroquia. Se funde con el color litúrgico del día, así que el diseño sigue cambiando de color.
- **Si no subes nada**, se usa el diseño limpio con la cruz.

## ✏️ Corregir un día o las fiestas propias del Perú
- **Cambiar o cargar el texto de un día:** copia `lecturas/ejemplo-2026-12-08.json` como `lecturas/AAAA-MM-DD.json` y pega ahí las lecturas. Ese archivo tiene prioridad sobre la fuente automática.
- **Cambiar el título, el color o la frase clave:** edita `ajustes.json`.
- **Fiestas propias del Perú:** la fuente automática sigue el calendario **universal**. Para las fiestas peruanas (por ejemplo, **Santa Rosa de Lima, 30 de agosto**, o la fiesta del patrono de tu diócesis), carga las lecturas a mano con el método de arriba. Hazlo una vez al año al planificar.

## 📜 Derechos y buenas prácticas
- **Fuente de los textos:** se usa el servicio **Evangelizo** (evangelizo.org), que aparece citado en cada diseño. Revisa sus condiciones de uso.
- Si quieres usar el texto oficial del Leccionario que se usa en Perú, pide permiso a la **Conferencia Episcopal Peruana** y carga el texto en `lecturas/`.
- Cuando uses la voz IA, marca el video como **"contenido generado con IA"**: TikTok, Instagram y YouTube lo piden.
- Añade, aunque sea a veces, una **reflexión propia**. Es lo que hará crecer tu cuenta y te diferencia de las páginas que solo copian.
- GitHub **pausa las tareas programadas si el repositorio pasa 60 días sin cambios**. Te avisará por correo; basta con reactivarlas en **Actions**. Subir tus grabaciones de voz cuenta como actividad.

## Para quien sepa programar
```bash
npm install && npx playwright install chromium && pip install edge-tts   # además necesitas ffmpeg
node src/index.js --fecha=2026-12-24          # genera en salida/2026-12-24/
node src/index.js --manana                    # genera mañana
node src/index.js --publicar --solo=telegram  # genera y publica solo en Telegram
```
Estructura del código:
- `src/liturgia.js`: tiempo, ciclo y color litúrgico.
- `src/lecturas.js`: obtiene los textos.
- `src/reflexion.js`: tu reflexión o la pregunta para meditar.
- `src/plantillas.js`: los diseños en HTML/CSS.
- `src/video.js`: arma los videos con FFmpeg.
- `src/publicar/`: un módulo por red.

---

## Cortavia, editor de videos (`editor/`)
App web para todo tipo de video, independiente del envío diario: idea con IA, montaje de fotos y videos, mejora de grabaciones, subtítulos y clips. Incluye plantillas, cuatro formatos, transiciones, música original, marca propia y proyectos guardados.

- **En línea:** <https://wilderpc1.github.io/evangelio-diario/editor/>. Al cambiar `editor/` en `main` se publica al momento, sin enviar nada a las redes (`.github/workflows/editor.yml`).
- **En tu computadora:** `npm run editor` y abre <http://localhost:8080>. **Pruebas:** `npm run probar-editor`.
- **Vender:** cuentas, minutos de prueba, planes y pagos por Yape o enlace de tarjeta. Está apagado hasta completar `CUENTAS` en `editor/js/config.js`; los pasos están en `editor/supabase/LEEME.md`.
- **Claves de IA:** cada persona pone la suya en **Ajustes**; se guardan solo en su navegador.
- **Cambiar el nombre:** `editor/js/config.js`, `editor/manifest.webmanifest` y los textos de `editor/index.html`.
- Usa [Mediabunny](https://mediabunny.dev) (licencia MPL-2.0, incluida en `editor/lib/`).
