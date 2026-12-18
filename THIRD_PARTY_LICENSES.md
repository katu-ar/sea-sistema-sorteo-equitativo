# Licencias y Complementos de Terceros

**SEA — Sistema Equitativo de Aulas** desarrollado por [katu.ar](https://katu.ar) utiliza los siguientes complementos y frameworks de código abierto. Se agradece y respeta la autoría de cada proyecto bajo sus respectivas licencias.

## 1. Librerías incluidas en la aplicación web (`app/vendor/`)

| Complemento | Versión | Uso en SEA | Licencia | Proyecto / Repositorio |
|---|---|---|---|---|
| **SheetJS Community Edition (`xlsx`)** | `0.20.3` | Lectura de nóminas Excel (`.xlsx`) y exportación de resultados y planilla modelo | **Apache-2.0** | https://sheetjs.com / https://git.sheetjs.com/sheetjs/sheetjs |
| **jsPDF** | `2.5.2` | Generación offline del Acta Oficial de Sorteo en formato PDF | **MIT** | https://github.com/parallax/jsPDF |
| **jsPDF-AutoTable** | `3.8.4` | Renderizado de tablas (matriz de control, listados y registro) dentro del PDF | **MIT** | https://github.com/simonbengtsson/jsPDF-AutoTable |

## 2. Empaquetado de escritorio Windows (`src-tauri/`)

El ejecutable portable para Windows 10/11 se construye utilizando:

| Componente | Uso en SEA | Licencia | Proyecto / Repositorio |
|---|---|---|---|
| **Tauri (`tauri` v2)** | Contenedor nativo liviano sobre Microsoft Edge WebView2 | **MIT / Apache-2.0** | https://github.com/tauri-apps/tauri |
| **tauri-plugin-dialog (`v2`)** | Diálogo nativo de Windows *"Guardar como..."* para Excel y PDF | **MIT / Apache-2.0** | https://github.com/tauri-apps/plugins-workspace |
| **tauri-plugin-opener (`v2`)** | Apertura segura de enlaces externos (`https://`, `mailto:`) en el navegador predeterminado | **MIT / Apache-2.0** | https://github.com/tauri-apps/plugins-workspace |
| **Serde / serde_json (`v1`)** | Serialización entre la interfaz JavaScript y el núcleo Rust | **MIT / Apache-2.0** | https://github.com/serde-rs/serde |

---

## Textos resumidos de licencias aplicables

### Licencia MIT
Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

### Licencia Apache 2.0
Los componentes bajo **Apache License, Version 2.0** se distribuyen conforme a los términos completos disponibles en: https://www.apache.org/licenses/LICENSE-2.0.
