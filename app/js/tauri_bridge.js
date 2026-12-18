(function (global) {
  'use strict';

  var Sorteo = global.Sorteo = global.Sorteo || {};
  Sorteo.VERSION = '1.0.0';

  function esTauri() {
    return Boolean(
      global.__TAURI__ &&
      global.__TAURI__.core &&
      typeof global.__TAURI__.core.invoke === 'function'
    );
  }

  function guardarArchivo(nombreSugerido, filtroNombre, extension, uint8Array) {
    if (!esTauri()) {
      return Promise.resolve(false);
    }

    var bytes = uint8Array instanceof Uint8Array
      ? Array.from(uint8Array)
      : Array.from(new Uint8Array(uint8Array));

    return global.__TAURI__.core.invoke('guardar_archivo', {
      nombreSugerido: String(nombreSugerido || 'archivo'),
      filtroNombre: String(filtroNombre || 'Archivo'),
      extension: String(extension || ''),
      datos: bytes
    }).catch(function (err) {
      var detalle = err && err.message ? err.message : String(err);
      if (typeof global.alert === 'function') {
        global.alert('No se pudo guardar el archivo "' + nombreSugerido + '": ' + detalle);
      }
      return false;
    });
  }

  function confirmar(mensaje, titulo) {
    if (
      esTauri() &&
      global.__TAURI__.dialog &&
      typeof global.__TAURI__.dialog.confirm === 'function'
    ) {
      return global.__TAURI__.dialog.confirm(String(mensaje || ''), {
        title: String(titulo || 'SEA — Sistema Equitativo de Aulas'),
        kind: 'warning',
        okLabel: 'Confirmar',
        cancelLabel: 'Cancelar'
      }).then(Boolean).catch(function () {
        return false;
      });
    }

    try {
      return Promise.resolve(global.confirm(String(mensaje || ''))).then(Boolean);
    } catch (_err) {
      return Promise.resolve(false);
    }
  }

  function inicializarEnlacesExternos() {
    if (!esTauri() || !global.document) return;

    global.document.addEventListener('click', function (ev) {
      var target = ev.target;
      while (target && target !== global.document && target.tagName !== 'A') {
        target = target.parentElement;
      }
      if (!target || target.tagName !== 'A') return;

      var href = target.getAttribute('href') || '';
      if (href.indexOf('https://') === 0 || href.indexOf('mailto:') === 0) {
        ev.preventDefault();
        global.__TAURI__.core.invoke('abrir_externo', { url: href }).catch(function () {
          // Si falla el opener nativo, no interrumpir la sesión del sorteo
        });
      }
    });
  }

  function inicializarBotonDescargaWeb() {
    if (!global.document || !global.location) return;

    var esWebOnline = (
      global.location.protocol === 'https:' ||
      global.location.protocol === 'http:'
    ) && !esTauri();

    if (!esWebOnline) return;

    var btn = global.document.getElementById('btn_descargar_windows');
    if (!btn) return;

    btn.href = 'https://github.com/katu-ar/sea-sistema-sorteo-equitativo/releases/download/v' +
      Sorteo.VERSION +
      '/SEA_Sorteo_Equitativo_v' +
      Sorteo.VERSION +
      '_Windows_Portable.exe';
    btn.classList.remove('oculto');
  }

  function inicializarEntorno() {
    inicializarEnlacesExternos();
    inicializarBotonDescargaWeb();
  }

  if (global.document) {
    if (global.document.readyState === 'loading') {
      global.document.addEventListener('DOMContentLoaded', inicializarEntorno);
    } else {
      inicializarEntorno();
    }
  }

  Sorteo.tauriBridge = {
    esTauri: esTauri,
    guardarArchivo: guardarArchivo,
    confirmar: confirmar,
    inicializarEnlacesExternos: inicializarEnlacesExternos,
    inicializarBotonDescargaWeb: inicializarBotonDescargaWeb
  };
})(window);
