# SEA — Sistema Equitativo de Aulas

Aplicación **100% offline**, transparente y auditable desarrollada por **[katu.ar](https://katu.ar)** para distribuir alumnos de múltiples salas o listados de origen en nuevos grupos escolares balanceados por **sala de origen**, **género**, **integración (PPI)** y **restricciones pedagógicas** (`JUNTOS`, `SEPARADOS` y pre-asignaciones fijas).

---

https://github.com/user-attachments/assets/410fede0-4e52-4ed9-959c-e048a0f6b743

---

## Cómo usar SEA (3 formas)

### 1. Descargar ejecutable para Windows 10 / 11 (Portable, 100% offline)

La forma más simple para usar en una escuela o secretaría, sin instalar nada ni depender de internet:

1. Descargá el ejecutable oficial: [`SEA_Sorteo_Equitativo_v1.0.0_Windows_Portable.exe`](../../releases/download/v1.0.0/SEA_Sorteo_Equitativo_v1.0.0_Windows_Portable.exe) (o elegí la versión desde [**Releases**](../../releases)).
2. Hacé **doble clic** sobre el archivo para abrir la aplicación (no requiere instalación ni permisos de administrador).
3. **Aviso de Windows SmartScreen:** Al ser un ejecutable independiente sin firma digital comercial, la primera vez Windows puede mostrar *"Windows protegió su PC"*. Hacé clic en **"Más información"** → **"Ejecutar de todas formas"**.
4. *(Opcional)* Podés verificar la integridad del archivo comparando su hash SHA-256 con el archivo `SHA256SUMS.txt` adjunto en el Release:
   ```powershell
   Get-FileHash .\SEA_Sorteo_Equitativo_v1.0.0_Windows_Portable.exe -Algorithm SHA256
   ```

> **Requisito del sistema:** Windows 10 (actualizado) o Windows 11 de 64 bits (utiliza Microsoft Edge WebView2 integrado en el sistema).

### 2. Uso online en GitHub (sin descargar nada)

Podés abrir y usar **SEA** directamente desde el navegador en:

**https://katu-ar.github.io/sea-sistema-sorteo-equitativo/**

- **Privacidad total:** toda la ejecución (lectura de la planilla Excel, sorteo y generación del Excel/PDF de resultados) ocurre **100% en tu navegador**, sin transmitir ni almacenar nóminas de alumnos en ningún servidor.

### 3. Descargar el repositorio (uso local offline en navegador)

También podés descargar el código completo (**Code → Download ZIP** o `git clone`) y abrir directamente el archivo [`app/index.html`](app/index.html) con doble clic en **Google Chrome** o **Microsoft Edge** (funciona 100% offline mediante `file://`, sin servidor ni instalaciones).

---

## Cómo funciona (4 etapas)

1. **Configuración:** Completá Institución, Título del Acto y código de **Actuación** (semilla auditable). Descargá la planilla modelo Excel (`sala_origen`, `apellido_nombre`, `genero`), cargá la nómina (o editá alumnos manualmente), definí cantidad de grupos $K$, nombres, orden y modalidad (**Acto en vivo 1 a 1** o **Lote**).
2. **Restricciones:** Indicá alumnos con integración (`PPI`), armá vínculos (`JUNTOS` / `SEPARADOS`) y definí pre-asignaciones fijas si corresponde.
3. **Sorteo:** Ejecutá el acto en vivo con bolillero visual y pantalla completa, o resolvé en lote desde secretaría.
4. **Resultados:** Revisá la matriz de control y las nóminas por grupo, y exportá el **Resultado en Excel (`.xlsx`)** y el **Acta Oficial en PDF (`.pdf`)** con espacio para firmas.

### Transparencia y reproducibilidad
Todas las decisiones del sorteo utilizan un generador pseudoaleatorio determinístico (`sfc32` en [`app/js/prng.js`](app/js/prng.js)) sembrado con el código de **Actuación**. Con la misma nómina, configuración y código de Actuación, la ejecución en modo lote reproduce exactamente la misma distribución para auditoría posterior.

---

## Tests automatizados del motor

El código fuente del algoritmo es público para permitir su auditoría técnica. Podés ejecutar la batería de tests en Chrome headless:

```powershell
& "C:\Program Files\Google\Chrome\Application\chrome.exe" --headless=new --disable-gpu --virtual-time-budget=30000 --dump-dom "file:///RUTA/AL/REPO/tests/test_motor.html"
```

---

## Estructura del proyecto

- [`app/`](app/) — Aplicación web offline (`index.html`, `css/`, `js/`, `img/`, `vendor/`).
- [`src-tauri/`](src-tauri/) — Empaquetado nativo Tauri 2 para generar el `.exe` portable de Windows.
- [`tests/`](tests/) — Suite de pruebas automatizadas del motor (`test_motor.html`).
- [`.github/workflows/`](.github/workflows/) — Compilación automatizada en GitHub Actions.

---

## Autoría, Licencia y Complementos

- **Autor:** [katu.ar](https://katu.ar) · Contacto: `hola@katu.ar` · Instagram: [@metele.katu.ar](https://instagram.com/metele.katu.ar)
- **Licencia:** Este proyecto se publica bajo una licencia **Source-Available sin modificaciones ni reventa** ([`LICENSE`](LICENSE)). Podés descargarlo, utilizarlo gratuitamente (incluidas instituciones educativas públicas o privadas) y compartir copias íntegras sin modificar, manteniendo siempre la atribución a **katu.ar**.
- **Complementos utilizados:** El detalle de librerías y licencias de terceros (SheetJS, jsPDF, jsPDF-AutoTable, Tauri 2) está documentado en [`THIRD_PARTY_LICENSES.md`](THIRD_PARTY_LICENSES.md).

---

## ☕ Apoyar el proyecto

**SEA** es una herramienta gratuita pensada para instituciones educativas y familias. Si te resultó útil y querés colaborar para solventar los costos de desarrollo y mantenimiento, podés hacer un aporte por transferencia bancaria:

- **Alias:** `bru.katu.ar`
- **Titular:** Ballesta Cristian
- **Banco:** Brubank

También podés apoyar el proyecto compartiendo **[katu.ar](https://katu.ar)** y siguiéndonos en Instagram en **[@metele.katu.ar](https://instagram.com/metele.katu.ar)**. ¡Muchas gracias!
