// Convierte plantillas HTML en PNG con Chromium (Playwright). Pagina textos largos automáticamente.
const fs = require('fs');
const path = require('path');
const os = require('os');
const { chromium } = require('playwright');

// Instagram solo publica imágenes JPG: los diseños para redes se guardan en JPG de alta calidad.
const opcionesCaptura = (f) => (/\.jpe?g$/i.test(f) ? { path: f, type: 'jpeg', quality: 93 } : { path: f });

class Render {
  async abrir() { this.browser = await chromium.launch(); this.tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ev-')); return this; }
  async cerrar() { await this.browser?.close(); }

  async cargar(html, W, H) {
    const page = await this.browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    const f = path.join(this.tmp, Math.random().toString(36).slice(2) + '.html');
    fs.writeFileSync(f, html);
    await page.goto('file://' + f);
    await page.evaluate(() => {
      // Párrafos HTML; las respuestas del salmo (R/.) se destacan.
      window.__html = (ps) => ps.map((p) => {
        const t = p.replace(/&/g, '&amp;').replace(/</g, '&lt;');
        return /^R\/?\./.test(p) ? `<p class="respuesta">${t}</p>` : `<p>${t}</p>`;
      }).join('');
      return document.fonts.ready;
    });
    return page;
  }

  async png(html, W, H, salida) {
    const page = await this.cargar(html, W, H);
    await page.screenshot(opcionesCaptura(salida));
    await page.close();
    return salida;
  }

  // Divide `texto` en páginas que caben en #cuerpo y guarda un PNG por página.
  // Devuelve [{archivo, texto}] (el texto de cada página sirve para sincronizar el video).
  async paginas(html, W, H, texto, prefijo, ext = 'png') {
    const page = await this.cargar(html, W, H);
    const trozos = await page.evaluate((texto) => {
      const c = document.getElementById('cuerpo');
      const parrafos = texto.split(/\n+/).map((p) => p.trim()).filter(Boolean);
      const paginas = []; let actual = [];
      const pintar = (ps) => { c.innerHTML = window.__html(ps); };
      const cabe = () => c.scrollHeight <= c.clientHeight + 1;
      for (const p of parrafos) {
        const palabras = p.split(/\s+/); let linea = [];
        for (const w of palabras) {
          linea.push(w); pintar([...actual, linea.join(' ')]);
          if (!cabe()) {
            linea.pop();
            // corta preferentemente al final de una oración de la página
            if (linea.length) actual.push(linea.join(' '));
            paginas.push(actual); actual = []; linea = [w];
          }
        }
        if (linea.length) actual.push(linea.join(' '));
      }
      if (actual.length) paginas.push(actual);
      return paginas.map((ps) => ps.join('\n'));
    }, texto);
    const res = [];
    for (let i = 0; i < trozos.length; i++) {
      await page.evaluate(([t, n, total]) => {
        document.getElementById('cuerpo').innerHTML = window.__html(t.split('\n'));
        const pg = document.getElementById('pagina'); if (pg) pg.textContent = total > 1 ? `${n}/${total}` : '';
      }, [trozos[i], i + 1, trozos.length]);
      const archivo = `${prefijo}-${String(i + 1).padStart(2, '0')}.${ext}`;
      await page.screenshot(opcionesCaptura(archivo));
      res.push({ archivo, texto: trozos[i] });
    }
    await page.close();
    return res;
  }
}
module.exports = { Render };
