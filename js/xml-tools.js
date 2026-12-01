(function (global) {
  'use strict';

  function fmtNum(val, dec) {
    return Number(val || 0).toFixed(dec == null ? 2 : dec);
  }

  function generateIsSnippet(detailInfo, simResult) {
    var cls = detailInfo.cls || {};
    var sim = (simResult && simResult.mode === 'is') ? simResult : {
      vBCIS: 1000,
      pIS: 10,
      pISEspec: 0,
      qTrib: 1,
      uTrib: 'UN',
      vIS: 100
    };
    var lines = [];
    lines.push('<IS>');
    lines.push('  <CSTIS>' + (cls.cstCd || '000') + '</CSTIS>');
    lines.push('  <cClassTribIS>' + (cls.cd || '000001') + '</cClassTribIS>');
    lines.push('  <vBCIS>' + fmtNum(sim.vBCIS, 2) + '</vBCIS>');
    lines.push('  <pIS>' + fmtNum(sim.pIS, 4) + '</pIS>');
    if (Number(sim.pISEspec) > 0) {
      lines.push('  <pISEspec>' + fmtNum(sim.pISEspec, 4) + '</pISEspec>');
      lines.push('  <uTrib>' + (sim.uTrib || 'UN') + '</uTrib>');
      lines.push('  <qTrib>' + fmtNum(sim.qTrib, 4) + '</qTrib>');
    }
    lines.push('  <vIS>' + fmtNum(sim.vIS, 2) + '</vIS>');
    lines.push('</IS>');
    return lines.join('\n');
  }

  function appendGRed(lines, redPct, aliqEfet) {
    lines.push('      <gRed>');
    lines.push('        <pRedAliq>' + fmtNum(redPct, 4) + '</pRedAliq>');
    lines.push('        <pAliqEfet>' + fmtNum(aliqEfet, 4) + '</pAliqEfet>');
    lines.push('      </gRed>');
  }

  function appendGDif(lines, pDif, vDif) {
    lines.push('      <gDif>');
    lines.push('        <pDif>' + fmtNum(pDif, 4) + '</pDif>');
    lines.push('        <vDif>' + fmtNum(vDif, 2) + '</vDif>');
    lines.push('      </gDif>');
  }

  function generateNfeSnippet(detailInfo, simResult) {
    var cls = detailInfo.cls || {};
    var cst = detailInfo.cst || {};

    if (cls.tributo === 'IS') {
      return generateIsSnippet(detailInfo, simResult);
    }

    var sim = simResult || {
      mode: 'regular',
      valorBase: 1000,
      competApur: '2026-11',
      cbsPadrao: 0.9,
      ibsUfPadrao: 0.1,
      ibsMunPadrao: 0.0,
      redCbs: (detailInfo.reducoes && detailInfo.reducoes.cbs) || 0,
      redIbsUf: (detailInfo.reducoes && detailInfo.reducoes.ibs) || 0,
      redIbsMun: (detailInfo.reducoes && detailInfo.reducoes.ibs) || 0,
      redGovPct: 0,
      pDif: cst.indGdif ? 100 : 0,
      vDifCbs: cst.indGdif ? 9.0 : 0,
      vDifIbsUf: cst.indGdif ? 1.0 : 0,
      vDifIbsMun: 0,
      cbsEfetiva: 0.9,
      ibsUfEfetiva: 0.1,
      ibsMunEfetiva: 0.0,
      valorCbs: cst.indGdif ? 0.0 : 9.0,
      valorIbsUf: cst.indGdif ? 0.0 : 1.0,
      valorIbsMun: 0.0,
      valorIbsTotal: cst.indGdif ? 0.0 : 1.0
    };

    var competApur = sim.competApur || '2026-11';
    var lines = [];
    lines.push('<IBSCBS>');
    lines.push('  <CST>' + cls.cstCd + '</CST>');
    lines.push('  <cClassTrib>' + cls.cd + '</cClassTrib>');

    if (cls.tpDoacao && cls.tpDoacao > 0) {
      lines.push('  <!-- tpDoacao=' + cls.tpDoacao + ': preencher indDoacao conforme regra -->');
      lines.push('  <indDoacao>1</indDoacao>');
    }

    if (cls.cstCd === '400' || cls.cstCd === '410') {
      lines.push('  <!-- CST ' + cls.cstCd + ' (' + (cst.desc || 'Sem tributacao') + '): conforme NT 2025.002, nao ha grupo <gIBSCBS> -->');
    }

    if (cst.indGibscbs) {
      lines.push('  <gIBSCBS>');
      lines.push('    <vBC>' + fmtNum(sim.valorBase, 2) + '</vBC>');

      if (sim.isSuspenso) {
        lines.push('    <gIBSUF>');
        lines.push('      <pIBSUF>0.0000</pIBSUF>');
        lines.push('      <vIBSUF>0.00</vIBSUF>');
        lines.push('    </gIBSUF>');
        lines.push('    <gIBSMun>');
        lines.push('      <pIBSMun>0.0000</pIBSMun>');
        lines.push('      <vIBSMun>0.00</vIBSMun>');
        lines.push('    </gIBSMun>');
        lines.push('    <vIBS>0.00</vIBS>');
        lines.push('    <gCBS>');
        lines.push('      <pCBS>0.0000</pCBS>');
        lines.push('      <vCBS>0.00</vCBS>');
        lines.push('    </gCBS>');
      } else {
        var hasGovRed = !!(sim.compraGov && sim.redGovPct > 0);

        // gIBSUF
        lines.push('    <gIBSUF>');
        lines.push('      <pIBSUF>' + fmtNum(sim.ibsUfPadrao, 4) + '</pIBSUF>');
        if (cst.indGdif) {
          appendGDif(lines, sim.pDif, sim.vDifIbsUf);
        }
        if ((cst.indGred && sim.redIbsUf > 0) || hasGovRed) {
          appendGRed(lines, sim.redIbsUf > 0 ? sim.redIbsUf : sim.redGovPct, sim.ibsUfEfetiva);
        }
        lines.push('      <vIBSUF>' + fmtNum(sim.valorIbsUf, 2) + '</vIBSUF>');
        lines.push('    </gIBSUF>');

        // gIBSMun
        lines.push('    <gIBSMun>');
        lines.push('      <pIBSMun>' + fmtNum(sim.ibsMunPadrao, 4) + '</pIBSMun>');
        if (cst.indGdif) {
          appendGDif(lines, sim.pDif, sim.vDifIbsMun);
        }
        if ((cst.indGred && sim.redIbsMun > 0) || hasGovRed) {
          appendGRed(lines, sim.redIbsMun > 0 ? sim.redIbsMun : sim.redGovPct, sim.ibsMunEfetiva);
        }
        lines.push('      <vIBSMun>' + fmtNum(sim.valorIbsMun, 2) + '</vIBSMun>');
        lines.push('    </gIBSMun>');

        lines.push('    <vIBS>' + fmtNum(sim.valorIbsTotal, 2) + '</vIBS>');

        // gCBS
        lines.push('    <gCBS>');
        lines.push('      <pCBS>' + fmtNum(sim.cbsPadrao, 4) + '</pCBS>');
        if (cst.indGdif) {
          appendGDif(lines, sim.pDif, sim.vDifCbs);
        }
        if ((cst.indGred && sim.redCbs > 0) || hasGovRed) {
          appendGRed(lines, sim.redCbs > 0 ? sim.redCbs : sim.redGovPct, sim.cbsEfetiva);
        }
        lines.push('      <vCBS>' + fmtNum(sim.valorCbs, 2) + '</vCBS>');
        lines.push('    </gCBS>');

        if (sim.compraGov) {
          lines.push('    <gTribCompraGov>');
          lines.push('      <pAliqIBSUF>' + fmtNum(sim.ibsUfEfetiva, 4) + '</pAliqIBSUF>');
          lines.push('      <vTribIBSUF>' + fmtNum(sim.valorIbsUf, 2) + '</vTribIBSUF>');
          lines.push('      <pAliqIBSMun>' + fmtNum(sim.ibsMunEfetiva, 4) + '</pAliqIBSMun>');
          lines.push('      <vTribIBSMun>' + fmtNum(sim.valorIbsMun, 2) + '</vTribIBSMun>');
          lines.push('      <pAliqCBS>' + fmtNum(sim.cbsEfetiva, 4) + '</pAliqCBS>');
          lines.push('      <vTribCBS>' + fmtNum(sim.valorCbs, 2) + '</vTribCBS>');
          lines.push('    </gTribCompraGov>');
        }
      }
      lines.push('  </gIBSCBS>');
    }

    if (cst.indGibscbsMono) {
      var m = sim.mono || {
        gMonoPadrao: cls.indGMonoPadrao ? { qBCMono: 100, adRemIBS: 0.7925, adRemCBS: 0.1922, vIBSMono: 79.25, vCBSMono: 19.22 } : null,
        gMonoReten: cls.indGMonoReten ? { qBCMonoReten: 42.8571, adRemIBSReten: 0.1922, vIBSMonoReten: 8.24, adRemCBSReten: 0.05, vCBSMonoReten: 2.14 } : null,
        gMonoRet: cls.indGMonoRet ? { qBCMonoRet: 100, adRemIBSRet: 0.7925, vIBSMonoRet: 79.25, adRemCBSRet: 0.1922, vCBSMonoRet: 19.22 } : null,
        gMonoDif: cls.indGMonoDif ? { pDifIBS: 100, vIBSMonoDif: 79.25, pDifCBS: 100, vCBSMonoDif: 19.22 } : null,
        vTotIBSMonoItem: 0,
        vTotCBSMonoItem: 0
      };
      lines.push('  <gIBSCBSMono>');
      if (m.gMonoPadrao) {
        lines.push('    <gMonoPadrao>');
        lines.push('      <qBCMono>' + fmtNum(m.gMonoPadrao.qBCMono, 4) + '</qBCMono>');
        lines.push('      <adRemIBS>' + fmtNum(m.gMonoPadrao.adRemIBS, 4) + '</adRemIBS>');
        lines.push('      <adRemCBS>' + fmtNum(m.gMonoPadrao.adRemCBS, 4) + '</adRemCBS>');
        lines.push('      <vIBSMono>' + fmtNum(m.gMonoPadrao.vIBSMono, 2) + '</vIBSMono>');
        lines.push('      <vCBSMono>' + fmtNum(m.gMonoPadrao.vCBSMono, 2) + '</vCBSMono>');
        lines.push('    </gMonoPadrao>');
      }
      if (m.gMonoReten) {
        lines.push('    <gMonoReten>');
        lines.push('      <qBCMonoReten>' + fmtNum(m.gMonoReten.qBCMonoReten, 4) + '</qBCMonoReten>');
        lines.push('      <adRemIBSReten>' + fmtNum(m.gMonoReten.adRemIBSReten, 4) + '</adRemIBSReten>');
        lines.push('      <vIBSMonoReten>' + fmtNum(m.gMonoReten.vIBSMonoReten, 2) + '</vIBSMonoReten>');
        lines.push('      <adRemCBSReten>' + fmtNum(m.gMonoReten.adRemCBSReten, 4) + '</adRemCBSReten>');
        lines.push('      <vCBSMonoReten>' + fmtNum(m.gMonoReten.vCBSMonoReten, 2) + '</vCBSMonoReten>');
        lines.push('    </gMonoReten>');
      }
      if (m.gMonoRet) {
        lines.push('    <gMonoRet>');
        lines.push('      <qBCMonoRet>' + fmtNum(m.gMonoRet.qBCMonoRet, 4) + '</qBCMonoRet>');
        lines.push('      <adRemIBSRet>' + fmtNum(m.gMonoRet.adRemIBSRet, 4) + '</adRemIBSRet>');
        lines.push('      <vIBSMonoRet>' + fmtNum(m.gMonoRet.vIBSMonoRet, 2) + '</vIBSMonoRet>');
        lines.push('      <adRemCBSRet>' + fmtNum(m.gMonoRet.adRemCBSRet, 4) + '</adRemCBSRet>');
        lines.push('      <vCBSMonoRet>' + fmtNum(m.gMonoRet.vCBSMonoRet, 2) + '</vCBSMonoRet>');
        lines.push('    </gMonoRet>');
      }
      if (m.gMonoDif) {
        lines.push('    <gMonoDif>');
        lines.push('      <pDifIBS>' + fmtNum(m.gMonoDif.pDifIBS, 4) + '</pDifIBS>');
        lines.push('      <vIBSMonoDif>' + fmtNum(m.gMonoDif.vIBSMonoDif, 2) + '</vIBSMonoDif>');
        lines.push('      <pDifCBS>' + fmtNum(m.gMonoDif.pDifCBS, 4) + '</pDifCBS>');
        lines.push('      <vCBSMonoDif>' + fmtNum(m.gMonoDif.vCBSMonoDif, 2) + '</vCBSMonoDif>');
        lines.push('    </gMonoDif>');
      }
      if (m.gMonoRet && !m.gMonoPadrao && !m.gMonoReten) {
        lines.push('    <!-- NT NF-e 1.30: tributo retido anteriormente (gMonoRet) e informativo; vTot*MonoItem = vMono + vMonoReten - vMonoDif -->');
      }
      lines.push('    <vTotIBSMonoItem>' + fmtNum(m.vTotIBSMonoItem, 2) + '</vTotIBSMonoItem>');
      lines.push('    <vTotCBSMonoItem>' + fmtNum(m.vTotCBSMonoItem, 2) + '</vTotCBSMonoItem>');
      lines.push('  </gIBSCBSMono>');
    }

    if (cst.indGtransfCred) {
      lines.push('  <gTransfCred>');
      lines.push('    <vIBS>' + fmtNum(sim.valorIbsTotal, 2) + '</vIBS>');
      lines.push('    <vCBS>' + fmtNum(sim.valorCbs, 2) + '</vCBS>');
      lines.push('  </gTransfCred>');
    }

    if (cst.indGajusteCompet) {
      lines.push('  <gAjusteCompet>');
      lines.push('    <competApur>' + competApur + '</competApur>');
      lines.push('    <vIBS>' + fmtNum(sim.valorIbsTotal, 2) + '</vIBS>');
      lines.push('    <vCBS>' + fmtNum(sim.valorCbs, 2) + '</vCBS>');
      lines.push('  </gAjusteCompet>');
    }

    if (cls.indGEstornoCred) {
      lines.push('  <gEstornoCred>');
      lines.push('    <vIBSEstCred>' + fmtNum(sim.valorIbsTotal, 2) + '</vIBSEstCred>');
      lines.push('    <vCBSEstCred>' + fmtNum(sim.valorCbs, 2) + '</vCBSEstCred>');
      lines.push('  </gEstornoCred>');
    }

    if (cst.indGcredPresIbsZfm) {
      lines.push('  <gCredPresIBSZFM>');
      lines.push('    <competApur>' + competApur + '</competApur>');
      lines.push('    <tpCredPresIBSZFM>1</tpCredPresIBSZFM>');
      lines.push('    <vCredPresIBSZFM>' + fmtNum(sim.valorIbsTotal, 2) + '</vCredPresIBSZFM>');
      lines.push('  </gCredPresIBSZFM>');
    }

    lines.push('</IBSCBS>');
    return lines.join('\n');
  }

  function getTagText(parent, localName) {
    if (!parent) return '';
    var list = parent.getElementsByTagNameNS ? parent.getElementsByTagNameNS('*', localName) : [];
    if (!list || list.length === 0) {
      list = parent.getElementsByTagName(localName);
    }
    if (!list || list.length === 0) return '';
    return String(list[0].textContent || '').trim();
  }

  function getFirstChildElement(parent, localName) {
    if (!parent) return null;
    var list = parent.getElementsByTagNameNS ? parent.getElementsByTagNameNS('*', localName) : [];
    if (!list || list.length === 0) list = parent.getElementsByTagName(localName);
    return (list && list.length > 0) ? list[0] : null;
  }

  function auditNfeXml(xmlString, engine, options) {
    var parser = new DOMParser();
    var doc = parser.parseFromString(String(xmlString || ''), 'text/xml');
    var parseErr = doc.getElementsByTagName('parsererror');
    if (parseErr && parseErr.length > 0) {
      throw new Error('XML inválido: verifique a formatação do arquivo.');
    }

    var opts = options || {};
    var ide = getFirstChildElement(doc, 'ide');
    var emit = getFirstChildElement(doc, 'emit');

    var mod = getTagText(ide, 'mod') || '55';
    var nNF = getTagText(ide, 'nNF') || '—';
    var serie = getTagText(ide, 'serie') || '—';
    var dhEmiRaw = getTagText(ide, 'dhEmi') || getTagText(ide, 'dEmi');
    var dataNota = (dhEmiRaw && /^\d{4}-\d{2}-\d{2}/.test(dhEmiRaw))
      ? dhEmiRaw.slice(0, 10)
      : (opts.defaultDate || '2026-11-30');
    var emitNome = getTagText(emit, 'xNome') || 'Emitente não informado';
    var dfeSigla = mod === '65' ? 'NFC-e' : 'NF-e';
    var dfeId = mod === '65' ? 3 : 2;

    var detList = doc.getElementsByTagNameNS ? doc.getElementsByTagNameNS('*', 'det') : [];
    if (!detList || detList.length === 0) detList = doc.getElementsByTagName('det');
    if (!detList || detList.length === 0) {
      throw new Error('Nenhum item <det> encontrado no XML.');
    }

    var itens = [];
    for (var i = 0; i < detList.length; i++) {
      var det = detList[i];
      var nItem = det.getAttribute('nItem') || String(i + 1);
      var prod = getFirstChildElement(det, 'prod');
      var ibscbs = getFirstChildElement(det, 'IBSCBS');

      var cProd = getTagText(prod, 'cProd');
      var xProd = getTagText(prod, 'xProd');
      var ncmRaw = getTagText(prod, 'NCM');
      var cfop = getTagText(prod, 'CFOP');
      var vProd = parseFloat(getTagText(prod, 'vProd') || '0') || 0;

      var xmlCst = ibscbs ? getTagText(ibscbs, 'CST') : '';
      var xmlCClass = ibscbs ? getTagText(ibscbs, 'cClassTrib') : '';

      var res = engine.classifyNcm(ncmRaw, { data: dataNota, dfeId: dfeId });
      var resAllDfe = engine.classifyNcm(ncmRaw, { data: dataNota, dfeId: null });

      var status = 'SEM_IBSCBS';
      var mensagem = '';
      var sugestao = null;

      if (res.status !== 'ok') {
        status = 'ERRO_NCM';
        mensagem = 'NCM "' + ncmRaw + '" inválido ou fora de vigência na data ' + dataNota + '.';
      } else {
        var compAtivo = res.regrasComplementares && res.regrasComplementares.length > 0 ? res.regrasComplementares[0] : null;
        sugestao = res.recomendadosAnexo[0] || (compAtivo && compAtivo.itens[0]) || res.regrasGerais[0] || null;

        if (!xmlCClass) {
          status = 'SEM_IBSCBS';
          mensagem = 'Grupo <IBSCBS> ausente no XML. Sugestão principal: CST ' +
            (sugestao ? sugestao.cls.cstCd + ' / ' + sugestao.cls.cd : '000 / 000001') + '.';
        } else {
          var matchExc = res.excluidosPorExcecao.find(function (x) { return x.cls.cd === xmlCClass; });
          var matchAnexo = res.recomendadosAnexo.find(function (x) { return x.cls.cd === xmlCClass; });
          var matchComp = null;
          (res.regrasComplementares || []).forEach(function (g) {
            var f = g.itens.find(function (x) { return x.cls.cd === xmlCClass; });
            if (f) matchComp = f;
          });
          var matchGeral = res.regrasGerais.find(function (x) { return x.cls.cd === xmlCClass; });

          if (matchExc) {
            status = 'ERRO_REG011';
            mensagem = 'Rejeição REG-011: cClassTrib ' + xmlCClass + ' possui exceção para o NCM ' + res.ncmFormatado +
              ' (' + matchExc.excecoesMotivo.map(engine.formatNcm).join(', ') + ').';
          } else if (matchAnexo || matchComp || matchGeral) {
            var matched = matchAnexo || matchComp || matchGeral;
            if (xmlCst && matched.cls.cstCd !== xmlCst) {
              status = 'ERRO_CST';
              mensagem = 'CST divergente: XML informa CST ' + xmlCst + ', mas o cClassTrib ' + xmlCClass + ' pertence ao CST ' + matched.cls.cstCd + '.';
            } else {
              status = 'CONFORME';
              mensagem = matchAnexo
                ? 'Conforme Anexo LC 214/25 (' + matchAnexo.anexosCasados.map(function (a) { return 'Anexo ' + a.numero; }).join(', ') + ').'
                : (matchComp ? 'Conforme regra complementar (' + matchComp.compBadge + ').' : 'Conforme Regra Geral (' + matched.cls.cstCd + ').');
            }
          } else {
            // Check if valid in another DFe or another NCM annex
            var inOtherDfe = resAllDfe.status === 'ok' && (
              resAllDfe.recomendadosAnexo.some(function (x) { return x.cls.cd === xmlCClass; }) ||
              resAllDfe.regrasGerais.some(function (x) { return x.cls.cd === xmlCClass; })
            );
            if (inOtherDfe) {
              status = 'ALERTA_DFE';
              mensagem = 'cClassTrib ' + xmlCClass + ' não é compatível com o modelo ' + mod + ' (' + dfeSigla + ').';
            } else {
              status = 'ERRO_REG011';
              mensagem = 'Rejeição REG-011: cClassTrib ' + xmlCClass + ' não é aplicável ao NCM ' + res.ncmFormatado + ' na data ' + dataNota + '.';
            }
          }
        }
      }

      itens.push({
        nItem: nItem,
        cProd: cProd,
        xProd: xProd,
        ncm: res.status === 'ok' ? res.ncm : ncmRaw,
        ncmFormatado: res.status === 'ok' ? res.ncmFormatado : ncmRaw,
        cfop: cfop,
        vProd: vProd,
        xmlCst: xmlCst || '—',
        xmlCClass: xmlCClass || '—',
        status: status,
        mensagem: mensagem,
        sugestaoCst: sugestao ? sugestao.cls.cstCd : '—',
        sugestaoCClass: sugestao ? sugestao.cls.cd : '—',
        impostoSeletivo: res.status === 'ok' ? res.impostoSeletivo : null
      });
    }

    return {
      meta: { mod: mod, dfeSigla: dfeSigla, nNF: nNF, serie: serie, dataNota: dataNota, emitNome: emitNome },
      itens: itens,
      resumo: {
        total: itens.length,
        conformes: itens.filter(function (x) { return x.status === 'CONFORME'; }).length,
        erros: itens.filter(function (x) { return x.status.indexOf('ERRO_') === 0 || x.status === 'ALERTA_DFE'; }).length,
        semIbsCbs: itens.filter(function (x) { return x.status === 'SEM_IBSCBS'; }).length
      }
    };
  }

  var SAMPLE_NFE_XML = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00">',
    '  <NFe>',
    '    <infNFe Id="NFe35261100000000000100550010000012341000012340" versao="4.00">',
    '      <ide>',
    '        <mod>55</mod>',
    '        <serie>1</serie>',
    '        <nNF>1234</nNF>',
    '        <dhEmi>2026-11-30T10:15:00-03:00</dhEmi>',
    '      </ide>',
    '      <emit>',
    '        <CNPJ>12345678000199</CNPJ>',
    '        <xNome>DISTRIBUIDORA MODELO LTDA</xNome>',
    '      </emit>',
    '      <det nItem="1">',
    '        <prod><cProd>ARZ-01</cProd><xProd>Arroz Polido Tipo 1 5kg</xProd><NCM>10063021</NCM><CFOP>5102</CFOP><vProd>28.90</vProd></prod>',
    '        <imposto><IBSCBS><CST>200</CST><cClassTrib>200003</cClassTrib><gIBSCBS><vBC>28.90</vBC><gIBSUF><pIBSUF>0.1000</pIBSUF><gRed><pRedAliq>100.0000</pRedAliq><pAliqEfet>0.0000</pAliqEfet></gRed><vIBSUF>0.00</vIBSUF></gIBSUF><gIBSMun><pIBSMun>0.0000</pIBSMun><gRed><pRedAliq>100.0000</pRedAliq><pAliqEfet>0.0000</pAliqEfet></gRed><vIBSMun>0.00</vIBSMun></gIBSMun><vIBS>0.00</vIBS><gCBS><pCBS>0.9000</pCBS><gRed><pRedAliq>100.0000</pRedAliq><pAliqEfet>0.0000</pAliqEfet></gRed><vCBS>0.00</vCBS></gCBS></gIBSCBS></IBSCBS></imposto>',
    '      </det>',
    '      <det nItem="2">',
    '        <prod><cProd>ARZ-ERR</cProd><xProd>Arroz Polido (cClassTrib errado Anexo VII)</xProd><NCM>10063021</NCM><CFOP>5102</CFOP><vProd>25.00</vProd></prod>',
    '        <imposto><IBSCBS><CST>200</CST><cClassTrib>200034</cClassTrib><gIBSCBS><vBC>25.00</vBC><vIBS>0.01</vIBS><gCBS><pCBS>0.9000</pCBS><vCBS>0.09</vCBS></gCBS></gIBSCBS></IBSCBS></imposto>',
    '      </det>',
    '      <det nItem="3">',
    '        <prod><cProd>GLP-P13</cProd><xProd>Gas de Cozinha GLP P13</xProd><NCM>27111910</NCM><CFOP>5656</CFOP><vProd>115.00</vProd></prod>',
    '        <imposto><IBSCBS><CST>620</CST><cClassTrib>620006</cClassTrib><gIBSCBSMono><gMonoRet><qBCMonoRet>13.0000</qBCMonoRet><adRemIBSRet>0.7925</adRemIBSRet><vIBSMonoRet>10.30</vIBSMonoRet><adRemCBSRet>0.1922</adRemCBSRet><vCBSMonoRet>2.50</vCBSMonoRet></gMonoRet><vTotIBSMonoItem>0.00</vTotIBSMonoItem><vTotCBSMonoItem>0.00</vTotCBSMonoItem></gIBSCBSMono></IBSCBS></imposto>',
    '      </det>',
    '      <det nItem="4">',
    '        <prod><cProd>MED-09</cProd><xProd>Medicamento Comprimidos 500mg</xProd><NCM>30049099</NCM><CFOP>5102</CFOP><vProd>49.50</vProd></prod>',
    '        <imposto></imposto>',
    '      </det>',
    '    </infNFe>',
    '  </NFe>',
    '</nfeProc>'
  ].join('\n');

  global.RTCXmlTools = {
    generateNfeSnippet: generateNfeSnippet,
    auditNfeXml: auditNfeXml,
    SAMPLE_NFE_XML: SAMPLE_NFE_XML
  };
})(window);
