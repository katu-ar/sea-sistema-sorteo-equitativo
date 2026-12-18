(function (global) {
  'use strict';

  var Sorteo = global.Sorteo = global.Sorteo || {};

  function fechaHoyIso() {
    var d = new Date();
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function nombreHojaSeguro(nombre) {
    return String(nombre || 'Grupo')
      .replace(/[\\/?*[\]:]/g, '_')
      .slice(0, 31);
  }

  function guardarWorkbook(wb, nombreArchivo) {
    if (Sorteo.tauriBridge && Sorteo.tauriBridge.esTauri()) {
      var out = global.XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      return Sorteo.tauriBridge.guardarArchivo(
        nombreArchivo,
        'Libro de Excel',
        'xlsx',
        new Uint8Array(out)
      );
    }
    global.XLSX.writeFile(wb, nombreArchivo);
    return true;
  }

  function descargarPlantilla() {
    if (!global.XLSX) {
      throw new Error('No se encontró la librería SheetJS (XLSX).');
    }

    var filasAlumnos = [
      { sala_origen: 'Sala Naranja', apellido_nombre: 'Gómez, Mateo', genero: 'M' },
      { sala_origen: 'Sala Naranja', apellido_nombre: 'Pérez, Sofía', genero: 'F' },
      { sala_origen: 'Sala Celeste', apellido_nombre: 'Rodríguez, Lucas', genero: 'M' },
      { sala_origen: 'Sala Amarilla', apellido_nombre: 'Rodríguez, Valentina', genero: 'F' }
    ];

    var instrucciones = [
      { hoja: 'alumnos', campo: 'sala_origen', descripcion: 'Nombre de la sala o listado de origen (ej. Sala Naranja). Para alumnos nuevos sin sala anterior, escribir "Ingresante".' },
      { hoja: 'alumnos', campo: 'apellido_nombre', descripcion: 'Apellido y nombre único del alumno o alumna.' },
      { hoja: 'alumnos', campo: 'genero', descripcion: 'Valores válidos: M / NIÑO / VARON o F / NIÑA / MUJER.' },
      { hoja: 'Aplicación web', campo: 'Restricciones pedagógicas', descripcion: 'Hermanos (juntos/separados), PPI, pares incompatibles y pre-asignaciones fijas se cargan directamente en la Etapa 2 de la aplicación.' }
    ];

    var wb = global.XLSX.utils.book_new();
    global.XLSX.utils.book_append_sheet(wb, global.XLSX.utils.json_to_sheet(filasAlumnos), 'alumnos');
    global.XLSX.utils.book_append_sheet(wb, global.XLSX.utils.json_to_sheet(instrucciones), 'instrucciones');
    guardarWorkbook(wb, 'plantilla_sorteo.xlsx');
  }

  function buscarHoja(wb, nombresCandidatos) {
    var mapa = {};
    for (var i = 0; i < wb.SheetNames.length; i++) {
      var nom = wb.SheetNames[i];
      mapa[Sorteo.modelo.normalizarEncabezado(nom)] = nom;
    }
    for (var j = 0; j < nombresCandidatos.length; j++) {
      var clave = Sorteo.modelo.normalizarEncabezado(nombresCandidatos[j]);
      if (mapa[clave]) {
        return wb.Sheets[mapa[clave]];
      }
    }
    return null;
  }

  function leerArchivo(file) {
    return new Promise(function (resolve, reject) {
      if (!global.XLSX) {
        reject(new Error('No se encontró la librería SheetJS (XLSX).'));
        return;
      }
      var reader = new FileReader();
      reader.onload = function (ev) {
        try {
          var data = new Uint8Array(ev.target.result);
          var wb = global.XLSX.read(data, { type: 'array' });
          var hojaAlumnos = buscarHoja(wb, ['alumnos', 'listado', 'estudiantes']) || wb.Sheets[wb.SheetNames[0]];
          var hojaVinculos = buscarHoja(wb, ['vinculos', 'vínculos', 'restricciones']);

          var filasAlumnos = (hojaAlumnos ? global.XLSX.utils.sheet_to_json(hojaAlumnos, { defval: '' }) : []).map(function (f) {
            var copia = {};
            var ks = Object.keys(f);
            for (var ki = 0; ki < ks.length; ki++) {
              copia[ks[ki]] = f[ks[ki]];
            }
            if (copia.ppi === undefined) copia.ppi = '';
            if (copia.grupo_fijo === undefined && copia.fijo === undefined) copia.grupo_fijo = '';
            return copia;
          });
          var filasVinculos = hojaVinculos ? global.XLSX.utils.sheet_to_json(hojaVinculos, { defval: '' }) : [];
          resolve({
            filasAlumnos: filasAlumnos,
            filasVinculos: filasVinculos,
            nombreArchivo: file.name || 'nomina.xlsx'
          });
        } catch (err) {
          reject(new Error('No se pudo leer el archivo Excel: ' + (err && err.message ? err.message : String(err))));
        }
      };
      reader.onerror = function () {
        reject(new Error('Error al leer el archivo seleccionado.'));
      };
      reader.readAsArrayBuffer(file);
    });
  }

  function exportarResultados(sesion) {
    if (!global.XLSX) {
      throw new Error('No se encontró la librería SheetJS (XLSX).');
    }
    var wb = global.XLSX.utils.book_new();
    var matriz = Sorteo.motor.matrizControl(sesion);
    var gruposAlumnos = Sorteo.motor.alumnosPorGrupo(sesion);
    var nombres = sesion.config.nombresGrupos;

    var etiquetaOrden = 'Niños primero, luego niñas';
    if (sesion.config.orden === 'ninas_primero') etiquetaOrden = 'Niñas primero, luego niños';
    else if (sesion.config.orden === 'mezclado') etiquetaOrden = 'Mezclados';

    var aoaResumen = [
      ['Acta / Resultado — SEA (Sistema Equitativo de Aulas)'],
      ['Institución', sesion.config.institucion || '-'],
      ['Título', sesion.config.titulo || '-'],
      ['Fecha', fechaHoyIso()],
      ['Modalidad', sesion.config.modalidad === 'uno_a_uno' ? 'Acto en vivo (1 a 1)' : 'Lote (Secretaría)'],
      ['Orden de sorteo', etiquetaOrden],
      ['Actuación', sesion.config.semilla],
      ['Nivel de relajación', String(sesion.nivelRelajacion)],
      []
    ];

    if (sesion.advertencias && sesion.advertencias.length > 0) {
      aoaResumen.push(['Advertencias']);
      for (var ai = 0; ai < sesion.advertencias.length; ai++) {
        aoaResumen.push([sesion.advertencias[ai]]);
      }
      aoaResumen.push([]);
    }

    var encMatriz = ['Sala de origen', 'Género'].concat(nombres).concat(['Total']);
    aoaResumen.push(['Matriz de Control (Sala × Género × Grupo)']);
    aoaResumen.push(encMatriz);
    for (var fi = 0; fi < matriz.filas.length; fi++) {
      var f = matriz.filas[fi];
      aoaResumen.push([f.sala, f.etiquetaGenero].concat(f.porGrupo).concat([f.total]));
    }
    aoaResumen.push([]);
    aoaResumen.push(['Totales por Grupo', 'Niños (M)', 'Niñas (F)', 'PPI', 'Total']);
    for (var gi = 0; gi < matriz.resumenGrupos.length; gi++) {
      var rg = matriz.resumenGrupos[gi];
      aoaResumen.push([rg.nombre, rg.ninos, rg.ninas, rg.ppi, rg.total]);
    }

    global.XLSX.utils.book_append_sheet(wb, global.XLSX.utils.aoa_to_sheet(aoaResumen), 'resumen');

    var usados = { resumen: true, registro_sorteo: true };
    for (var k = 0; k < gruposAlumnos.length; k++) {
      var filasG = gruposAlumnos[k].map(function (al, idx) {
        return {
          n: idx + 1,
          apellido_nombre: al.nombre,
          sala_origen: al.sala,
          genero: al.genero === 'M' ? 'Niño' : 'Niña',
          ppi: al.ppi ? 'SI' : ''
        };
      });
      var baseNom = nombreHojaSeguro(nombres[k]);
      var nomHoja = baseNom;
      var suf = 2;
      while (usados[nomHoja.toLowerCase()]) {
        nomHoja = nombreHojaSeguro(baseNom.slice(0, 27) + '_' + suf);
        suf += 1;
      }
      usados[nomHoja.toLowerCase()] = true;
      global.XLSX.utils.book_append_sheet(wb, global.XLSX.utils.json_to_sheet(filasG), nomHoja);
    }

    var filasLog = sesion.log.map(function (item) {
      var nomAlumnos = item.miembros.map(function (id) {
        return sesion.modelo.alumnos[id].nombre;
      }).join(' + ');
      var opcionesTxt = (item.opciones || []).map(function (op) {
        return nombres[op.grupo] + ' (' + op.bolillas + ')';
      }).join(', ');
      return {
        orden: item.orden,
        tipo: item.tipo,
        alumnos: nomAlumnos,
        grupo_asignado: nombres[item.grupo],
        urna_disponible: opcionesTxt
      };
    });
    global.XLSX.utils.book_append_sheet(wb, global.XLSX.utils.json_to_sheet(filasLog), 'registro_sorteo');

    guardarWorkbook(wb, 'resultado_sorteo_' + fechaHoyIso() + '.xlsx');
  }

  Sorteo.excelIo = {
    descargarPlantilla: descargarPlantilla,
    leerArchivo: leerArchivo,
    exportarResultados: exportarResultados
  };
})(window);
