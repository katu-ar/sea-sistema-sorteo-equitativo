(function (global) {
  'use strict';

  var Sorteo = global.Sorteo = global.Sorteo || {};

  function construirMapaSeparados(modelo) {
    var mapa = [];
    for (var u = 0; u < modelo.unidades.length; u++) {
      mapa.push([]);
    }
    for (var si = 0; si < modelo.separados.length; si++) {
      var listaU = modelo.separados[si].unidades;
      for (var i = 0; i < listaU.length; i++) {
        var uA = listaU[i];
        for (var j = 0; j < listaU.length; j++) {
          if (i !== j) {
            var uB = listaU[j];
            if (mapa[uA].indexOf(uB) === -1) {
              mapa[uA].push(uB);
            }
          }
        }
      }
    }
    return mapa;
  }

  function prepararTablasRapidas(modelo, cotas) {
    var claves = modelo.clavesCategorias;
    var C = claves.length;
    var loArr = new Int32Array(C);
    var hiArr = new Int32Array(C);
    var mapaIdx = {};

    for (var c = 0; c < C; c++) {
      var cl = claves[c];
      mapaIdx[cl] = c;
      loArr[c] = cotas[cl][0];
      hiArr[c] = cotas[cl][1];
    }

    var numU = modelo.unidades.length;
    var uFijo = new Int32Array(numU);
    var uTam = new Int32Array(numU);
    var uPrioridad = new Int32Array(numU);
    var uCats = new Array(numU);
    var uVals = new Array(numU);

    for (var u = 0; u < numU; u++) {
      var un = modelo.unidades[u];
      uFijo[u] = un.fijo === null ? -1 : un.fijo;
      uTam[u] = un.miembros.length;
      var prio = un.miembros.length * 10;
      for (var mi = 0; mi < un.miembros.length; mi++) {
        if (modelo.alumnos[un.miembros[mi]].ppi) prio += 5;
      }
      uPrioridad[u] = prio;
      var ap = modelo.aporteUnidad[u];
      var ks = Object.keys(ap);
      var cats = new Int32Array(ks.length);
      var vals = new Int32Array(ks.length);
      for (var j = 0; j < ks.length; j++) {
        cats[j] = mapaIdx[ks[j]];
        vals[j] = ap[ks[j]];
      }
      uCats[u] = cats;
      uVals[u] = vals;
    }

    return {
      C: C,
      claves: claves,
      mapaIdx: mapaIdx,
      loArr: loArr,
      hiArr: hiArr,
      numU: numU,
      uFijo: uFijo,
      uTam: uTam,
      uPrioridad: uPrioridad,
      uCats: uCats,
      uVals: uVals
    };
  }

  function crearEstadoInicial(modelo, K, cotas) {
    var numUnidades = modelo.unidades.length;
    var asign = new Array(numUnidades);
    for (var u = 0; u < numUnidades; u++) {
      asign[u] = -1;
    }

    var cont = [];
    for (var g = 0; g < K; g++) {
      var cObj = {};
      for (var ci = 0; ci < modelo.clavesCategorias.length; ci++) {
        cObj[modelo.clavesCategorias[ci]] = 0;
      }
      cont.push(cObj);
    }

    var restante = {};
    for (var ri = 0; ri < modelo.clavesCategorias.length; ri++) {
      var clave = modelo.clavesCategorias[ri];
      restante[clave] = modelo.conteosTotales[clave] || 0;
    }

    return {
      K: K,
      cotas: cotas,
      asign: asign,
      cont: cont,
      restante: restante
    };
  }

  function estadoAPlano(estado, tablas) {
    var K = estado.K;
    var C = tablas.C;
    var contFlat = new Int32Array(K * C);
    var restFlat = new Int32Array(C);

    for (var c = 0; c < C; c++) {
      var cl = tablas.claves[c];
      restFlat[c] = estado.restante[cl] || 0;
      for (var g = 0; g < K; g++) {
        contFlat[g * C + c] = estado.cont[g][cl] || 0;
      }
    }

    return {
      K: K,
      C: C,
      asign: new Int32Array(estado.asign),
      cont: contFlat,
      restante: restFlat
    };
  }

  function puedeUbicar(estado, modelo, sepPorUnidad, u, g) {
    var unidad = modelo.unidades[u];
    if (unidad.fijo !== null && unidad.fijo !== g) {
      return false;
    }

    var paresSep = sepPorUnidad[u];
    for (var si = 0; si < paresSep.length; si++) {
      if (estado.asign[paresSep[si]] === g) {
        return false;
      }
    }

    var ap = modelo.aporteUnidad[u];
    var contG = estado.cont[g];
    var claves = Object.keys(ap);
    for (var i = 0; i < claves.length; i++) {
      var c = claves[i];
      var hi = estado.cotas[c][1];
      if ((contG[c] || 0) + ap[c] > hi) {
        return false;
      }
    }
    return true;
  }

  function aplicarAsignacion(estado, modelo, u, g) {
    estado.asign[u] = g;
    var ap = modelo.aporteUnidad[u];
    var contG = estado.cont[g];
    var claves = Object.keys(ap);
    for (var i = 0; i < claves.length; i++) {
      var c = claves[i];
      contG[c] = (contG[c] || 0) + ap[c];
      estado.restante[c] -= ap[c];
    }
  }

  function revertirAsignacion(estado, modelo, u, g) {
    estado.asign[u] = -1;
    var ap = modelo.aporteUnidad[u];
    var contG = estado.cont[g];
    var claves = Object.keys(ap);
    for (var i = 0; i < claves.length; i++) {
      var c = claves[i];
      contG[c] -= ap[c];
      estado.restante[c] += ap[c];
    }
  }

  function factibleGlobal(estado, modelo) {
    var claves = modelo.clavesCategorias;
    var K = estado.K;
    for (var i = 0; i < claves.length; i++) {
      var c = claves[i];
      var r = estado.restante[c];
      var lo = estado.cotas[c][0];
      var hi = estado.cotas[c][1];
      var deficit = 0;
      var holgura = 0;
      for (var g = 0; g < K; g++) {
        var val = estado.cont[g][c] || 0;
        if (val < lo) deficit += (lo - val);
        if (val > hi) return false;
        holgura += (hi - val);
      }
      if (deficit > r || holgura < r) {
        return false;
      }
    }
    return true;
  }

  /**
   * Solver DFS con heurística MRV + poda por factibilidad global sobre arreglos planos.
   */
  function resolverPlano(estadoBase, tablas, sepPorUnidad, rng, limiteNodos) {
    var K = estadoBase.K;
    var C = tablas.C;
    var numU = tablas.numU;
    var loArr = tablas.loArr;
    var hiArr = tablas.hiArr;
    var uFijo = tablas.uFijo;
    var uTam = tablas.uTam;
    var uCats = tablas.uCats;
    var uVals = tablas.uVals;
    var uPrioridad = tablas.uPrioridad;

    var asign = new Int32Array(estadoBase.asign);
    var cont = new Int32Array(estadoBase.cont);
    var restante = new Int32Array(estadoBase.restante);

    function esFactible() {
      for (var c = 0; c < C; c++) {
        var r = restante[c];
        var lo = loArr[c];
        var hi = hiArr[c];
        var deficit = 0;
        var holgura = 0;
        for (var g = 0; g < K; g++) {
          var val = cont[g * C + c];
          if (val < lo) deficit += (lo - val);
          if (val > hi) return false;
          holgura += (hi - val);
        }
        if (deficit > r || holgura < r) return false;
      }
      return true;
    }

    if (!esFactible()) {
      return null;
    }

    function puede(u, g) {
      var fijo = uFijo[u];
      if (fijo !== -1 && fijo !== g) return false;

      var paresSep = sepPorUnidad[u];
      for (var si = 0; si < paresSep.length; si++) {
        if (asign[paresSep[si]] === g) return false;
      }

      var cats = uCats[u];
      var vals = uVals[u];
      var base = g * C;
      for (var i = 0; i < cats.length; i++) {
        var c = cats[i];
        if (cont[base + c] + vals[i] > hiArr[c]) return false;
      }
      return true;
    }

    function aplicar(u, g) {
      asign[u] = g;
      var cats = uCats[u];
      var vals = uVals[u];
      var base = g * C;
      for (var i = 0; i < cats.length; i++) {
        var c = cats[i];
        cont[base + c] += vals[i];
        restante[c] -= vals[i];
      }
    }

    function revertir(u, g) {
      asign[u] = -1;
      var cats = uCats[u];
      var vals = uVals[u];
      var base = g * C;
      for (var i = 0; i < cats.length; i++) {
        var c = cats[i];
        cont[base + c] -= vals[i];
        restante[c] += vals[i];
      }
    }

    var nodos = 0;
    var limite = limiteNodos || 20000;
    var opsTmp = new Int32Array(K);
    var mejorOps = new Int32Array(K);

    function dfs() {
      nodos += 1;
      if (nodos > limite) return 'limite';

      var mejorU = -1;
      var mejorCant = K + 1;
      var mejorTam = -1;

      for (var u = 0; u < numU; u++) {
        if (asign[u] !== -1) continue;
        var cant = 0;
        for (var g = 0; g < K; g++) {
          if (puede(u, g)) {
            opsTmp[cant++] = g;
          }
        }
        if (cant === 0) return null;

        var tam = uPrioridad[u] + (sepPorUnidad[u].length > 0 ? 4 : 0);
        if (
          cant < mejorCant ||
          (cant === mejorCant && tam > mejorTam) ||
          (cant === mejorCant && tam === mejorTam && rng.next() < 0.5)
        ) {
          mejorCant = cant;
          mejorTam = tam;
          mejorU = u;
          for (var j = 0; j < cant; j++) mejorOps[j] = opsTmp[j];
          if (mejorCant === 1) break;
        }
      }

      if (mejorU === -1) {
        return Array.prototype.slice.call(asign);
      }

      var ops = [];
      for (var oi = 0; oi < mejorCant; oi++) ops.push(mejorOps[oi]);
      if (ops.length > 1) ops = rng.mezclar(ops);

      for (var k = 0; k < ops.length; k++) {
        var gSel = ops[k];
        aplicar(mejorU, gSel);
        if (esFactible()) {
          var res = dfs();
          if (res !== null) return res;
        }
        revertir(mejorU, gSel);
      }
      return null;
    }

    return dfs();
  }

  function resolver(estadoBase, modelo, sepPorUnidad, rng, limiteNodos) {
    var tablas = prepararTablasRapidas(modelo, estadoBase.cotas);
    var plano = estadoAPlano(estadoBase, tablas);
    return resolverPlano(plano, tablas, sepPorUnidad, rng, limiteNodos);
  }

  function resolverConReiniciosPlano(estadoBase, tablas, sepPorUnidad, rng, maxReinicios, limiteNodos) {
    var plano = estadoAPlano(estadoBase, tablas);
    var intentos = maxReinicios || 15;
    var todosLimite = true;
    for (var i = 0; i < intentos; i++) {
      var res = resolverPlano(plano, tablas, sepPorUnidad, rng, limiteNodos || 20000);
      if (Array.isArray(res)) {
        return { ok: true, asign: res };
      }
      if (res === null) {
        todosLimite = false;
        return { ok: false, motivo: 'infactible' };
      }
    }
    return { ok: false, motivo: todosLimite ? 'limite' : 'infactible' };
  }

  function resolverConReinicios(estadoBase, modelo, sepPorUnidad, rng, maxReinicios, limiteNodos) {
    var tablas = prepararTablasRapidas(modelo, estadoBase.cotas);
    return resolverConReiniciosPlano(estadoBase, tablas, sepPorUnidad, rng, maxReinicios, limiteNodos);
  }

  function unidadTieneNino(modelo, u) {
    var miembros = modelo.unidades[u].miembros;
    for (var i = 0; i < miembros.length; i++) {
      if (modelo.alumnos[miembros[i]].genero === 'M') return true;
    }
    return false;
  }

  function unidadTieneNina(modelo, u) {
    var miembros = modelo.unidades[u].miembros;
    for (var i = 0; i < miembros.length; i++) {
      if (modelo.alumnos[miembros[i]].genero === 'F') return true;
    }
    return false;
  }

  function crearSesion(modelo, config) {
    if (modelo.errores && modelo.errores.length > 0) {
      throw new Error('La nómina contiene errores de validación:\n- ' + modelo.errores.join('\n- '));
    }

    var nombresGrupos = (config && config.nombresGrupos && config.nombresGrupos.length)
      ? config.nombresGrupos.slice()
      : modelo.grupos.slice();
    var K = nombresGrupos.length;
    var semilla = (config && config.semilla) ? String(config.semilla) : Sorteo.prng.semillaAleatoria();
    var modalidad = (config && config.modalidad === 'lote') ? 'lote' : 'uno_a_uno';
    var orden = 'genero';
    if (config && (config.orden === 'mezclado' || config.orden === 'ninas_primero')) {
      orden = config.orden;
    }
    var institucion = String((config && config.institucion) || '').trim();
    var titulo = String((config && config.titulo) || '').trim();

    var sepPorUnidad = construirMapaSeparados(modelo);
    var rngVerificacion = Sorteo.prng.crearRng(semilla + '|verify');

    var nivelElegido = -1;
    var cotasElegidas = null;
    var tablasElegidas = null;
    var estadoInicial = null;
    var testigoInicial = null;

    for (var nivel = 0; nivel <= 3; nivel++) {
      var cotas = Sorteo.modelo.calcularCotas(modelo, K, nivel);
      var tablas = prepararTablasRapidas(modelo, cotas);
      var estPrueba = crearEstadoInicial(modelo, K, cotas);
      var fijosValidos = true;
      for (var u = 0; u < modelo.unidades.length; u++) {
        var f = modelo.unidades[u].fijo;
        if (f !== null) {
          if (!puedeUbicar(estPrueba, modelo, sepPorUnidad, u, f)) {
            fijosValidos = false;
            break;
          }
          aplicarAsignacion(estPrueba, modelo, u, f);
        }
      }
      if (!fijosValidos || !factibleGlobal(estPrueba, modelo)) {
        continue;
      }
      var intento = resolverConReiniciosPlano(estPrueba, tablas, sepPorUnidad, rngVerificacion, 15, 20000);
      if (intento.ok) {
        nivelElegido = nivel;
        cotasElegidas = cotas;
        tablasElegidas = tablas;
        estadoInicial = crearEstadoInicial(modelo, K, cotas);
        testigoInicial = intento.asign;
        break;
      }
    }

    if (nivelElegido === -1) {
      throw new Error(
        'No existe ninguna distribución válida que cumpla simultáneamente las capacidades (±1), ' +
        'pre-asignaciones fijas y vínculos JUNTOS/SEPARADOS con ' + K + ' grupos.'
      );
    }

    var advertencias = (modelo.advertencias || []).slice();
    if (nivelElegido === 1) {
      advertencias.push('Nivel de relajación 1: se amplió en ±1 el margen por estrato (sala × género) para satisfacer las restricciones.');
    } else if (nivelElegido === 2) {
      advertencias.push('Nivel de relajación 2: se amplió en ±1 el margen por estrato (sala × género) y PPI para satisfacer las restricciones.');
    } else if (nivelElegido === 3) {
      advertencias.push('Nivel de relajación 3: se amplió en ±1 el margen por estrato, PPI y género total para satisfacer las restricciones.');
    }

    var rng = Sorteo.prng.crearRng(semilla);
    var sesion = {
      modelo: modelo,
      sepPorUnidad: sepPorUnidad,
      tablas: tablasElegidas,
      config: {
        nombresGrupos: nombresGrupos,
        K: K,
        semilla: semilla,
        modalidad: modalidad,
        orden: orden,
        institucion: institucion,
        titulo: titulo
      },
      nivelRelajacion: nivelElegido,
      cotas: cotasElegidas,
      estado: estadoInicial,
      testigo: testigoInicial,
      testigosPorGrupo: null,
      rng: rng,
      unidadActual: null,
      opcionesActuales: null,
      log: [],
      advertencias: advertencias,
      finalizado: false
    };

    for (var uf = 0; uf < modelo.unidades.length; uf++) {
      if (modelo.unidades[uf].fijo !== null) {
        var gFijo = modelo.unidades[uf].fijo;
        aplicarAsignacion(sesion.estado, modelo, uf, gFijo);
        sesion.log.push({
          orden: sesion.log.length + 1,
          tipo: 'pre-asignado',
          unidadId: uf,
          miembros: modelo.unidades[uf].miembros.slice(),
          grupo: gFijo,
          opciones: [{ grupo: gFijo, bolillas: 1 }]
        });
      }
    }

    actualizarEstadoFinalizado(sesion);
    return sesion;
  }

  function unidadesPendientes(sesion) {
    var pendientes = [];
    for (var u = 0; u < sesion.modelo.unidades.length; u++) {
      if (sesion.estado.asign[u] === -1) {
        pendientes.push(u);
      }
    }
    return pendientes;
  }

  function actualizarEstadoFinalizado(sesion) {
    sesion.finalizado = unidadesPendientes(sesion).length === 0;
  }

  function calcularPesoBolillas(sesion, u, g) {
    var miembros = sesion.modelo.unidades[u].miembros;
    var contG = sesion.estado.cont[g];
    var suma = 0;
    for (var i = 0; i < miembros.length; i++) {
      var al = sesion.modelo.alumnos[miembros[i]];
      var clave = Sorteo.modelo.claveEstrato(al.sala, al.genero);
      var hi = sesion.cotas[clave][1];
      var disp = hi - (contG[clave] || 0);
      if (disp > 0) suma += disp;
    }
    return Math.max(1, suma);
  }

  /**
   * Intenta obtener en O(N) un nuevo testigo completo ubicando `u` en `g`
   * mediante intercambio con otra unidad `v` aún pendiente cuyo grupo testigo es `g`.
   */
  function intentarSwapTestigo(sesion, u, g) {
    var testigo = sesion.testigo;
    if (!testigo) return null;
    var gOrig = testigo[u];
    if (gOrig === g) return testigo;

    var modelo = sesion.modelo;
    var sep = sesion.sepPorUnidad;
    var numU = modelo.unidades.length;
    var apU = modelo.aporteUnidad[u];
    var clavesU = Object.keys(apU);

    // Calcular firma rápida de categorías de u para priorizar swaps exactos (mismo aporte)
    for (var v = 0; v < numU; v++) {
      if (v === u || sesion.estado.asign[v] !== -1 || testigo[v] !== g) continue;
      if (modelo.unidades[v].fijo !== null && modelo.unidades[v].fijo !== gOrig) continue;

      // Verificar si u y v tienen exactamente el mismo aporte por categoría
      var apV = modelo.aporteUnidad[v];
      var clavesV = Object.keys(apV);
      if (clavesU.length !== clavesV.length) continue;
      var mismoAporte = true;
      for (var ci = 0; ci < clavesU.length; ci++) {
        var c = clavesU[ci];
        if (apU[c] !== apV[c]) {
          mismoAporte = false;
          break;
        }
      }
      if (!mismoAporte) continue;

      // Verificar SEPARADOS en ambos destinos (ignorando v en g y u en gOrig)
      var sepOk = true;
      var sepU = sep[u];
      for (var su = 0; su < sepU.length; su++) {
        var otroU = sepU[su];
        if (otroU !== v && testigo[otroU] === g) {
          sepOk = false;
          break;
        }
      }
      if (!sepOk) continue;

      var sepV = sep[v];
      for (var sv = 0; sv < sepV.length; sv++) {
        var otroV = sepV[sv];
        if (otroV !== u && testigo[otroV] === gOrig) {
          sepOk = false;
          break;
        }
      }
      if (!sepOk) continue;

      var copia = testigo.slice();
      copia[u] = g;
      copia[v] = gOrig;
      return copia;
    }
    return null;
  }

  function gruposValidos(sesion, u) {
    if (u == null || sesion.estado.asign[u] !== -1) {
      return [];
    }
    if (!sesion.tablas) {
      sesion.tablas = prepararTablasRapidas(sesion.modelo, sesion.cotas);
    }

    var validos = [];
    var testigosPorGrupo = {};

    for (var g = 0; g < sesion.config.K; g++) {
      if (!puedeUbicar(sesion.estado, sesion.modelo, sesion.sepPorUnidad, u, g)) {
        continue;
      }

      // Si el testigo vigente ya ubica esta unidad en g, sabemos en O(1) que es factible
      if (sesion.testigo && sesion.testigo[u] === g) {
        testigosPorGrupo[g] = sesion.testigo;
        validos.push({
          grupo: g,
          bolillas: calcularPesoBolillas(sesion, u, g)
        });
        continue;
      }

      // Intentar intercambio O(N) de mismo perfil en el testigo antes de invocar al solver DFS
      var testigoSwap = intentarSwapTestigo(sesion, u, g);
      if (testigoSwap) {
        testigosPorGrupo[g] = testigoSwap;
        validos.push({
          grupo: g,
          bolillas: calcularPesoBolillas(sesion, u, g)
        });
        continue;
      }

      aplicarAsignacion(sesion.estado, sesion.modelo, u, g);
      var viable = factibleGlobal(sesion.estado, sesion.modelo);
      if (viable) {
        var rngLookahead = Sorteo.prng.crearRng(sesion.config.semilla + '|look|' + sesion.log.length + '|' + u + '|' + g);
        var res = resolverConReiniciosPlano(sesion.estado, sesion.tablas, sesion.sepPorUnidad, rngLookahead, 15, 20000);
        viable = res.ok;
        if (viable) {
          testigosPorGrupo[g] = res.asign;
        }
      }
      revertirAsignacion(sesion.estado, sesion.modelo, u, g);

      if (viable) {
        validos.push({
          grupo: g,
          bolillas: calcularPesoBolillas(sesion, u, g)
        });
      }
    }

    sesion.testigosPorGrupo = testigosPorGrupo;
    return validos;
  }

  function sortearUnidad(sesion) {
    if (sesion.finalizado) {
      return null;
    }
    if (sesion.unidadActual !== null) {
      return sesion.unidadActual;
    }

    var pendientes = unidadesPendientes(sesion);
    if (pendientes.length === 0) {
      sesion.finalizado = true;
      return null;
    }

    var candidatas = pendientes;
    if (sesion.config.orden === 'genero') {
      var conNinos = pendientes.filter(function (u) {
        return unidadTieneNino(sesion.modelo, u);
      });
      if (conNinos.length > 0) {
        candidatas = conNinos;
      }
    } else if (sesion.config.orden === 'ninas_primero') {
      var conNinas = pendientes.filter(function (u) {
        return unidadTieneNina(sesion.modelo, u);
      });
      if (conNinas.length > 0) {
        candidatas = conNinas;
      }
    }

    var elegida = candidatas[sesion.rng.entero(candidatas.length)];
    sesion.unidadActual = elegida;
    sesion.opcionesActuales = gruposValidos(sesion, elegida);
    return elegida;
  }

  function sortearGrupo(sesion) {
    if (sesion.unidadActual === null) {
      throw new Error('Primero debe sortear un alumno/unidad.');
    }
    var u = sesion.unidadActual;
    var opciones = sesion.opcionesActuales || gruposValidos(sesion, u);
    if (!opciones || opciones.length === 0) {
      throw new Error('No hay grupos válidos disponibles para la unidad ' + u + '.');
    }

    var items = opciones.map(function (o) { return o.grupo; });
    var pesos = opciones.map(function (o) { return o.bolillas; });
    var grupoElegido = sesion.rng.elegirPonderado(items, pesos);

    aplicarAsignacion(sesion.estado, sesion.modelo, u, grupoElegido);
    if (sesion.testigosPorGrupo && sesion.testigosPorGrupo[grupoElegido]) {
      sesion.testigo = sesion.testigosPorGrupo[grupoElegido];
    } else {
      sesion.testigo = null;
    }
    sesion.testigosPorGrupo = null;

    var entrada = {
      orden: sesion.log.length + 1,
      tipo: 'sorteado',
      unidadId: u,
      miembros: sesion.modelo.unidades[u].miembros.slice(),
      grupo: grupoElegido,
      opciones: opciones.map(function (o) { return { grupo: o.grupo, bolillas: o.bolillas }; })
    };
    sesion.log.push(entrada);
    sesion.unidadActual = null;
    sesion.opcionesActuales = null;
    actualizarEstadoFinalizado(sesion);
    return entrada;
  }

  function ejecutarLote(sesion) {
    while (!sesion.finalizado) {
      sortearUnidad(sesion);
      sortearGrupo(sesion);
    }
    return sesion.log;
  }

  function serializar(sesion) {
    return JSON.stringify({
      version: 1,
      config: sesion.config,
      nivelRelajacion: sesion.nivelRelajacion,
      advertencias: sesion.advertencias,
      rngEstado: sesion.rng.getEstado(),
      unidadActual: sesion.unidadActual,
      opcionesActuales: sesion.opcionesActuales,
      log: sesion.log
    });
  }

  function restaurar(jsonStr, modelo) {
    var data = typeof jsonStr === 'string' ? JSON.parse(jsonStr) : jsonStr;
    var sepPorUnidad = construirMapaSeparados(modelo);
    var K = data.config.nombresGrupos.length;
    var cotas = Sorteo.modelo.calcularCotas(modelo, K, data.nivelRelajacion);
    var tablas = prepararTablasRapidas(modelo, cotas);
    var estado = crearEstadoInicial(modelo, K, cotas);

    for (var i = 0; i < data.log.length; i++) {
      var item = data.log[i];
      aplicarAsignacion(estado, modelo, item.unidadId, item.grupo);
    }

    var rng = Sorteo.prng.crearRng(data.config.semilla);
    rng.setEstado(data.rngEstado);

    var sesion = {
      modelo: modelo,
      sepPorUnidad: sepPorUnidad,
      tablas: tablas,
      config: data.config,
      nivelRelajacion: data.nivelRelajacion,
      cotas: cotas,
      estado: estado,
      testigo: null,
      testigosPorGrupo: null,
      rng: rng,
      unidadActual: data.unidadActual != null ? data.unidadActual : null,
      opcionesActuales: data.opcionesActuales || null,
      log: data.log,
      advertencias: data.advertencias || [],
      finalizado: false
    };
    actualizarEstadoFinalizado(sesion);
    return sesion;
  }

  function matrizControl(sesion) {
    var K = sesion.config.K;
    var salas = sesion.modelo.salas;
    var filas = [];

    for (var si = 0; si < salas.length; si++) {
      var sala = salas[si];
      var generos = ['M', 'F'];
      for (var gi = 0; gi < generos.length; gi++) {
        var gen = generos[gi];
        var clave = Sorteo.modelo.claveEstrato(sala, gen);
        var porGrupo = [];
        var tot = 0;
        for (var g = 0; g < K; g++) {
          var v = sesion.estado.cont[g][clave] || 0;
          porGrupo.push(v);
          tot += v;
        }
        filas.push({
          sala: sala,
          genero: gen,
          etiquetaGenero: gen === 'M' ? 'Niños' : 'Niñas',
          porGrupo: porGrupo,
          total: tot
        });
      }
    }

    var resumenGrupos = [];
    for (var k = 0; k < K; k++) {
      resumenGrupos.push({
        grupo: k,
        nombre: sesion.config.nombresGrupos[k],
        ninos: sesion.estado.cont[k]['gen:M'] || 0,
        ninas: sesion.estado.cont[k]['gen:F'] || 0,
        ppi: sesion.estado.cont[k].ppi || 0,
        total: sesion.estado.cont[k].total || 0
      });
    }

    return {
      filas: filas,
      resumenGrupos: resumenGrupos
    };
  }

  function alumnosPorGrupo(sesion) {
    var K = sesion.config.K;
    var grupos = [];
    for (var k = 0; k < K; k++) {
      grupos.push([]);
    }
    for (var u = 0; u < sesion.modelo.unidades.length; u++) {
      var g = sesion.estado.asign[u];
      if (g === -1) continue;
      var miembros = sesion.modelo.unidades[u].miembros;
      for (var i = 0; i < miembros.length; i++) {
        grupos[g].push(sesion.modelo.alumnos[miembros[i]]);
      }
    }
    for (var j = 0; j < K; j++) {
      grupos[j].sort(function (a, b) {
        return a.nombre.localeCompare(b.nombre, 'es');
      });
    }
    return grupos;
  }

  Sorteo.motor = {
    construirMapaSeparados: construirMapaSeparados,
    crearEstadoInicial: crearEstadoInicial,
    puedeUbicar: puedeUbicar,
    factibleGlobal: factibleGlobal,
    resolver: resolver,
    resolverConReinicios: resolverConReinicios,
    crearSesion: crearSesion,
    sortearUnidad: sortearUnidad,
    gruposValidos: gruposValidos,
    sortearGrupo: sortearGrupo,
    ejecutarLote: ejecutarLote,
    serializar: serializar,
    restaurar: restaurar,
    matrizControl: matrizControl,
    alumnosPorGrupo: alumnosPorGrupo
  };
})(window);
