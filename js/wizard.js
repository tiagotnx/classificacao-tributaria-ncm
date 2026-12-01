(function (global) {
  'use strict';

  function findItemInResult(res, cClassCd) {
    var compList = res.regrasComplementares || [];
    for (var i = 0; i < compList.length; i++) {
      var found = compList[i].itens.find(function (x) { return x.cls.cd === cClassCd; });
      if (found) return found;
    }
    var anx = res.recomendadosAnexo.find(function (x) { return x.cls.cd === cClassCd; });
    if (anx) return anx;
    return res.regrasGerais.find(function (x) { return x.cls.cd === cClassCd; }) || null;
  }

  function buildWizardForResult(res) {
    if (!res || res.status !== 'ok') return null;

    var comp = res.regrasComplementares || [];
    var mono = comp.find(function (c) { return c.regra.categoria === 'MONOFASICO_ART172'; });
    var anvisa = comp.find(function (c) { return c.regra.categoria === 'MEDICAMENTO_ANVISA'; });
    var menstrual = comp.find(function (c) { return c.regra.categoria === 'SVRS_ANEXO_9XXXX' && c.regra.ncm === '96190000'; });
    var energia = comp.find(function (c) { return c.regra.categoria === 'SVRS_ANEXO_9XXXX' && c.regra.ncm === '27160000'; });
    var livros = comp.find(function (c) { return c.regra.categoria === 'IMUNIDADE_LIVROS'; });
    var pcd = comp.find(function (c) { return c.regra.categoria === 'AUTOMOVEL_PCD_TAXI'; });

    var options = [];
    var pergunta = 'Qual cenário descreve melhor a sua operação com este NCM?';

    // 1. Combustíveis Monofásicos (CST 620)
    if (mono && mono.itens.length > 0) {
      pergunta = 'Qual é o seu papel na cadeia do combustível (Art. 172 da LC 214/25)?';
      if (findItemInResult(res, '620001')) {
        options.push({
          id: 'mono-prod',
          label: 'Produtor, Refinaria, CPQ ou Importador (saída tributada)',
          desc: 'Incidência única do regime monofásico (Art. 172).',
          item: findItemInResult(res, '620001')
        });
      }
      if (findItemInResult(res, '620006')) {
        options.push({
          id: 'mono-rev',
          label: 'Distribuidora, Posto ou Revenda Varejista (cobrado anteriormente)',
          desc: 'Operação subsequente com tributo já recolhido na origem (Art. 180).',
          item: findItemInResult(res, '620006')
        });
      }
      if (findItemInResult(res, '620002')) {
        options.push({
          id: 'mono-ret',
          label: 'Refinaria/Importador com retenção de EAC na Gasolina A',
          desc: 'Responsabilidade por retenção sobre o biocombustível (Art. 178).',
          item: findItemInResult(res, '620002')
        });
      }
      if (findItemInResult(res, '620004')) {
        options.push({
          id: 'mono-eac',
          label: 'Distribuidora realizando ajuste de mistura EAC/Gasolina A',
          desc: 'Diferença de percentual obrigatório de mistura (Art. 179).',
          item: findItemInResult(res, '620004')
        });
      }
      if (findItemInResult(res, '620007')) {
        options.push({
          id: 'mono-perda',
          label: 'Perecimento, roubo, furto ou extravio no regime monofásico',
          desc: 'Estorno excepcional previsto no Art. 47, § 6º.',
          item: findItemInResult(res, '620007')
        });
      }
    }
    // 2. Saúde Menstrual vs Fraldas (96190000)
    else if (menstrual && findItemInResult(res, '200035')) {
      pergunta = 'Qual produto classificado no NCM 9619.00.00 está sendo vendido?';
      options.push({
        id: 'mens-100',
        label: 'Absorvente higiênico, tampão, coletor menstrual ou calcinha absorvente',
        desc: 'Alíquota zero (Redução de 100% — Art. 147 / Anexo SVRS 91471).',
        item: findItemInResult(res, '200013')
      });
      options.push({
        id: 'fralda-60',
        label: 'Fraldas infantis/geriátricas ou outros artigos higiênicos',
        desc: 'Redução de 60% prevista no Anexo VIII da LC 214/25.',
        item: findItemInResult(res, '200035')
      });
    }
    // 3. Medicamentos / Capítulo 30
    else if (anvisa) {
      pergunta = 'Qual é o enquadramento regulatório e a destinação do item farmacêutico?';
      if (findItemInResult(res, '200032')) {
        options.push({
          id: 'med-60',
          label: 'Medicamento de uso humano registrado na Anvisa (regra geral) ou manipulado',
          desc: 'Redução de 60% nas alíquotas de IBS e CBS (Art. 133).',
          item: findItemInResult(res, '200032')
        });
      }
      if (findItemInResult(res, '200009')) {
        options.push({
          id: 'med-0',
          label: 'Medicamento da lista específica MS/MF (Anexo XIV) — Alíquota zero',
          desc: 'Redução de 100% para medicamentos listados em ato conjunto (Art. 146).',
          item: findItemInResult(res, '200009')
        });
      }
      if (findItemInResult(res, '200010')) {
        options.push({
          id: 'med-pub',
          label: 'Medicamento Anvisa adquirido por órgão da Administração Pública',
          desc: 'Alíquota zero (Redução de 100% — compras públicas).',
          item: findItemInResult(res, '200010')
        });
      }
      if (findItemInResult(res, '200030')) {
        options.push({
          id: 'med-disp',
          label: 'Dispositivo médico listado no Anexo IV (ou venda pública 200005)',
          desc: 'Redução de 60% (200030) ou 100% para órgãos públicos (200005).',
          item: findItemInResult(res, '200030')
        });
      }
      if (findItemInResult(res, '200038')) {
        options.push({
          id: 'med-vet',
          label: 'Vacina, soro ou medicamento de uso veterinário (Anexo IX)',
          desc: 'Insumo agropecuário com redução de 60% (200038) ou diferimento (515001).',
          item: findItemInResult(res, '200038')
        });
      }
    }
    // 4. Alimentos / Agro (múltiplos anexos)
    else if (res.recomendadosAnexo.length > 1) {
      pergunta = 'Qual é a destinação principal da mercadoria nesta operação?';
      res.recomendadosAnexo.slice(0, 5).forEach(function (it, idx) {
        var axTxt = (it.anexosCasados || []).map(function (a) { return 'Anexo ' + a.numero; }).join(', ');
        options.push({
          id: 'anx-' + idx,
          label: it.cls.desc + (axTxt ? ' (' + axTxt + ')' : ''),
          desc: 'CST ' + it.cls.cstCd + ' • Redução CBS ' + (it.reducoes.cbs != null ? it.reducoes.cbs + '%' : '—') + ' / IBS ' + (it.reducoes.ibs != null ? it.reducoes.ibs + '%' : '—'),
          item: it
        });
      });
    }
    // 5. Energia / Livros / PCD / Único Anexo / Regra Geral
    else {
      if (energia && findItemInResult(res, '510001')) {
        options.push({
          id: 'ener-510',
          label: 'Operação com energia elétrica sujeita a diferimento (Art. 28)',
          desc: 'Anexo SVRS 90281 — CST 510 / 510001.',
          item: findItemInResult(res, '510001')
        });
      }
      if (livros && findItemInResult(res, '410008')) {
        options.push({
          id: 'liv-410',
          label: 'Livro, jornal, periódico ou papel com destinação editorial (RecoPI)',
          desc: 'Imunidade constitucional (CF Art. 150, VI, "d" / Art. 9º LC 214).',
          item: findItemInResult(res, '410008')
        });
      }
      if (pcd && findItemInResult(res, '200015')) {
        options.push({
          id: 'pcd-200',
          label: 'Venda direta de veículo nacional a Taxista ou PCD habilitado (Art. 149)',
          desc: 'Alíquota zero (Redução de 100% — 200015).',
          item: findItemInResult(res, '200015')
        });
      }
      if (res.recomendadosAnexo.length === 1) {
        var unico = res.recomendadosAnexo[0];
        options.push({
          id: 'anx-unico',
          label: 'Operação regular no mercado interno com benefício do Anexo LC 214/25',
          desc: unico.cls.desc,
          item: unico
        });
      } else if (findItemInResult(res, '000001')) {
        options.push({
          id: 'geral-001',
          label: 'Venda normal tributada integralmente no mercado interno',
          desc: 'Regra padrão do regime regular (CST 000 / 000001).',
          item: findItemInResult(res, '000001')
        });
      }
    }

    // Common operational exceptions always helpful
    if (findItemInResult(res, '410004')) {
      options.push({
        id: 'op-exp',
        label: 'Exportação de mercadoria para o exterior',
        desc: 'Não incidência / imunidade na exportação (Art. 8º).',
        item: findItemInResult(res, '410004')
      });
    }
    if (findItemInResult(res, '410002')) {
      options.push({
        id: 'op-transf',
        label: 'Transferência entre estabelecimentos do mesmo contribuinte',
        desc: 'Não incidência conforme Art. 6º, § 1º (CST 410 / 410002).',
        item: findItemInResult(res, '410002')
      });
    }

    if (options.length === 0) return null;
    return { pergunta: pergunta, options: options };
  }

  global.RTCWizard = {
    buildWizardForResult: buildWizardForResult
  };
})(window);
