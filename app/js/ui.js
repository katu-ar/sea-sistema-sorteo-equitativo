(function (global) {
  'use strict';

  var STORAGE_KEY = 'katu_sorteo_equitativo_sesion_v1';

  var appEstado = {
    filasAlumnos: null,
    vinculosUI: [],
    fijosMotivos: {},
    ppiMotivos: {},
    seleccionNombres: [],
    nombreArchivo: '',
    modelo: null,
    sesion: null,
    animando: false,
    esperandoSiguiente: false,
    ultimaEntrada: null
  };

  function $(id) {
    return document.getElementById(id);
  }

  function escapeHtml(txt) {
    return String(txt == null ? '' : txt)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function mostrarPaso(paso) {
    for (var i = 1; i <= 4; i++) {
      var sec = $('sec_paso_' + i);
      if (sec) {
        sec.classList.toggle('oculto', i !== paso);
      }
    }
    var pills = document.querySelectorAll('#pasos_indicador .paso-pill');
    for (var p = 0; p < pills.length; p++) {
      var num = Number(pills[p].getAttribute('data-paso'));
      pills[p].classList.toggle('activo', num === paso);
    }
  }

  function obtenerNombresGruposUI() {
    var inputs = document.querySelectorAll('#contenedor_nombres_grupos input');
    var nombres = [];
    for (var i = 0; i < inputs.length; i++) {
      var val = inputs[i].value.trim();
      nombres.push(val || ('Grupo ' + String.fromCharCode(65 + i)));
    }
    return nombres;
  }

  function renderizarInputsGrupos(k, nombresPrevios) {
    var cont = $('contenedor_nombres_grupos');
    cont.innerHTML = '';
    for (var i = 0; i < k; i++) {
      var inp = document.createElement('input');
      inp.type = 'text';
      inp.value = (nombresPrevios && nombresPrevios[i]) ? nombresPrevios[i] : ('Grupo ' + String.fromCharCode(65 + i));
      inp.placeholder = 'Grupo ' + String.fromCharCode(65 + i);
      inp.addEventListener('input', function () {
        reconstruirYMostrarCotas();
      });
      cont.appendChild(inp);
    }
  }

  function mostrarListaAlerta(el, titulo, lista) {
    if (!lista || lista.length === 0) {
      el.classList.add('oculto');
      el.innerHTML = '';
      return;
    }
    var html = '<strong>' + escapeHtml(titulo) + '</strong><ul>';
    for (var i = 0; i < lista.length; i++) {
      html += '<li>' + escapeHtml(lista[i]) + '</li>';
    }
    html += '</ul>';
    el.innerHTML = html;
    el.classList.remove('oculto');
  }

  function vinculosUIAFilas() {
    return (appEstado.vinculosUI || []).map(function (v) {
      var obj = { tipo: v.tipo, motivo: v.motivo || '' };
      for (var i = 0; i < v.alumnos.length; i++) {
        obj['alumno_' + (i + 1)] = v.alumnos[i];
      }
      return obj;
    });
  }

  function normalizarVinculosDesdeExcel(filasVinculos) {
    var salida = [];
    var lista = Array.isArray(filasVinculos) ? filasVinculos : [];
    for (var i = 0; i < lista.length; i++) {
      var raw = lista[i] || {};
      var tipo = global.Sorteo.modelo.normalizarTexto(raw.tipo || '').toUpperCase();
      if (tipo !== 'JUNTOS' && tipo !== 'SEPARADOS') continue;
      var motivo = String(raw.motivo || '').trim();
      var alumnos = [];
      var ks = Object.keys(raw).filter(function (k) {
        return /^alumno(_\d+)?$/i.test(k);
      }).sort();
      for (var j = 0; j < ks.length; j++) {
        var nom = String(raw[ks[j]] || '').trim();
        if (nom) alumnos.push(nom);
      }
      if (alumnos.length >= 2) {
        salida.push({
          id: i + 1,
          tipo: tipo,
          motivo: motivo,
          alumnos: alumnos
        });
      }
    }
    return salida;
  }

  function reconstruirModeloConGrupos(nombresGrupos) {
    if (!appEstado.filasAlumnos) return null;
    appEstado.modelo = global.Sorteo.modelo.construirModelo(
      appEstado.filasAlumnos,
      vinculosUIAFilas(),
      nombresGrupos
    );
    return appEstado.modelo;
  }

  function obtenerNombreFila(fila) {
    return String(fila.apellido_nombre != null ? fila.apellido_nombre : (fila.nombre || '')).trim().replace(/\s+/g, ' ');
  }

  function obtenerSalaFila(fila) {
    return String(fila.sala_origen != null ? fila.sala_origen : (fila.sala || '')).trim().replace(/\s+/g, ' ');
  }

  function obtenerModoRestriccion() {
    var checked = document.querySelector('input[name="modo_restriccion"]:checked');
    return checked ? checked.value : 'vinculo';
  }

  function renderizarResumenNomina() {
    var modelo = appEstado.modelo;
    if (!modelo) return;

    mostrarListaAlerta($('panel_errores'), 'Errores en la nómina:', modelo.errores);
    mostrarListaAlerta($('panel_advertencias'), 'Advertencias:', modelo.advertencias);

    var res = global.Sorteo.modelo.resumirModelo(modelo);
    var kpis = [
      { v: res.totalAlumnos, l: 'Alumnos' },
      { v: res.totalNinos, l: 'Niños (M)' },
      { v: res.totalNinas, l: 'Niñas (F)' },
      { v: res.salas.length, l: 'Salas' }
    ];
    $('kpis_nomina').innerHTML = kpis.map(function (k) {
      return '<div class="kpi-card"><div class="kpi-valor">' + k.v + '</div><div class="kpi-etiqueta">' + escapeHtml(k.l) + '</div></div>';
    }).join('');

    var tbody = $('tabla_resumen_salas').querySelector('tbody');
    tbody.innerHTML = res.salas.map(function (s) {
      return '<tr><td>' + escapeHtml(s.sala) + '</td><td>' + s.M + '</td><td>' + s.F + '</td><td><strong>' + s.total + '</strong></td></tr>';
    }).join('');

    $('panel_resumen_nomina').classList.remove('oculto');
    $('btn_ir_paso_2').disabled = modelo.errores.length > 0;
  }

  function sincronizarRefAlumno(nombreViejo, nombreNuevo) {
    if (!nombreViejo || nombreViejo === nombreNuevo) return;
    var normViejo = global.Sorteo.modelo.normalizarTexto(nombreViejo);
    var normNuevo = nombreNuevo ? global.Sorteo.modelo.normalizarTexto(nombreNuevo) : '';

    if (appEstado.fijosMotivos[normViejo] !== undefined) {
      if (normNuevo) appEstado.fijosMotivos[normNuevo] = appEstado.fijosMotivos[normViejo];
      delete appEstado.fijosMotivos[normViejo];
    }
    if (appEstado.ppiMotivos[normViejo] !== undefined) {
      if (normNuevo) appEstado.ppiMotivos[normNuevo] = appEstado.ppiMotivos[normViejo];
      delete appEstado.ppiMotivos[normViejo];
    }

    var nuevosVinculos = [];
    for (var vi = 0; vi < appEstado.vinculosUI.length; vi++) {
      var v = appEstado.vinculosUI[vi];
      var alList = [];
      for (var ai = 0; ai < v.alumnos.length; ai++) {
        if (v.alumnos[ai] === nombreViejo) {
          if (nombreNuevo) alList.push(nombreNuevo);
        } else {
          alList.push(v.alumnos[ai]);
        }
      }
      if (alList.length >= 2) {
        v.alumnos = alList;
        nuevosVinculos.push(v);
      }
    }
    appEstado.vinculosUI = nuevosVinculos;
  }

  function refrescarNominaTrasEdicion(ajustarK) {
    if (!appEstado.filasAlumnos) appEstado.filasAlumnos = [];
    if (appEstado.filasAlumnos.length === 0) {
      appEstado.modelo = null;
      $('panel_errores').classList.add('oculto');
      $('panel_advertencias').classList.add('oculto');
      $('panel_resumen_nomina').classList.add('oculto');
      $('panel_cotas_est1').classList.add('oculto');
      $('btn_ir_paso_2').disabled = true;
      return;
    }
    if (ajustarK) {
      var salasTmp = {};
      var cantSalas = 0;
      for (var i = 0; i < appEstado.filasAlumnos.length; i++) {
        var s = obtenerSalaFila(appEstado.filasAlumnos[i]).toLowerCase();
        if (s && !salasTmp[s]) {
          salasTmp[s] = true;
          cantSalas += 1;
        }
      }
      var kDef = Math.max(2, cantSalas || 3);
      $('inp_k').value = String(kDef);
      renderizarInputsGrupos(kDef, obtenerNombresGruposUI());
    }
    reconstruirModeloConGrupos(obtenerNombresGruposUI());
    renderizarResumenNomina();
    reconstruirYMostrarCotas();
  }

  function renderizarEditorNomina() {
    var tbody = $('tabla_editar_nomina').querySelector('tbody');
    var filas = appEstado.filasAlumnos || [];

    if (filas.length === 0) {
      tbody.innerHTML = '<tr><td colspan="4" class="texto-suave">Todavía no hay alumnos. Agregá el primero arriba o cargá un Excel.</td></tr>';
      return;
    }

    tbody.innerHTML = filas.map(function (f, idx) {
      var sala = obtenerSalaFila(f);
      var nom = obtenerNombreFila(f);
      var gen = global.Sorteo.modelo.normalizarGenero(f.genero) || 'M';
      return '<tr>' +
        '<td><input class="input-tabla" type="text" data-ed-sala="' + idx + '" value="' + escapeHtml(sala) + '"></td>' +
        '<td><input class="input-tabla" type="text" data-ed-nom="' + idx + '" value="' + escapeHtml(nom) + '"></td>' +
        '<td><select class="input-tabla" data-ed-gen="' + idx + '">' +
          '<option value="M"' + (gen === 'M' ? ' selected' : '') + '>Niño (M)</option>' +
          '<option value="F"' + (gen === 'F' ? ' selected' : '') + '>Niña (F)</option>' +
        '</select></td>' +
        '<td><button class="btn btn-peligro-suave btn-mini" type="button" data-ed-del="' + idx + '">Quitar</button></td>' +
        '</tr>';
    }).join('');

    var inpsSala = tbody.querySelectorAll('input[data-ed-sala]');
    for (var is = 0; is < inpsSala.length; is++) {
      inpsSala[is].addEventListener('change', function () {
        var idx = Number(this.getAttribute('data-ed-sala'));
        appEstado.filasAlumnos[idx].sala_origen = this.value.trim();
        refrescarNominaTrasEdicion(false);
      });
    }

    var inpsNom = tbody.querySelectorAll('input[data-ed-nom]');
    for (var ino = 0; ino < inpsNom.length; ino++) {
      inpsNom[ino].addEventListener('change', function () {
        var idx = Number(this.getAttribute('data-ed-nom'));
        var viejo = obtenerNombreFila(appEstado.filasAlumnos[idx]);
        var nuevo = this.value.trim().replace(/\s+/g, ' ');
        appEstado.filasAlumnos[idx].apellido_nombre = nuevo;
        sincronizarRefAlumno(viejo, nuevo);
        refrescarNominaTrasEdicion(false);
      });
    }

    var selsGen = tbody.querySelectorAll('select[data-ed-gen]');
    for (var ig = 0; ig < selsGen.length; ig++) {
      selsGen[ig].addEventListener('change', function () {
        var idx = Number(this.getAttribute('data-ed-gen'));
        appEstado.filasAlumnos[idx].genero = this.value;
        refrescarNominaTrasEdicion(false);
      });
    }

    var btnsDel = tbody.querySelectorAll('button[data-ed-del]');
    for (var id = 0; id < btnsDel.length; id++) {
      btnsDel[id].addEventListener('click', function () {
        var idx = Number(this.getAttribute('data-ed-del'));
        var viejo = obtenerNombreFila(appEstado.filasAlumnos[idx]);
        appEstado.filasAlumnos.splice(idx, 1);
        sincronizarRefAlumno(viejo, '');
        renderizarEditorNomina();
        refrescarNominaTrasEdicion(false);
      });
    }
  }

  // --- ETAPA 2: Restricciones ---

  function actualizarEstadoBotonAsignar() {
    var modo = obtenerModoRestriccion();
    var cant = appEstado.seleccionNombres.length;
    var minimo = modo === 'vinculo' ? 2 : 1;
    $('btn_asignar_restriccion').disabled = cant < minimo;
  }

  function actualizarPanelesModoRestriccion() {
    var modo = obtenerModoRestriccion();
    $('panel_modo_vinculo').classList.toggle('oculto', modo !== 'vinculo');
    $('panel_modo_fijo').classList.toggle('oculto', modo !== 'pre_asignacion');
    $('panel_modo_ppi').classList.toggle('oculto', modo !== 'ppi');
    $('panel_error_vinculo').classList.add('oculto');
    actualizarEstadoBotonAsignar();
  }

  function renderizarChipsSeleccion() {
    var cont = $('chips_seleccion');
    var sel = appEstado.seleccionNombres;
    $('cnt_seleccionados').textContent = String(sel.length);
    actualizarEstadoBotonAsignar();

    if (sel.length === 0) {
      cont.innerHTML = '<span class="texto-suave">Marcá alumnos en la lista</span>';
      return;
    }

    cont.innerHTML = sel.map(function (nom, idx) {
      return '<span class="chip">' + escapeHtml(nom) +
        ' <button type="button" data-quitar-sel="' + idx + '" title="Quitar">×</button></span>';
    }).join('');

    var btns = cont.querySelectorAll('button[data-quitar-sel]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].addEventListener('click', function () {
        var idx = Number(this.getAttribute('data-quitar-sel'));
        appEstado.seleccionNombres.splice(idx, 1);
        renderizarNominaRestricciones();
        renderizarChipsSeleccion();
      });
    }
  }

  function renderizarNominaRestricciones() {
    var tbody = $('tabla_nomina_restricciones').querySelector('tbody');
    var filas = appEstado.filasAlumnos || [];
    var filtro = global.Sorteo.modelo.normalizarTexto($('inp_buscar_alumno').value || '');
    var html = '';

    for (var i = 0; i < filas.length; i++) {
      var f = filas[i];
      var nom = obtenerNombreFila(f);
      var sala = obtenerSalaFila(f);
      if (!nom) continue;
      if (filtro) {
        var textoBusq = global.Sorteo.modelo.normalizarTexto(nom + ' ' + sala);
        if (textoBusq.indexOf(filtro) === -1) continue;
      }

      var gen = global.Sorteo.modelo.normalizarGenero(f.genero);
      var estaSel = appEstado.seleccionNombres.indexOf(nom) !== -1;
      var badge = gen === 'M'
        ? '<span class="badge badge-m">M</span>'
        : '<span class="badge badge-f">F</span>';

      html += '<tr class="' + (estaSel ? 'fila-seleccionada' : '') + '">';
      html += '<td><input type="checkbox" data-sel-idx="' + i + '" ' + (estaSel ? 'checked' : '') + '></td>';
      html += '<td>' + escapeHtml(nom) + '</td>';
      html += '<td>' + escapeHtml(sala) + '</td>';
      html += '<td>' + badge + '</td>';
      html += '</tr>';
    }

    tbody.innerHTML = html || '<tr><td colspan="4" class="texto-suave">Sin coincidencias.</td></tr>';

    var cbsSel = tbody.querySelectorAll('input[data-sel-idx]');
    for (var s = 0; s < cbsSel.length; s++) {
      cbsSel[s].addEventListener('change', function () {
        var idx = Number(this.getAttribute('data-sel-idx'));
        var nombre = obtenerNombreFila(appEstado.filasAlumnos[idx]);
        var pos = appEstado.seleccionNombres.indexOf(nombre);
        if (this.checked && pos === -1) {
          appEstado.seleccionNombres.push(nombre);
        } else if (!this.checked && pos !== -1) {
          appEstado.seleccionNombres.splice(pos, 1);
        }
        renderizarNominaRestricciones();
        renderizarChipsSeleccion();
      });
    }
  }

  function poblarSelectorGruposFijos() {
    var selGr = $('sel_grupo_fijo');
    var grupos = obtenerNombresGruposUI();
    var prevGr = selGr.value;
    selGr.innerHTML = grupos.map(function (g) {
      return '<option value="' + escapeHtml(g) + '">' + escapeHtml(g) + '</option>';
    }).join('');
    if (prevGr && grupos.indexOf(prevGr) !== -1) selGr.value = prevGr;
  }

  function renderizarTablaRestricciones() {
    var tbody = $('tabla_restricciones_cargadas').querySelector('tbody');
    var filas = appEstado.filasAlumnos || [];
    var filasHtml = [];
    var totalRestricciones = 0;

    // 1. Vínculos JUNTOS / SEPARADOS
    var vinculos = appEstado.vinculosUI || [];
    for (var vi = 0; vi < vinculos.length; vi++) {
      var v = vinculos[vi];
      totalRestricciones += 1;
      var badgeV = v.tipo === 'JUNTOS'
        ? '<span class="badge badge-m">Vínculo: Juntos</span>'
        : '<span class="badge badge-ppi">Vínculo: Separados</span>';
      filasHtml.push(
        '<tr>' +
        '<td>' + badgeV + '</td>' +
        '<td>' + escapeHtml(v.motivo || '-') + '</td>' +
        '<td>' + escapeHtml(v.alumnos.join(' · ')) + '</td>' +
        '<td><button class="btn btn-peligro-suave btn-mini" type="button" data-del-tipo="vinculo" data-del-idx="' + vi + '">Quitar</button></td>' +
        '</tr>'
      );
    }

    // 2. Pre-asignaciones fijas
    for (var fi = 0; fi < filas.length; fi++) {
      var gf = String(filas[fi].grupo_fijo || filas[fi].fijo || '').trim();
      if (!gf) continue;
      totalRestricciones += 1;
      var nomF = obtenerNombreFila(filas[fi]);
      var normF = global.Sorteo.modelo.normalizarTexto(nomF);
      var motF = appEstado.fijosMotivos[normF] || '-';
      filasHtml.push(
        '<tr>' +
        '<td><span class="badge badge-m">Fijo → ' + escapeHtml(gf) + '</span></td>' +
        '<td>' + escapeHtml(motF) + '</td>' +
        '<td>' + escapeHtml(nomF) + '</td>' +
        '<td><button class="btn btn-peligro-suave btn-mini" type="button" data-del-tipo="fijo" data-del-idx="' + fi + '">Quitar</button></td>' +
        '</tr>'
      );
    }

    // 3. Alumnos PPI
    for (var pi = 0; pi < filas.length; pi++) {
      if (!global.Sorteo.modelo.normalizarBooleano(filas[pi].ppi)) continue;
      totalRestricciones += 1;
      var nomP = obtenerNombreFila(filas[pi]);
      var normP = global.Sorteo.modelo.normalizarTexto(nomP);
      var motP = appEstado.ppiMotivos[normP] || 'Distribución equitativa';
      filasHtml.push(
        '<tr>' +
        '<td><span class="badge badge-ppi">PPI</span></td>' +
        '<td>' + escapeHtml(motP) + '</td>' +
        '<td>' + escapeHtml(nomP) + '</td>' +
        '<td><button class="btn btn-peligro-suave btn-mini" type="button" data-del-tipo="ppi" data-del-idx="' + pi + '">Quitar</button></td>' +
        '</tr>'
      );
    }

    $('cnt_restricciones').textContent = String(totalRestricciones);
    tbody.innerHTML = filasHtml.length > 0
      ? filasHtml.join('')
      : '<tr><td colspan="4" class="texto-suave">Sin restricciones cargadas.</td></tr>';

    var btns = tbody.querySelectorAll('button[data-del-tipo]');
    for (var b = 0; b < btns.length; b++) {
      btns[b].addEventListener('click', function () {
        var tipoDel = this.getAttribute('data-del-tipo');
        var idx = Number(this.getAttribute('data-del-idx'));
        if (tipoDel === 'vinculo') {
          appEstado.vinculosUI.splice(idx, 1);
        } else if (tipoDel === 'fijo') {
          var nomDelF = global.Sorteo.modelo.normalizarTexto(obtenerNombreFila(appEstado.filasAlumnos[idx]));
          appEstado.filasAlumnos[idx].grupo_fijo = '';
          appEstado.filasAlumnos[idx].fijo = '';
          delete appEstado.fijosMotivos[nomDelF];
        } else if (tipoDel === 'ppi') {
          var nomDelP = global.Sorteo.modelo.normalizarTexto(obtenerNombreFila(appEstado.filasAlumnos[idx]));
          appEstado.filasAlumnos[idx].ppi = '';
          delete appEstado.ppiMotivos[nomDelP];
        }
        renderizarTablaRestricciones();
        reconstruirYMostrarCotas();
      });
    }
  }

  function reconstruirYMostrarCotas() {
    if (!appEstado.filasAlumnos) return;
    var nombres = obtenerNombresGruposUI();
    var modelo = reconstruirModeloConGrupos(nombres);
    var panelEst1 = $('panel_cotas_est1');
    var panelEst2 = $('panel_cotas_objetivo');

    if (modelo.errores.length > 0) {
      mostrarListaAlerta($('panel_error_config'), 'Revisar restricciones:', modelo.errores);
      $('btn_iniciar_sorteo').disabled = true;
      panelEst2.innerHTML = '';
      if (panelEst1) panelEst1.classList.add('oculto');
      return;
    }

    $('panel_error_config').classList.add('oculto');
    $('btn_iniciar_sorteo').disabled = false;

    var K = nombres.length;
    var cotas = global.Sorteo.modelo.calcularCotas(modelo, K, 0);
    var partes = [
      '<strong>Objetivo por grupo:</strong>',
      'Total ' + cotas.total[0] + '–' + cotas.total[1],
      'Niños ' + cotas['gen:M'][0] + '–' + cotas['gen:M'][1],
      'Niñas ' + cotas['gen:F'][0] + '–' + cotas['gen:F'][1]
    ];
    if (cotas.ppi) {
      partes.push('PPI ' + cotas.ppi[0] + '–' + cotas.ppi[1]);
    }
    var htmlCotas = '<div>' + partes.join(' &nbsp;·&nbsp; ') + '</div>';
    panelEst2.innerHTML = htmlCotas;
    if (panelEst1) {
      panelEst1.innerHTML = htmlCotas;
      panelEst1.classList.remove('oculto');
    }
  }

  function guardarSesionLocal() {
    if (!appEstado.sesion || !appEstado.filasAlumnos) return;
    try {
      var payload = {
        filasAlumnos: appEstado.filasAlumnos,
        filasVinculos: vinculosUIAFilas(),
        fijosMotivos: appEstado.fijosMotivos,
        ppiMotivos: appEstado.ppiMotivos,
        nombreArchivo: appEstado.nombreArchivo,
        esperandoSiguiente: appEstado.esperandoSiguiente,
        ultimaEntrada: appEstado.ultimaEntrada,
        sesion: JSON.parse(global.Sorteo.motor.serializar(appEstado.sesion))
      };
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (_err) {
      // Ignorar si localStorage no está disponible
    }
  }

  function limpiarSesionLocal() {
    try {
      global.localStorage.removeItem(STORAGE_KEY);
    } catch (_err) {
      // Ignorar
    }
    $('banner_retomar').classList.add('oculto');
  }

  function renderizarTablero(contenedorEl, sesion, opciones) {
    var mostrarPpi = !opciones || opciones.mostrarBadgePpi !== false;
    var matriz = global.Sorteo.motor.matrizControl(sesion);
    var gruposAlumnos = global.Sorteo.motor.alumnosPorGrupo(sesion);
    var html = '';

    for (var k = 0; k < gruposAlumnos.length; k++) {
      var rg = matriz.resumenGrupos[k];
      html += '<div class="columna-grupo">';
      html += '<div class="columna-grupo-cab">';
      html += '<h4>' + escapeHtml(rg.nombre) + ' (' + rg.total + ')</h4>';
      html += '<div class="contadores-grupo">Niños: ' + rg.ninos + ' · Niñas: ' + rg.ninas +
        (mostrarPpi && rg.ppi ? ' · PPI: ' + rg.ppi : '') + '</div>';
      html += '</div><ul class="lista-grupo">';
      for (var i = 0; i < gruposAlumnos[k].length; i++) {
        var al = gruposAlumnos[k][i];
        var badgeGen = al.genero === 'M'
          ? '<span class="badge badge-m">M</span>'
          : '<span class="badge badge-f">F</span>';
        var badgePpi = (mostrarPpi && al.ppi) ? ' <span class="badge badge-ppi">PPI</span>' : '';
        html += '<li><span>' + escapeHtml(al.nombre) + ' <small class="texto-suave">(' + escapeHtml(al.sala) + ')</small></span><span>' + badgeGen + badgePpi + '</span></li>';
      }
      html += '</ul></div>';
    }
    contenedorEl.innerHTML = html;
  }

  function formatearUnidad(sesion, u) {
    var miembros = sesion.modelo.unidades[u].miembros;
    return miembros.map(function (id) {
      return sesion.modelo.alumnos[id].nombre;
    }).join(' + ');
  }

  function formatearDetalleUnidad(sesion, u) {
    var miembros = sesion.modelo.unidades[u].miembros;
    return miembros.map(function (id) {
      var al = sesion.modelo.alumnos[id];
      return al.sala + ' · ' + (al.genero === 'M' ? 'Niño' : 'Niña');
    }).join(' | ');
  }

  function limpiarVisoresSorteo() {
    $('visor_unidad').textContent = '—';
    $('visor_grupo').textContent = '—';
    $('detalle_unidad').textContent = 'Presioná "Sortear alumno"';
    $('detalle_bolillas').textContent = 'Esperando alumno';
  }

  function renderizarVistaSorteo() {
    var sesion = appEstado.sesion;
    if (!sesion) return;

    var totalAl = sesion.modelo.alumnos.length;
    var asignados = 0;
    for (var u = 0; u < sesion.estado.asign.length; u++) {
      if (sesion.estado.asign[u] !== -1) {
        asignados += sesion.modelo.unidades[u].miembros.length;
      }
    }
    $('progreso_sorteo').textContent = asignados + ' de ' + totalAl + ' asignados';
    mostrarListaAlerta($('panel_adv_sorteo'), 'Avisos del motor:', sesion.advertencias);

    var esUnoAUno = sesion.config.modalidad === 'uno_a_uno';
    $('panel_uno_a_uno').classList.toggle('oculto', !esUnoAUno);
    $('panel_lote').classList.toggle('oculto', esUnoAUno);
    $('lbl_semilla_lote').textContent = sesion.config.semilla;

    if (esUnoAUno) {
      var wrapSig = $('wrap_siguiente_asignacion');
      var btnSig = $('btn_siguiente_asignacion');

      if (appEstado.esperandoSiguiente && appEstado.ultimaEntrada) {
        var nomAl = appEstado.ultimaEntrada.miembros.map(function (id) {
          return sesion.modelo.alumnos[id].nombre;
        }).join(' + ');
        var detAl = appEstado.ultimaEntrada.miembros.map(function (id) {
          var al = sesion.modelo.alumnos[id];
          return al.sala + ' · ' + (al.genero === 'M' ? 'Niño' : 'Niña');
        }).join(' | ');
        $('visor_unidad').textContent = nomAl;
        $('detalle_unidad').textContent = detAl;
        $('visor_grupo').textContent = sesion.config.nombresGrupos[appEstado.ultimaEntrada.grupo];
        $('detalle_bolillas').textContent = 'Asignación confirmada';
        $('btn_sortear_alumno').disabled = true;
        $('btn_sortear_grupo').disabled = true;
        btnSig.textContent = sesion.finalizado ? 'Ver resultados finales' : 'Siguiente asignación';
        wrapSig.classList.remove('oculto');
      } else if (sesion.unidadActual !== null) {
        $('visor_unidad').textContent = formatearUnidad(sesion, sesion.unidadActual);
        $('detalle_unidad').textContent = formatearDetalleUnidad(sesion, sesion.unidadActual);
        var ops = sesion.opcionesActuales || [];
        $('detalle_bolillas').textContent = 'Bolillas: ' + ops.map(function (o) {
          return sesion.config.nombresGrupos[o.grupo] + ' (' + o.bolillas + ')';
        }).join(' · ');
        $('btn_sortear_alumno').disabled = true;
        $('btn_sortear_grupo').disabled = false;
        wrapSig.classList.add('oculto');
      } else {
        $('btn_sortear_alumno').disabled = sesion.finalizado;
        $('btn_sortear_grupo').disabled = true;
        wrapSig.classList.add('oculto');
      }
    }

    renderizarTablero($('tablero_grupos'), sesion, { mostrarBadgePpi: true });
  }

  function renderizarResultados() {
    var sesion = appEstado.sesion;
    if (!sesion) return;

    $('subtitulo_resultados').textContent =
      (sesion.config.institucion ? sesion.config.institucion + ' · ' : '') +
      'Actuación: ' + sesion.config.semilla + ' · Nivel: ' + sesion.nivelRelajacion;
    mostrarListaAlerta($('panel_adv_resultados'), 'Observaciones:', sesion.advertencias);

    var matriz = global.Sorteo.motor.matrizControl(sesion);
    var nombres = sesion.config.nombresGrupos;
    var thead = $('tabla_matriz_control').querySelector('thead');
    var tbody = $('tabla_matriz_control').querySelector('tbody');

    thead.innerHTML = '<tr><th>Sala origen</th><th>Género</th>' +
      nombres.map(function (n) { return '<th>' + escapeHtml(n) + '</th>'; }).join('') +
      '<th>Total</th></tr>';

    var bodyHtml = matriz.filas.map(function (f) {
      return '<tr><td>' + escapeHtml(f.sala) + '</td><td>' + escapeHtml(f.etiquetaGenero) + '</td>' +
        f.porGrupo.map(function (v) { return '<td>' + v + '</td>'; }).join('') +
        '<td><strong>' + f.total + '</strong></td></tr>';
    }).join('');

    bodyHtml += '<tr><th colspan="2">Totales (M / F)</th>' +
      matriz.resumenGrupos.map(function (rg) {
        return '<th>' + rg.total + ' (' + rg.ninos + 'M / ' + rg.ninas + 'F)</th>';
      }).join('') +
      '<th>' + sesion.modelo.alumnos.length + '</th></tr>';
    tbody.innerHTML = bodyHtml;

    // En Etapa 4 no destacar quiénes fueron PPI al listarlos
    renderizarTablero($('resultados_grupos'), sesion, { mostrarBadgePpi: false });
    mostrarPaso(4);
  }

  function animarRuleta(el, candidatos, textoFinal, duracionMs, cb) {
    appEstado.animando = true;
    el.classList.add('girando');
    var inicio = Date.now();
    var timer = global.setInterval(function () {
      var elegido = candidatos[Math.floor(Math.random() * candidatos.length)] || textoFinal;
      el.textContent = elegido;
      if (Date.now() - inicio >= duracionMs) {
        global.clearInterval(timer);
        el.classList.remove('girando');
        el.textContent = textoFinal;
        appEstado.animando = false;
        cb();
      }
    }, 80);
  }

  function inicializarEventos() {
    $('btn_plantilla').addEventListener('click', function () {
      global.Sorteo.excelIo.descargarPlantilla();
    });

    $('input_excel').addEventListener('change', function (ev) {
      var file = ev.target.files && ev.target.files[0];
      if (!file) return;
      $('nombre_archivo').textContent = file.name;
      global.Sorteo.excelIo.leerArchivo(file).then(function (datos) {
        appEstado.filasAlumnos = datos.filasAlumnos;
        appEstado.vinculosUI = normalizarVinculosDesdeExcel(datos.filasVinculos);
        appEstado.fijosMotivos = {};
        appEstado.ppiMotivos = {};
        appEstado.seleccionNombres = [];
        appEstado.nombreArchivo = datos.nombreArchivo;

        var salasTmp = {};
        var cantSalas = 0;
        for (var i = 0; i < datos.filasAlumnos.length; i++) {
          var s = obtenerSalaFila(datos.filasAlumnos[i]).toLowerCase();
          if (s && !salasTmp[s]) {
            salasTmp[s] = true;
            cantSalas += 1;
          }
        }
        var kDef = Math.max(2, cantSalas || 3);
        $('inp_k').value = String(kDef);
        renderizarInputsGrupos(kDef);
        reconstruirModeloConGrupos(obtenerNombresGruposUI());
        renderizarResumenNomina();
        reconstruirYMostrarCotas();
        renderizarEditorNomina();
      }).catch(function (err) {
        mostrarListaAlerta($('panel_errores'), 'Error al leer el archivo:', [err.message]);
      });
    });

    $('btn_agregar_alumno_manual').addEventListener('click', function () {
      var errEl = $('panel_error_alta_manual');
      errEl.classList.add('oculto');
      var sala = $('inp_nuevo_sala').value.trim().replace(/\s+/g, ' ');
      var nombre = $('inp_nuevo_nombre').value.trim().replace(/\s+/g, ' ');
      var genero = $('sel_nuevo_genero').value;

      if (!sala || !nombre) {
        mostrarListaAlerta(errEl, 'Validación:', ['Completá Sala origen (o "Ingresante") y Apellido y Nombre.']);
        return;
      }

      if (!appEstado.filasAlumnos) appEstado.filasAlumnos = [];
      appEstado.filasAlumnos.push({
        sala_origen: sala,
        apellido_nombre: nombre,
        genero: genero,
        ppi: '',
        grupo_fijo: ''
      });
      if ($('nombre_archivo').textContent === 'Sin archivo') {
        $('nombre_archivo').textContent = 'Carga manual';
      }

      $('inp_nuevo_nombre').value = '';
      $('inp_nuevo_nombre').focus();
      renderizarEditorNomina();
      refrescarNominaTrasEdicion(false);
    });

    $('inp_k').addEventListener('change', function () {
      var k = Math.max(2, Math.min(20, Number($('inp_k').value) || 3));
      $('inp_k').value = String(k);
      renderizarInputsGrupos(k, obtenerNombresGruposUI());
      reconstruirYMostrarCotas();
    });

    $('btn_nueva_semilla').addEventListener('click', function () {
      $('inp_semilla').value = global.Sorteo.prng.semillaAleatoria();
    });

    // Navegación Etapa 1 -> Etapa 2
    $('btn_ir_paso_2').addEventListener('click', function () {
      if (!$('inp_semilla').value.trim()) {
        $('inp_semilla').value = global.Sorteo.prng.semillaAleatoria();
      }
      $('inp_buscar_alumno').value = '';
      $('panel_error_vinculo').classList.add('oculto');
      $('panel_error_config').classList.add('oculto');
      renderizarNominaRestricciones();
      renderizarChipsSeleccion();
      poblarSelectorGruposFijos();
      actualizarPanelesModoRestriccion();
      renderizarTablaRestricciones();
      reconstruirYMostrarCotas();
      mostrarPaso(2);
    });

    $('btn_volver_paso_1').addEventListener('click', function () {
      mostrarPaso(1);
    });

    // Eventos Etapa 2 (Restricciones)
    $('inp_buscar_alumno').addEventListener('input', renderizarNominaRestricciones);

    $('btn_limpiar_seleccion').addEventListener('click', function () {
      appEstado.seleccionNombres = [];
      renderizarNominaRestricciones();
      renderizarChipsSeleccion();
    });

    var radiosModo = document.querySelectorAll('input[name="modo_restriccion"]');
    for (var ri = 0; ri < radiosModo.length; ri++) {
      radiosModo[ri].addEventListener('change', actualizarPanelesModoRestriccion);
    }

    $('sel_motivo_vinculo').addEventListener('change', function () {
      var esOtro = this.value === 'Otros';
      $('wrap_motivo_libre').classList.toggle('oculto', !esOtro);
      if (esOtro) {
        $('inp_motivo_libre').focus();
      } else {
        $('inp_motivo_libre').value = '';
      }
    });

    $('btn_asignar_restriccion').addEventListener('click', function () {
      var errEl = $('panel_error_vinculo');
      errEl.classList.add('oculto');
      var modo = obtenerModoRestriccion();
      var seleccionados = appEstado.seleccionNombres.slice();

      if (modo === 'vinculo') {
        if (seleccionados.length < 2) {
          mostrarListaAlerta(errEl, 'Validación:', ['Seleccioná al menos 2 alumnos para crear un vínculo.']);
          return;
        }
        var tipo = $('sel_tipo_vinculo').value;
        var motivoSel = $('sel_motivo_vinculo').value;
        var motivoFinal = motivoSel;
        if (motivoSel === 'Otros') {
          var escrito = $('inp_motivo_libre').value.trim();
          motivoFinal = escrito || 'Otros';
        }
        appEstado.vinculosUI.push({
          id: Date.now(),
          tipo: tipo,
          motivo: motivoFinal,
          alumnos: seleccionados
        });
        $('inp_motivo_libre').value = '';
        $('sel_motivo_vinculo').value = 'Hermanos';
        $('wrap_motivo_libre').classList.add('oculto');
      } else if (modo === 'pre_asignacion') {
        if (seleccionados.length < 1) {
          mostrarListaAlerta(errEl, 'Validación:', ['Seleccioná al menos 1 alumno.']);
          return;
        }
        var nomGrupo = $('sel_grupo_fijo').value;
        var motFijo = $('inp_motivo_fijo').value.trim();
        for (var fi = 0; fi < appEstado.filasAlumnos.length; fi++) {
          var nomAlF = obtenerNombreFila(appEstado.filasAlumnos[fi]);
          if (seleccionados.indexOf(nomAlF) !== -1) {
            appEstado.filasAlumnos[fi].grupo_fijo = nomGrupo;
            var normF = global.Sorteo.modelo.normalizarTexto(nomAlF);
            if (motFijo) appEstado.fijosMotivos[normF] = motFijo;
            else delete appEstado.fijosMotivos[normF];
          }
        }
        $('inp_motivo_fijo').value = '';
      } else if (modo === 'ppi') {
        if (seleccionados.length < 1) {
          mostrarListaAlerta(errEl, 'Validación:', ['Seleccioná al menos 1 alumno.']);
          return;
        }
        var motPpi = $('inp_motivo_ppi').value.trim();
        for (var pi = 0; pi < appEstado.filasAlumnos.length; pi++) {
          var nomAlP = obtenerNombreFila(appEstado.filasAlumnos[pi]);
          if (seleccionados.indexOf(nomAlP) !== -1) {
            appEstado.filasAlumnos[pi].ppi = 'SI';
            var normP = global.Sorteo.modelo.normalizarTexto(nomAlP);
            if (motPpi) appEstado.ppiMotivos[normP] = motPpi;
            else delete appEstado.ppiMotivos[normP];
          }
        }
        $('inp_motivo_ppi').value = '';
      }

      appEstado.seleccionNombres = [];
      renderizarNominaRestricciones();
      renderizarChipsSeleccion();
      renderizarTablaRestricciones();
      reconstruirYMostrarCotas();
    });

    // Etapa 2 -> Etapa 3 (Iniciar sorteo)
    $('btn_iniciar_sorteo').addEventListener('click', function () {
      try {
        var nombres = obtenerNombresGruposUI();
        var modelo = reconstruirModeloConGrupos(nombres);
        var semilla = $('inp_semilla').value.trim() || global.Sorteo.prng.semillaAleatoria();
        $('inp_semilla').value = semilla;

        appEstado.sesion = global.Sorteo.motor.crearSesion(modelo, {
          nombresGrupos: nombres,
          semilla: semilla,
          modalidad: $('sel_modalidad').value,
          orden: $('sel_orden').value,
          institucion: $('inp_institucion').value,
          titulo: $('inp_titulo').value
        });
        appEstado.esperandoSiguiente = false;
        appEstado.ultimaEntrada = null;

        guardarSesionLocal();
        if (appEstado.sesion.finalizado) {
          renderizarResultados();
        } else {
          limpiarVisoresSorteo();
          renderizarVistaSorteo();
          mostrarPaso(3);
        }
      } catch (err) {
        mostrarListaAlerta($('panel_error_config'), 'No se pudo iniciar el sorteo:', [err.message]);
      }
    });

    // Eventos Etapa 3 (Sorteo)
    $('btn_sortear_alumno').addEventListener('click', function () {
      if (appEstado.animando || appEstado.esperandoSiguiente || !appEstado.sesion) return;
      var sesion = appEstado.sesion;
      var pendientes = [];
      for (var u = 0; u < sesion.modelo.unidades.length; u++) {
        if (sesion.estado.asign[u] === -1) {
          pendientes.push(formatearUnidad(sesion, u));
        }
      }
      var elegida = global.Sorteo.motor.sortearUnidad(sesion);
      if (elegida === null) {
        renderizarResultados();
        return;
      }
      var textoFinal = formatearUnidad(sesion, elegida);
      $('visor_grupo').textContent = '—';
      $('btn_sortear_alumno').disabled = true;
      animarRuleta($('visor_unidad'), pendientes, textoFinal, 1100, function () {
        guardarSesionLocal();
        renderizarVistaSorteo();
      });
    });

    $('btn_sortear_grupo').addEventListener('click', function () {
      if (appEstado.animando || appEstado.esperandoSiguiente || !appEstado.sesion) return;
      var sesion = appEstado.sesion;
      var candidatos = (sesion.opcionesActuales || []).map(function (o) {
        return sesion.config.nombresGrupos[o.grupo];
      });
      var entrada = global.Sorteo.motor.sortearGrupo(sesion);
      var textoFinal = sesion.config.nombresGrupos[entrada.grupo];
      $('btn_sortear_grupo').disabled = true;
      animarRuleta($('visor_grupo'), candidatos, textoFinal, 900, function () {
        appEstado.esperandoSiguiente = true;
        appEstado.ultimaEntrada = entrada;
        guardarSesionLocal();
        renderizarVistaSorteo();
      });
    });

    $('btn_siguiente_asignacion').addEventListener('click', function () {
      if (!appEstado.sesion || appEstado.animando) return;
      appEstado.esperandoSiguiente = false;
      appEstado.ultimaEntrada = null;
      guardarSesionLocal();
      if (appEstado.sesion.finalizado) {
        renderizarResultados();
      } else {
        limpiarVisoresSorteo();
        renderizarVistaSorteo();
      }
    });

    $('btn_ejecutar_lote').addEventListener('click', function () {
      if (!appEstado.sesion) return;
      global.Sorteo.motor.ejecutarLote(appEstado.sesion);
      guardarSesionLocal();
      renderizarResultados();
    });

    $('btn_pantalla_completa').addEventListener('click', function () {
      var zona = $('sec_paso_3');
      if (document.fullscreenElement) {
        document.exitFullscreen();
      } else if (zona.requestFullscreen) {
        zona.requestFullscreen();
      }
    });

    // Eventos Etapa 4 (Resultados)
    $('btn_exportar_excel').addEventListener('click', function () {
      if (appEstado.sesion) global.Sorteo.excelIo.exportarResultados(appEstado.sesion);
    });

    $('btn_generar_pdf').addEventListener('click', function () {
      if (appEstado.sesion) global.Sorteo.actaPdf.generarActa(appEstado.sesion);
    });

    function reiniciarFlujo() {
      limpiarSesionLocal();
      appEstado.sesion = null;
      appEstado.esperandoSiguiente = false;
      appEstado.ultimaEntrada = null;
      mostrarPaso(1);
    }

    function pedirConfirmacion(mensaje, alConfirmar) {
      var bridge = global.Sorteo && global.Sorteo.tauriBridge;
      var promesa = bridge && typeof bridge.confirmar === 'function'
        ? bridge.confirmar(mensaje)
        : Promise.resolve(global.confirm(mensaje)).then(Boolean);

      promesa.then(function (confirmado) {
        if (confirmado) {
          alConfirmar();
        }
      });
    }

    $('btn_reiniciar_todo').addEventListener('click', function () {
      pedirConfirmacion('¿Confirmás que querés reiniciar el sorteo? Se perderá el progreso actual.', reiniciarFlujo);
    });

    $('btn_nuevo_sorteo').addEventListener('click', function () {
      pedirConfirmacion('¿Confirmás que querés iniciar un nuevo sorteo? Asegurate de haber descargado el Excel y el Acta PDF.', reiniciarFlujo);
    });

    $('btn_descartar_sesion').addEventListener('click', limpiarSesionLocal);

    // Modal Apoyar el proyecto
    var modalApoyo = $('modal_apoyo');
    function cerrarModalApoyo() {
      if (modalApoyo) modalApoyo.classList.add('oculto');
    }
    if ($('btn_abrir_apoyo') && modalApoyo) {
      $('btn_abrir_apoyo').addEventListener('click', function () {
        modalApoyo.classList.remove('oculto');
      });
      $('btn_cerrar_apoyo').addEventListener('click', cerrarModalApoyo);
      modalApoyo.addEventListener('click', function (ev) {
        if (ev.target === modalApoyo) cerrarModalApoyo();
      });
      document.addEventListener('keydown', function (ev) {
        if (ev.key === 'Escape' && !modalApoyo.classList.contains('oculto')) {
          cerrarModalApoyo();
        }
      });
    }
    if ($('btn_copiar_alias')) {
      $('btn_copiar_alias').addEventListener('click', function () {
        var btn = this;
        var alias = $('txt_alias_apoyo').textContent.trim();
        function confirmarCopiado() {
          btn.textContent = '¡Copiado!';
          global.setTimeout(function () {
            btn.textContent = 'Copiar alias';
          }, 1800);
        }
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(alias).then(confirmarCopiado).catch(function () {
            var tmp = document.createElement('input');
            tmp.value = alias;
            document.body.appendChild(tmp);
            tmp.select();
            document.execCommand('copy');
            document.body.removeChild(tmp);
            confirmarCopiado();
          });
        } else {
          var tmp = document.createElement('input');
          tmp.value = alias;
          document.body.appendChild(tmp);
          tmp.select();
          document.execCommand('copy');
          document.body.removeChild(tmp);
          confirmarCopiado();
        }
      });
    }
    $('btn_retomar').addEventListener('click', function () {
      try {
        var raw = global.localStorage.getItem(STORAGE_KEY);
        if (!raw) return;
        var guardado = JSON.parse(raw);
        appEstado.filasAlumnos = guardado.filasAlumnos;
        appEstado.vinculosUI = normalizarVinculosDesdeExcel(guardado.filasVinculos);
        appEstado.fijosMotivos = guardado.fijosMotivos || {};
        appEstado.ppiMotivos = guardado.ppiMotivos || {};
        appEstado.nombreArchivo = guardado.nombreArchivo || '';
        appEstado.esperandoSiguiente = Boolean(guardado.esperandoSiguiente);
        appEstado.ultimaEntrada = guardado.ultimaEntrada || null;
        appEstado.modelo = global.Sorteo.modelo.construirModelo(
          guardado.filasAlumnos,
          guardado.filasVinculos || [],
          guardado.sesion.config.nombresGrupos
        );
        appEstado.sesion = global.Sorteo.motor.restaurar(guardado.sesion, appEstado.modelo);
        $('banner_retomar').classList.add('oculto');
        if (appEstado.sesion.finalizado && !appEstado.esperandoSiguiente) {
          renderizarResultados();
        } else {
          limpiarVisoresSorteo();
          renderizarVistaSorteo();
          mostrarPaso(3);
        }
      } catch (_err) {
        limpiarSesionLocal();
      }
    });
  }

  function revisarSesionGuardada() {
    try {
      var raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      var guardado = JSON.parse(raw);
      if (!guardado || !guardado.sesion) return;
      $('info_retomar').textContent = ' (' + (guardado.nombreArchivo || 'nómina') + ' · Actuación ' + guardado.sesion.config.semilla + ')';
      $('banner_retomar').classList.remove('oculto');
    } catch (_err) {
      // Ignorar errores de almacenamiento
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    var footerAnio = $('footer_anio');
    if (footerAnio) footerAnio.textContent = String(new Date().getFullYear());
    renderizarInputsGrupos(3);
    $('inp_semilla').value = global.Sorteo.prng.semillaAleatoria();
    $('wrap_motivo_libre').classList.add('oculto');
    renderizarEditorNomina();
    inicializarEventos();
    revisarSesionGuardada();

    var marcador = document.createElement('div');
    marcador.id = 'app_listo';
    marcador.hidden = true;
    document.body.appendChild(marcador);
  });
})(window);
