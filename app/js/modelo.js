(function (global) {
  'use strict';

  var Sorteo = global.Sorteo = global.Sorteo || {};

  function quitarTildes(texto) {
    return String(texto == null ? '' : texto)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  function normalizarTexto(texto) {
    return quitarTildes(texto)
      .trim()
      .replace(/\s+/g, ' ')
      .toLowerCase();
  }

  function normalizarEncabezado(texto) {
    return normalizarTexto(texto).replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  }

  function normalizarGenero(valor) {
    var v = normalizarTexto(valor);
    if (v === 'm' || v === 'v' || v === 'nino' || v === 'varon' || v === 'masculino') {
      return 'M';
    }
    if (v === 'f' || v === 'nina' || v === 'mujer' || v === 'femenino') {
      return 'F';
    }
    return null;
  }

  function normalizarBooleano(valor) {
    var v = normalizarTexto(valor);
    if (!v) return false;
    return v === 'si' || v === 'x' || v === '1' || v === 'true' || v === 's';
  }

  function normalizarFilaClaves(fila) {
    var res = {};
    var claves = Object.keys(fila || {});
    for (var i = 0; i < claves.length; i++) {
      var k = normalizarEncabezado(claves[i]);
      if (k) {
        res[k] = fila[claves[i]];
      }
    }
    return res;
  }

  function filaVacia(filaNorm) {
    var claves = Object.keys(filaNorm);
    for (var i = 0; i < claves.length; i++) {
      if (String(filaNorm[claves[i]] == null ? '' : filaNorm[claves[i]]).trim() !== '') {
        return false;
      }
    }
    return true;
  }

  function claveEstrato(sala, genero) {
    return 'est:' + sala + '|' + genero;
  }

  /**
   * Construye y valida el modelo completo de alumnos, unidades JUNTOS,
   * restricciones SEPARADOS y pre-asignaciones fijas.
   */
  function construirModelo(filasAlumnos, filasVinculos, nombresGrupos) {
    var errores = [];
    var advertencias = [];
    var grupos = (nombresGrupos || []).map(function (g) {
      return String(g || '').trim();
    }).filter(Boolean);

    if (grupos.length < 2) {
      errores.push('Debe configurar al menos 2 grupos destino.');
    }

    var mapaGrupos = {};
    for (var gi = 0; gi < grupos.length; gi++) {
      var gk = normalizarTexto(grupos[gi]);
      if (mapaGrupos[gk] !== undefined) {
        errores.push('Hay nombres de grupos destino duplicados: "' + grupos[gi] + '".');
      } else {
        mapaGrupos[gk] = gi;
      }
    }

    var alumnos = [];
    var mapaAlumnosPorNombre = {};
    var salasSet = {};
    var salas = [];

    var listaAl = Array.isArray(filasAlumnos) ? filasAlumnos : [];
    for (var i = 0; i < listaAl.length; i++) {
      var fila = normalizarFilaClaves(listaAl[i]);
      if (filaVacia(fila)) continue;
      var numFila = i + 2;

      var salaRaw = String(fila.sala_origen != null ? fila.sala_origen : (fila.sala != null ? fila.sala : '')).trim().replace(/\s+/g, ' ');
      var nombreRaw = String(fila.apellido_nombre != null ? fila.apellido_nombre : (fila.nombre != null ? fila.nombre : '')).trim().replace(/\s+/g, ' ');
      var generoRaw = fila.genero != null ? fila.genero : '';
      var ppiRaw = fila.ppi != null ? fila.ppi : '';
      var fijoRaw = String(fila.grupo_fijo != null ? fila.grupo_fijo : (fila.fijo != null ? fila.fijo : '')).trim();

      if (!salaRaw) {
        errores.push('Fila ' + numFila + ' (alumnos): falta la sala de origen.');
      }
      if (!nombreRaw) {
        errores.push('Fila ' + numFila + ' (alumnos): falta apellido y nombre.');
        continue;
      }

      var nombreNorm = normalizarTexto(nombreRaw);
      if (mapaAlumnosPorNombre[nombreNorm] !== undefined) {
        errores.push('Fila ' + numFila + ' (alumnos): nombre duplicado "' + nombreRaw + '".');
        continue;
      }

      var genero = normalizarGenero(generoRaw);
      if (!genero) {
        errores.push('Fila ' + numFila + ' (alumnos): género inválido "' + generoRaw + '" para "' + nombreRaw + '".');
      }

      var fijo = null;
      if (fijoRaw) {
        var fijoNorm = normalizarTexto(fijoRaw);
        if (mapaGrupos[fijoNorm] === undefined) {
          errores.push('Fila ' + numFila + ' (alumnos): el grupo fijo "' + fijoRaw + '" de "' + nombreRaw + '" no coincide con los grupos configurados.');
        } else {
          fijo = mapaGrupos[fijoNorm];
        }
      }

      if (salaRaw) {
        var salaNorm = normalizarTexto(salaRaw);
        if (!salasSet[salaNorm]) {
          salasSet[salaNorm] = salaRaw;
          salas.push(salaRaw);
        }
      }

      var alumno = {
        id: alumnos.length,
        nombre: nombreRaw,
        nombreNorm: nombreNorm,
        sala: salasSet[normalizarTexto(salaRaw)] || salaRaw,
        genero: genero,
        ppi: normalizarBooleano(ppiRaw),
        fijo: fijo
      };
      mapaAlumnosPorNombre[nombreNorm] = alumno.id;
      alumnos.push(alumno);
    }

    if (alumnos.length === 0) {
      errores.push('No se encontraron alumnos válidos en la hoja "alumnos".');
    }

    // Union-Find para agrupar vínculos JUNTOS
    var padre = [];
    for (var u = 0; u < alumnos.length; u++) {
      padre.push(u);
    }

    function find(x) {
      while (padre[x] !== x) {
        padre[x] = padre[padre[x]];
        x = padre[x];
      }
      return x;
    }

    function union(x, y) {
      var rx = find(x);
      var ry = find(y);
      if (rx !== ry) {
        if (rx < ry) padre[ry] = rx;
        else padre[rx] = ry;
      }
    }

    var separadosBrutos = [];
    var juntosBrutos = [];
    var listaVin = Array.isArray(filasVinculos) ? filasVinculos : [];

    for (var vi = 0; vi < listaVin.length; vi++) {
      var fv = normalizarFilaClaves(listaVin[vi]);
      if (filaVacia(fv)) continue;
      var numFilaV = vi + 2;

      var tipoRaw = normalizarTexto(fv.tipo || '');
      var motivo = String(fv.motivo || '').trim();
      if (tipoRaw !== 'juntos' && tipoRaw !== 'separados') {
        errores.push('Fila ' + numFilaV + ' (vínculos): tipo inválido "' + (fv.tipo || '') + '". Use JUNTOS o SEPARADOS.');
        continue;
      }

      var ids = [];
      var vistosEnFila = {};
      var clavesAl = Object.keys(fv).filter(function (k) {
        return /^alumno(_\d+)?$/.test(k);
      }).sort();

      for (var ai = 0; ai < clavesAl.length; ai++) {
        var nomAl = String(fv[clavesAl[ai]] == null ? '' : fv[clavesAl[ai]]).trim();
        if (!nomAl) continue;
        var normAl = normalizarTexto(nomAl);
        var idAl = mapaAlumnosPorNombre[normAl];
        if (idAl === undefined) {
          errores.push('Fila ' + numFilaV + ' (vínculos): el alumno "' + nomAl + '" no figura en la hoja "alumnos".');
        } else if (!vistosEnFila[idAl]) {
          vistosEnFila[idAl] = true;
          ids.push(idAl);
        }
      }

      if (ids.length < 2) {
        errores.push('Fila ' + numFilaV + ' (vínculos): se necesitan al menos 2 alumnos válidos por vínculo.');
        continue;
      }

      if (tipoRaw === 'juntos') {
        juntosBrutos.push({ fila: numFilaV, motivo: motivo, ids: ids });
        for (var j = 1; j < ids.length; j++) {
          union(ids[0], ids[j]);
        }
      } else {
        separadosBrutos.push({ fila: numFilaV, motivo: motivo, ids: ids });
      }
    }

    // Construir unidades a partir de las componentes conexas de JUNTOS
    var mapaRaizUnidad = {};
    var unidades = [];
    var unidadDeAlumno = new Array(alumnos.length);

    for (var aIdx = 0; aIdx < alumnos.length; aIdx++) {
      var raiz = find(aIdx);
      var uid = mapaRaizUnidad[raiz];
      if (uid === undefined) {
        uid = unidades.length;
        mapaRaizUnidad[raiz] = uid;
        unidades.push({
          id: uid,
          miembros: [],
          fijo: null
        });
      }
      unidades[uid].miembros.push(aIdx);
      unidadDeAlumno[aIdx] = uid;
    }

    var K = grupos.length;
    var capMax = K > 0 ? Math.ceil(alumnos.length / K) : alumnos.length;

    // Validar fijos dentro de cada unidad y tamaño máximo de unidad
    for (var ui = 0; ui < unidades.length; ui++) {
      var un = unidades[ui];
      var fijosPresentes = {};
      var listaFijos = [];
      for (var mi = 0; mi < un.miembros.length; mi++) {
        var al = alumnos[un.miembros[mi]];
        if (al.fijo !== null) {
          if (!fijosPresentes[al.fijo]) {
            fijosPresentes[al.fijo] = true;
            listaFijos.push(al.fijo);
          }
        }
      }
      if (listaFijos.length > 1) {
        var nombresU = un.miembros.map(function (id) { return alumnos[id].nombre; }).join(', ');
        errores.push('Conflicto de pre-asignación: los alumnos en vínculo JUNTOS (' + nombresU + ') tienen grupos fijos distintos.');
      } else if (listaFijos.length === 1) {
        un.fijo = listaFijos[0];
        if (un.miembros.length > 1) {
          var nombreGrupoFijo = grupos[un.fijo];
          advertencias.push('El grupo fijo "' + nombreGrupoFijo + '" se propagó a toda la unidad JUNTOS (' + un.miembros.map(function (id) { return alumnos[id].nombre; }).join(', ') + ').');
        }
      }
      if (un.miembros.length > capMax) {
        errores.push('Una unidad JUNTOS tiene ' + un.miembros.length + ' alumnos, superando la capacidad máxima por grupo (' + capMax + ').');
      }
    }

    // Traducir vínculos SEPARADOS a nivel de unidad y validar consistencia
    var separados = [];
    for (var si = 0; si < separadosBrutos.length; si++) {
      var sep = separadosBrutos[si];
      var uSet = {};
      var uList = [];
      var colisionJuntos = false;

      for (var k = 0; k < sep.ids.length; k++) {
        var uidSep = unidadDeAlumno[sep.ids[k]];
        if (uSet[uidSep]) {
          colisionJuntos = true;
          errores.push('Fila ' + sep.fila + ' (vínculos): conflicto entre JUNTOS y SEPARADOS para "' + alumnos[sep.ids[k]].nombre + '".');
          break;
        }
        uSet[uidSep] = true;
        uList.push(uidSep);
      }

      if (colisionJuntos) continue;

      if (K > 0 && uList.length > K) {
        errores.push('Fila ' + sep.fila + ' (vínculos): hay ' + uList.length + ' alumnos en SEPARADOS pero solo existen ' + K + ' grupos destino.');
      }

      var fijosUsados = {};
      for (var sk = 0; sk < uList.length; sk++) {
        var fU = unidades[uList[sk]].fijo;
        if (fU !== null) {
          if (fijosUsados[fU] !== undefined) {
            errores.push('Fila ' + sep.fila + ' (vínculos): dos alumnos marcados como SEPARADOS tienen el mismo grupo fijo ("' + grupos[fU] + '").');
          } else {
            fijosUsados[fU] = true;
          }
        }
      }

      separados.push({
        fila: sep.fila,
        motivo: sep.motivo,
        unidades: uList
      });
    }

    // Calcular conteos base por categoría y mapa de categorías por unidad
    var categorias = calcularConteosModelo(alumnos, unidades);

    return {
      alumnos: alumnos,
      unidades: unidades,
      unidadDeAlumno: unidadDeAlumno,
      separados: separados,
      juntos: juntosBrutos,
      salas: salas,
      grupos: grupos,
      clavesCategorias: categorias.claves,
      conteosTotales: categorias.totales,
      aporteUnidad: categorias.aporteUnidad,
      errores: errores,
      advertencias: advertencias
    };
  }

  function calcularConteosModelo(alumnos, unidades) {
    var totales = { total: alumnos.length, 'gen:M': 0, 'gen:F': 0 };
    var clavesSet = { total: true, 'gen:M': true, 'gen:F': true };
    var tienePpi = false;

    for (var i = 0; i < alumnos.length; i++) {
      var al = alumnos[i];
      if (al.genero === 'M') totales['gen:M'] += 1;
      if (al.genero === 'F') totales['gen:F'] += 1;
      if (al.ppi) {
        tienePpi = true;
        totales.ppi = (totales.ppi || 0) + 1;
        clavesSet.ppi = true;
      }
      if (al.sala && al.genero) {
        var est = claveEstrato(al.sala, al.genero);
        totales[est] = (totales[est] || 0) + 1;
        clavesSet[est] = true;
      }
    }

    var aporteUnidad = [];
    for (var ui = 0; ui < unidades.length; ui++) {
      var un = unidades[ui];
      var ap = { total: un.miembros.length };
      for (var mi = 0; mi < un.miembros.length; mi++) {
        var a = alumnos[un.miembros[mi]];
        if (a.genero === 'M') ap['gen:M'] = (ap['gen:M'] || 0) + 1;
        if (a.genero === 'F') ap['gen:F'] = (ap['gen:F'] || 0) + 1;
        if (tienePpi && a.ppi) ap.ppi = (ap.ppi || 0) + 1;
        if (a.sala && a.genero) {
          var ce = claveEstrato(a.sala, a.genero);
          ap[ce] = (ap[ce] || 0) + 1;
        }
      }
      aporteUnidad.push(ap);
    }

    return {
      claves: Object.keys(clavesSet),
      totales: totales,
      aporteUnidad: aporteUnidad
    };
  }

  /**
   * Calcula cotas [lo, hi] por categoría para K grupos y nivel de relajación 0..3.
   * Nivel 0: todo estricto [floor(n/K), ceil(n/K)]
   * Nivel 1: relaja est:* en +-1
   * Nivel 2: + relaja ppi en +-1
   * Nivel 3: + relaja gen:* en +-1
   * `total` nunca se relaja.
   */
  function calcularCotas(modelo, K, nivel) {
    var niv = Math.max(0, Math.min(3, Number(nivel || 0)));
    var cotas = {};
    var claves = modelo.clavesCategorias;

    for (var i = 0; i < claves.length; i++) {
      var c = claves[i];
      var n = modelo.conteosTotales[c] || 0;
      var lo = Math.floor(n / K);
      var hi = Math.ceil(n / K);

      var relajar = false;
      if (c.indexOf('est:') === 0 && niv >= 1) relajar = true;
      else if (c === 'ppi' && niv >= 2) relajar = true;
      else if (c.indexOf('gen:') === 0 && niv >= 3) relajar = true;

      if (relajar) {
        lo = Math.max(0, lo - 1);
        hi = Math.min(n, hi + 1);
      }
      cotas[c] = [lo, hi];
    }
    return cotas;
  }

  /**
   * Resume estadísticas de la nómina para mostrar antes de iniciar el sorteo.
   */
  function resumirModelo(modelo) {
    var porSala = {};
    for (var si = 0; si < modelo.salas.length; si++) {
      porSala[modelo.salas[si]] = { sala: modelo.salas[si], M: 0, F: 0, ppi: 0, total: 0 };
    }
    var ppiTotal = 0;
    var fijosTotal = 0;

    for (var i = 0; i < modelo.alumnos.length; i++) {
      var al = modelo.alumnos[i];
      var s = porSala[al.sala];
      if (s) {
        if (al.genero === 'M') s.M += 1;
        else if (al.genero === 'F') s.F += 1;
        if (al.ppi) s.ppi += 1;
        s.total += 1;
      }
      if (al.ppi) ppiTotal += 1;
      if (al.fijo !== null) fijosTotal += 1;
    }

    return {
      totalAlumnos: modelo.alumnos.length,
      totalNinos: modelo.conteosTotales['gen:M'] || 0,
      totalNinas: modelo.conteosTotales['gen:F'] || 0,
      totalPpi: ppiTotal,
      totalFijos: fijosTotal,
      totalJuntos: modelo.juntos.length,
      totalSeparados: modelo.separados.length,
      salas: modelo.salas.map(function (nom) { return porSala[nom]; })
    };
  }

  Sorteo.modelo = {
    quitarTildes: quitarTildes,
    normalizarTexto: normalizarTexto,
    normalizarEncabezado: normalizarEncabezado,
    normalizarGenero: normalizarGenero,
    normalizarBooleano: normalizarBooleano,
    claveEstrato: claveEstrato,
    construirModelo: construirModelo,
    calcularCotas: calcularCotas,
    resumirModelo: resumirModelo
  };
})(window);
