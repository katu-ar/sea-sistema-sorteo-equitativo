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

  function fechaHoraLegible() {
    var d = new Date();
    return d.toLocaleDateString('es-AR') + ' ' + d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
  }

  function generarActa(sesion) {
    if (!global.jspdf || !global.jspdf.jsPDF) {
      throw new Error('No se encontró la librería jsPDF.');
    }

    var JsPDF = global.jspdf.jsPDF;
    var doc = new JsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    doc.setFont('helvetica', 'normal');

    var nombres = sesion.config.nombresGrupos;
    var matriz = Sorteo.motor.matrizControl(sesion);
    var gruposAlumnos = Sorteo.motor.alumnosPorGrupo(sesion);

    // Encabezado limpio con banda suave, logo SEA y línea de acento
    doc.setFillColor(248, 249, 250);
    doc.roundedRect(14, 12, 182, 24, 2.5, 2.5, 'F');
    doc.setDrawColor(26, 115, 232);
    doc.setLineWidth(0.7);
    doc.line(14, 36, 196, 36);

    var textoX = 19;
    if (Sorteo.logoBase64) {
      try {
        doc.addImage(Sorteo.logoBase64, 'PNG', 18, 16, 16, 16);
        textoX = 38;
      } catch (_err) {
        textoX = 19;
      }
    }

    doc.setTextColor(32, 33, 36);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.text('SEA - Sistema Equitativo de Aulas', textoX, 22.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(95, 99, 104);
    var versionApp = Sorteo.VERSION || '1.0.0';
    doc.text('Acta de distribución equitativa de alumnos · v' + versionApp + ' (katu.ar)', textoX, 28.5);

    var y = 43;
    var etiquetaOrden = 'Niños primero, luego niñas';
    if (sesion.config.orden === 'ninas_primero') etiquetaOrden = 'Niñas primero, luego niños';
    else if (sesion.config.orden === 'mezclado') etiquetaOrden = 'Mezclados';

    var etiquetaModalidad = sesion.config.modalidad === 'uno_a_uno' ? 'Acto en vivo (1 a 1)' : 'Lote (Secretaría)';

    // Bloque de metadatos en 2 columnas
    doc.setTextColor(32, 33, 36);
    doc.setFontSize(9.2);

    var colIzq = [];
    if (sesion.config.institucion) colIzq.push(['Institución:', sesion.config.institucion]);
    if (sesion.config.titulo) colIzq.push(['Acto / Ref.:', sesion.config.titulo]);
    colIzq.push(['Emisión:', fechaHoraLegible()]);

    var colDer = [
      ['Modalidad:', etiquetaModalidad],
      ['Orden:', etiquetaOrden],
      ['Actuación:', String(sesion.config.semilla) + '   (Nivel ' + sesion.nivelRelajacion + ')']
    ];

    var filasMeta = Math.max(colIzq.length, colDer.length);
    for (var mi = 0; mi < filasMeta; mi++) {
      if (colIzq[mi]) {
        doc.setFont('helvetica', 'bold');
        doc.text(colIzq[mi][0], 14, y);
        doc.setFont('helvetica', 'normal');
        doc.text(String(colIzq[mi][1]), 38, y);
      }
      if (colDer[mi]) {
        doc.setFont('helvetica', 'bold');
        doc.text(colDer[mi][0], 112, y);
        doc.setFont('helvetica', 'normal');
        doc.text(String(colDer[mi][1]), 134, y);
      }
      y += 5;
    }

    doc.setDrawColor(218, 220, 224);
    doc.setLineWidth(0.3);
    doc.line(14, y, 196, y);
    y += 4.5;

    doc.setFontSize(8.5);
    doc.setTextColor(95, 99, 104);
    var notaRepro = doc.splitTextToSize(
      'Verificabilidad: con la misma nómina de entrada, configuración y actuación (' + sesion.config.semilla +
      '), la ejecución en modo lote reproduce exactamente esta distribución.',
      182
    );
    doc.text(notaRepro, 14, y);
    y += notaRepro.length * 3.8 + 3;
    doc.setTextColor(32, 33, 36);

    if (sesion.advertencias && sesion.advertencias.length > 0) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.text('Observaciones y ajustes aplicados:', 14, y);
      y += 4.5;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.8);
      for (var ai = 0; ai < sesion.advertencias.length; ai++) {
        var lineasAdv = doc.splitTextToSize('• ' + sesion.advertencias[ai], 180);
        doc.text(lineasAdv, 15, y);
        y += lineasAdv.length * 4;
      }
      y += 2;
    }

    // Matriz de control (sala x género x grupo)
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('Matriz de Control', 14, y);
    y += 2;

    var headMatriz = [['Sala origen', 'Género'].concat(nombres).concat(['Total'])];
    var bodyMatriz = matriz.filas.map(function (f) {
      return [f.sala, f.etiquetaGenero].concat(f.porGrupo.map(String)).concat([String(f.total)]);
    });

    var filaTot = ['TOTAL GRUPOS', 'M / F / PPI'];
    for (var gi = 0; gi < matriz.resumenGrupos.length; gi++) {
      var rg = matriz.resumenGrupos[gi];
      filaTot.push(rg.total + ' (' + rg.ninos + 'M/' + rg.ninas + 'F' + (rg.ppi ? '/' + rg.ppi + 'P' : '') + ')');
    }
    filaTot.push(String(sesion.modelo.alumnos.length));
    bodyMatriz.push(filaTot);

    doc.autoTable({
      startY: y + 1,
      head: headMatriz,
      body: bodyMatriz,
      theme: 'grid',
      styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 2 },
      headStyles: { fillColor: [30, 64, 175], textColor: 255 },
      margin: { left: 14, right: 14 }
    });
    y = doc.lastAutoTable.finalY + 8;

    // Listado por grupo
    for (var k = 0; k < gruposAlumnos.length; k++) {
      if (y > 245) {
        doc.addPage();
        y = 16;
      }
      var rgG = matriz.resumenGrupos[k];
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.text(
        nombres[k] + ' — ' + rgG.total + ' alumnos (' + rgG.ninos + ' niños, ' + rgG.ninas + ' niñas)',
        14,
        y
      );

      var bodyGrupo = gruposAlumnos[k].map(function (al, idx) {
        return [
          String(idx + 1),
          al.nombre,
          al.sala,
          al.genero === 'M' ? 'Niño' : 'Niña'
        ];
      });

      doc.autoTable({
        startY: y + 2,
        head: [['#', 'Apellido y Nombre', 'Sala origen', 'Género']],
        body: bodyGrupo,
        theme: 'striped',
        styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 1.8 },
        headStyles: { fillColor: [51, 65, 85], textColor: 255 },
        columnStyles: {
          0: { cellWidth: 10 },
          2: { cellWidth: 42 },
          3: { cellWidth: 20 }
        },
        margin: { left: 14, right: 14 }
      });
      y = doc.lastAutoTable.finalY + 7;
    }

    // Registro compacto del sorteo
    if (y > 245) {
      doc.addPage();
      y = 16;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('Registro Cronológico del Sorteo', 14, y);

    var bodyLog = sesion.log.map(function (it) {
      var nombresAl = it.miembros.map(function (id) { return sesion.modelo.alumnos[id].nombre; }).join(' + ');
      var disp = (it.opciones || []).map(function (o) { return nombres[o.grupo] + ':' + o.bolillas; }).join(' | ');
      return [
        String(it.orden),
        it.tipo === 'pre-asignado' ? 'Fijo' : 'Sorteo',
        nombresAl,
        nombres[it.grupo],
        disp
      ];
    });

    doc.autoTable({
      startY: y + 2,
      head: [['#', 'Tipo', 'Alumno(s)', 'Asignado a', 'Urna disponible']],
      body: bodyLog,
      theme: 'grid',
      styles: { font: 'helvetica', fontSize: 7.5, cellPadding: 1.4 },
      headStyles: { fillColor: [71, 85, 105], textColor: 255 },
      columnStyles: {
        0: { cellWidth: 9 },
        1: { cellWidth: 15 },
        3: { cellWidth: 26 }
      },
      margin: { left: 14, right: 14 }
    });
    y = doc.lastAutoTable.finalY + 18;

    // Firmas
    if (y > 265) {
      doc.addPage();
      y = 30;
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    var firmas = [
      { x1: 14, x2: 66, label: 'Dirección' },
      { x1: 79, x2: 131, label: 'Secretaría' },
      { x1: 144, x2: 196, label: 'Veedor/a / Familias' }
    ];
    for (var f = 0; f < firmas.length; f++) {
      doc.line(firmas[f].x1, y, firmas[f].x2, y);
      doc.text(firmas[f].label, (firmas[f].x1 + firmas[f].x2) / 2, y + 5, { align: 'center' });
    }

    var nombrePdf = 'acta_sorteo_' + fechaHoyIso() + '.pdf';
    if (Sorteo.tauriBridge && Sorteo.tauriBridge.esTauri()) {
      var ab = doc.output('arraybuffer');
      Sorteo.tauriBridge.guardarArchivo(
        nombrePdf,
        'Documento PDF',
        'pdf',
        new Uint8Array(ab)
      );
      return;
    }

    doc.save(nombrePdf);
  }

  Sorteo.actaPdf = {
    generarActa: generarActa
  };
})(window);
