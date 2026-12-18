(function (global) {
  'use strict';

  var Sorteo = global.Sorteo = global.Sorteo || {};

  /**
   * Hash cyrb128: convierte una cadena arbitraria en 4 enteros de 32 bits sin signo.
   * @param {string} str
   * @returns {number[]}
   */
  function hashSemilla(str) {
    var texto = String(str == null ? '' : str);
    var h1 = 1779033703;
    var h2 = 3144134277;
    var h3 = 1013904242;
    var h4 = 2773480762;
    for (var i = 0; i < texto.length; i++) {
      var k = texto.charCodeAt(i);
      h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
      h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
      h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
      h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
    }
    h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
    h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
    h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
    h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
    h1 ^= (h2 ^ h3 ^ h4);
    h2 ^= h1;
    h3 ^= h1;
    h4 ^= h1;
    return [h1 >>> 0, h2 >>> 0, h3 >>> 0, h4 >>> 0];
  }

  /**
   * Crea un PRNG determinístico (sfc32) inicializado a partir de una cadena semilla.
   * @param {string} semillaStr
   */
  function crearRng(semillaStr) {
    var estado = hashSemilla(semillaStr);
    var a = estado[0];
    var b = estado[1];
    var c = estado[2];
    var d = estado[3];

    function next() {
      a |= 0;
      b |= 0;
      c |= 0;
      d |= 0;
      var t = ((a + b) | 0) + d | 0;
      d = (d + 1) | 0;
      a = b ^ (b >>> 9);
      b = (c + (c << 3)) | 0;
      c = (c << 21) | (c >>> 11);
      c = (c + t) | 0;
      return (t >>> 0) / 4294967296;
    }

    // Descartar las primeras 12 rondas para mezclar bien estados iniciales cortos
    for (var i = 0; i < 12; i++) {
      next();
    }

    function getEstado() {
      return [a >>> 0, b >>> 0, c >>> 0, d >>> 0];
    }

    function setEstado(arr4) {
      if (!Array.isArray(arr4) || arr4.length !== 4) {
        throw new Error('Estado de PRNG inválido: se esperan 4 enteros.');
      }
      a = arr4[0] >>> 0;
      b = arr4[1] >>> 0;
      c = arr4[2] >>> 0;
      d = arr4[3] >>> 0;
    }

    function entero(n) {
      if (n <= 0) {
        throw new Error('entero(n) requiere n > 0.');
      }
      return Math.floor(next() * n);
    }

    function mezclar(arr) {
      var copia = arr.slice();
      for (var i = copia.length - 1; i > 0; i--) {
        var j = entero(i + 1);
        var tmp = copia[i];
        copia[i] = copia[j];
        copia[j] = tmp;
      }
      return copia;
    }

    function elegirPonderado(items, pesos) {
      if (!items || items.length === 0) {
        throw new Error('elegirPonderado requiere al menos un elemento.');
      }
      if (!pesos || pesos.length !== items.length) {
        throw new Error('elegirPonderado: la longitud de pesos debe coincidir con items.');
      }
      var total = 0;
      for (var i = 0; i < pesos.length; i++) {
        var p = Number(pesos[i]);
        if (p > 0) total += p;
      }
      if (total <= 0) {
        return items[entero(items.length)];
      }
      var r = next() * total;
      var acum = 0;
      for (var j = 0; j < items.length; j++) {
        var peso = Number(pesos[j]);
        if (peso > 0) {
          acum += peso;
          if (r < acum) {
            return items[j];
          }
        }
      }
      return items[items.length - 1];
    }

    return {
      next: next,
      getEstado: getEstado,
      setEstado: setEstado,
      entero: entero,
      mezclar: mezclar,
      elegirPonderado: elegirPonderado
    };
  }

  /**
   * Genera una semilla alfanumérica aleatoria de 8 caracteres usando crypto.getRandomValues.
   * @returns {string}
   */
  function semillaAleatoria() {
    var alfabeto = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    var bytes = new Uint8Array(8);
    if (global.crypto && typeof global.crypto.getRandomValues === 'function') {
      global.crypto.getRandomValues(bytes);
    } else {
      for (var i = 0; i < 8; i++) {
        bytes[i] = Math.floor(Math.random() * 256);
      }
    }
    var out = '';
    for (var j = 0; j < 8; j++) {
      out += alfabeto[bytes[j] % alfabeto.length];
    }
    return out;
  }

  Sorteo.prng = {
    hashSemilla: hashSemilla,
    crearRng: crearRng,
    semillaAleatoria: semillaAleatoria
  };
})(window);
