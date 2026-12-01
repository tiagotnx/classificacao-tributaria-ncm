(function (global) {
  'use strict';

  var state = {
    dataset: null,
    prefs: null,
    currentResult: null,
    favorites: [],
    history: [],
    companyRules: [],
    batchResults: [],
    catalogResults: [],
    selectedCstFilter: '',
    selectedReducaoFilter: '',
    selectedFornecedor: '',
    selectedAdquirente: '',
    acIndex: -1,
    acItems: [],
    swStatus: 'Verificando...'
  };

  function $(id) { return document.getElementById(id); }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatNcmDesc(str) {
    return esc(str)
      .replace(/&lt;(\/?(?:i|sup|sub))&gt;/gi, '<$1>');
  }

  function showToast(msg) {
    var container = $('toastContainer');
    var el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    container.appendChild(el);
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 3000);
  }

  async function copyText(txt, toastMsg) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(txt);
      } else {
        var ta = document.createElement('textarea');
        ta.value = txt;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      showToast(toastMsg || 'Copiado para a área de transferência.');
    } catch (_) {
      showToast('Não foi possível copiar automaticamente.');
    }
  }

  function downloadFile(filename, content, mimeType) {
    var blob = new Blob([content], { type: mimeType });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function toCsv(rows, headers) {
    var escapeCell = function (val) {
      var s = val == null ? '' : String(val);
      if (/[";\r\n,]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
      return s;
    };
    var lines = [headers.map(function (h) { return escapeCell(h.label); }).join(';')];
    rows.forEach(function (r) {
      lines.push(headers.map(function (h) { return escapeCell(h.get(r)); }).join(';'));
    });
    return '\uFEFF' + lines.join('\r\n');
  }

  function formatPct(val) {
    if (val == null) return '—';
    return Number(val).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + '%';
  }

  function formatMoney(val) {
    return Number(val || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  function getDfeIdBySigla(sigla) {
    if (!sigla || sigla === 'ALL' || !state.dataset) return null;
    var found = (state.dataset.tiposDfe || []).find(function (d) { return d.sigla === sigla; });
    return found ? found.id : null;
  }

  function applyTheme(theme) {
    if (theme === 'dark') {
      document.documentElement.setAttribute('data-theme', 'dark');
      $('themeIcon').textContent = '☀️';
    } else {
      document.documentElement.removeAttribute('data-theme');
      $('themeIcon').textContent = '🌙';
    }
  }

  function updateHeaderStorageBadge() {
    var mode = state.dataset && state.dataset.storageMode === 'indexeddb' ? 'IndexedDB' : 'Memória';
    var ver = (state.dataset && state.dataset.meta && state.dataset.meta.versaoDb) || 'V0074';
    $('storageBadgeText').textContent = mode + ' • Base ' + ver + ' • Offline';
  }

  function syncUrlHash(ncm) {
    if (!ncm) return;
    try {
      var params = new URLSearchParams();
      params.set('ncm', ncm);
      if (state.prefs.dfe) params.set('dfe', state.prefs.dfe);
      if (state.prefs.dataVigencia) params.set('data', state.prefs.dataVigencia);
      history.replaceState(null, '', '#' + params.toString());
    } catch (_) {}
  }

  function readHashParams() {
    var h = String(window.location.hash || '').replace(/^#/, '');
    if (!h) return null;
    try {
      var p = new URLSearchParams(h);
      return {
        ncm: p.get('ncm') || '',
        dfe: p.get('dfe') || '',
        data: p.get('data') || ''
      };
    } catch (_) {
      return null;
    }
  }

  function populateActorAndCstSelects() {
    var data = state.prefs.dataVigencia || '2026-11-30';
    var fGroups = RTCEngine.getAtoresAgrupados('Fornecedor', data);
    var aGroups = RTCEngine.getAtoresAgrupados('Adquirente', data);

    function fillSelect(sel, groups, emptyLabel, currentVal) {
      var html = '<option value="">' + esc(emptyLabel) + '</option>';
      groups.forEach(function (g) {
        html += '<optgroup label="' + esc(g.desc) + '">';
        g.atores.forEach(function (a) {
          html += '<option value="' + a.id + '">' + esc(a.desc) + '</option>';
        });
        html += '</optgroup>';
      });
      sel.innerHTML = html;
      if (currentVal) sel.value = currentVal;
    }

    fillSelect($('selectFornecedor'), fGroups, 'Todos / Não filtrado', state.selectedFornecedor);
    fillSelect($('selectAdquirente'), aGroups, 'Todos / Não filtrado', state.selectedAdquirente);

    var csts = (state.dataset.csts || []).filter(function (c) { return c.tributo === 'IBS_CBS'; });
    var cstHtmlSidebar = '<option value="">Todos os CSTs</option>';
    csts.forEach(function (c) {
      cstHtmlSidebar += '<option value="' + esc(c.cd) + '">CST ' + esc(c.cd) + ' — ' + esc(c.desc) + '</option>';
    });
    $('selectCstFilter').innerHTML = cstHtmlSidebar;
    $('selectCstFilter').value = state.selectedCstFilter;

    var allCsts = state.dataset.csts || [];
    var seenCst = {};
    var catCstHtml = '<option value="">Todos os CSTs</option>';
    allCsts.forEach(function (c) {
      if (!seenCst[c.cd]) {
        seenCst[c.cd] = true;
        catCstHtml += '<option value="' + esc(c.cd) + '">CST ' + esc(c.cd) + ' — ' + esc(c.desc) + '</option>';
      }
    });
    $('catCstSelect').innerHTML = catCstHtml;

    var catDfeHtml = '<option value="">Todos os DF-es</option>';
    (state.dataset.tiposDfe || []).forEach(function (d) {
      catDfeHtml += '<option value="' + d.id + '">' + esc(d.sigla) + ' — ' + esc(d.desc) + '</option>';
    });
    $('catDfeSelect').innerHTML = catDfeHtml;
  }

  function renderAutocomplete(query) {
    var dd = $('ncmAutocomplete');
    var q = String(query || '').trim();
    if (!q || q.length < 2) {
      dd.classList.add('hidden');
      state.acItems = [];
      state.acIndex = -1;
      return;
    }
    var items = RTCEngine.searchNcmSuggestions(q, state.prefs.dataVigencia, 18);
    state.acItems = items;
    state.acIndex = -1;
    if (items.length === 0) {
      dd.innerHTML = '<div class="ac-item"><span class="ac-desc">Nenhum NCM encontrado para "' + esc(q) + '".</span></div>';
      dd.classList.remove('hidden');
      return;
    }
    dd.innerHTML = items.map(function (it, idx) {
      var badge = it.badgeComplementar
        ? '<span class="badge badge-comp-' + esc(it.badgeComplementar.categoria) + '">' + esc(it.badgeComplementar.label) + '</span>'
        : (it.temAnexo
            ? '<span class="badge badge-permitido">Anexo LC 214</span>'
            : '<span class="badge badge-neutral">Regra Geral</span>');
      return '<div class="ac-item" data-idx="' + idx + '" data-cd="' + esc(it.cd) + '" role="option">' +
        '<span class="ac-code">' + esc(it.cdFormatado) + '</span>' +
        '<div class="ac-desc">' + formatNcmDesc(it.desc) + (it.contexto ? '<span class="ac-ctx">' + formatNcmDesc(it.contexto) + '</span>' : '') + '</div>' +
        badge +
      '</div>';
    }).join('');
    dd.classList.remove('hidden');
  }

  async function runNcmQuery(rawValue, skipHistory) {
    var inputVal = (rawValue != null ? rawValue : $('ncmInput').value).trim();
    if (!inputVal) {
      $('consultaEmptyState').classList.remove('hidden');
      $('consultaWorkspace').classList.add('hidden');
      return;
    }

    $('ncmInput').value = inputVal;
    $('btnClearInput').classList.toggle('hidden', !inputVal);
    $('ncmAutocomplete').classList.add('hidden');

    var dfeId = getDfeIdBySigla(state.prefs.dfe);
    var res = RTCEngine.classifyNcm(inputVal, {
      data: state.prefs.dataVigencia,
      dfeId: dfeId,
      fornecedorId: state.selectedFornecedor ? Number(state.selectedFornecedor) : null,
      adquirenteId: state.selectedAdquirente ? Number(state.selectedAdquirente) : null,
      cstFilter: state.selectedCstFilter || null,
      reducaoFilter: state.selectedReducaoFilter || null
    });

    state.currentResult = res;
    state.prefs = RTCStorage.savePrefs({ lastNcm: res.status === 'ok' ? res.ncm : inputVal });
    if (res.status === 'ok') syncUrlHash(res.ncm);
    renderConsultaResult(res);

    if (!skipHistory && res.status === 'ok') {
      state.history = await RTCStorage.addHistory({
        ncm: res.ncm,
        descricao: res.ncmRow.desc,
        dfe: state.prefs.dfe,
        data: res.data,
        totalAnexos: res.recomendadosAnexo.length,
        totalGerais: res.regrasGerais.length,
        temIs: res.impostoSeletivo.incide
      });
      renderFavoritesAndHistory();
      renderStorageStats();
    }
  }

  function isFavoriteNcm(ncm) {
    return state.favorites.some(function (f) { return f.ncm === ncm; });
  }

  function renderCardHtml(item) {
    var cls = item.cls;
    var isAnexo = item.kind === 'ANEXO_PERMITIDO';
    var isExc = item.kind === 'EXCLUIDO_EXCECAO';
    var isComp = String(item.kind || '').indexOf('COMPLEMENTAR_') === 0;

    var badges = '';
    if (isAnexo) {
      badges = '<span class="badge badge-cst">Recomendado</span><span class="badge badge-permitido">PERMITIDO</span>';
    } else if (isComp) {
      var compCls = item.compCategoria ? 'badge-comp-' + esc(item.compCategoria) : 'badge-mono';
      badges = '<span class="badge ' + compCls + '">' + esc(item.compBadge || 'Complementar') + '</span><span class="badge badge-cst">CST ' + esc(cls.cstCd) + '</span>';
    } else if (isExc) {
      badges = '<span class="badge badge-danger">EXCLUÍDO POR EXCEÇÃO</span>';
    } else {
      badges = '<span class="badge badge-neutral">Regra Geral</span><span class="badge badge-sugestao">Sugestão</span>';
    }

    var anexosHtml = '';
    if (isComp && item.compPapel) {
      anexosHtml = '<div class="comp-role-note">' + esc(item.compPapel) + '</div>';
    } else if (item.anexosCasados && item.anexosCasados.length > 0) {
      anexosHtml = item.anexosCasados.slice(0, 3).map(function (ax) {
        return '<div class="anexo-box">' +
          '<div class="anexo-box-title">Anexo ' + esc(ax.numero) + (ax.item ? ' &bull; Item ' + esc(ax.item) : '') + ' (NCM ' + esc(RTCEngine.formatNcm(ax.prefixoCasado)) + ')</div>' +
          '<div class="anexo-box-text">' + esc(ax.textoItem || ax.descricao) + '</div>' +
        '</div>';
      }).join('');
    }

    if (isExc && item.excecoesMotivo && item.excecoesMotivo.length > 0) {
      anexosHtml += '<div class="anexo-box" style="border-left-color: var(--danger)">' +
        '<div class="anexo-box-title" style="color: var(--danger)">Exceção bloqueadora (REG-011)</div>' +
        '<div class="anexo-box-text">Prefixo(s) excluído(s): ' + item.excecoesMotivo.map(function (e) { return '<code>' + esc(RTCEngine.formatNcm(e)) + '</code>'; }).join(', ') + '</div>' +
      '</div>';
    }

    var redCbs = item.reducoes.cbs;
    var redIbs = item.reducoes.ibs;
    var dfesBadges = (item.dfes || []).slice(0, 5).map(function (d) {
      return '<span class="badge badge-neutral">' + esc(d.sigla) + '</span>';
    }).join('');
    if ((item.dfes || []).length > 5) {
      dfesBadges += '<span class="badge badge-neutral">+' + (item.dfes.length - 5) + '</span>';
    }

    var fundText = (item.fundamentacoes && item.fundamentacoes[0]) ? item.fundamentacoes[0].ref : '';

    return '<article class="cclass-card' + (isComp ? ' is-comp' : '') + '" data-cltr-id="' + cls.id + '">' +
      '<div class="cclass-card-top">' +
        '<span class="cclass-code">' + esc(cls.cd) + '</span>' +
        '<div class="badge-row">' + badges + '</div>' +
      '</div>' +
      '<div class="cclass-desc">' + esc(cls.desc) + '</div>' +
      anexosHtml +
      '<div class="reducao-metrics">' +
        '<span class="metric-chip ' + (redCbs > 0 ? 'has-red' : '') + '">Red. CBS: ' + formatPct(redCbs) + '</span>' +
        '<span class="metric-chip ' + (redIbs > 0 ? 'has-red' : '') + '">Red. IBS: ' + formatPct(redIbs) + '</span>' +
        (cls.tipoAliquota ? '<span class="metric-chip">' + esc(cls.tipoAliquota) + '</span>' : '') +
      '</div>' +
      '<div class="badge-row">' + dfesBadges + '</div>' +
      '<div class="cclass-footer">' +
        '<span>' + esc(fundText || 'LC 214/2025') + '</span>' +
        '<span style="color: var(--primary); font-weight: 700;">Ver detalhes &amp; XML &rarr;</span>' +
      '</div>' +
    '</article>';
  }

  function renderTableHtml(items) {
    return '<div class="catalog-table-wrap"><table class="data-table"><thead><tr>' +
      '<th>CST</th><th>cClassTrib</th><th>Enquadramento</th><th>Descrição</th><th>Anexo / Item</th><th>Red. CBS</th><th>Red. IBS</th><th>DF-es</th>' +
      '</tr></thead><tbody>' +
      items.map(function (item) {
        var cls = item.cls;
        var isComp = String(item.kind || '').indexOf('COMPLEMENTAR_') === 0;
        var enx = item.kind === 'ANEXO_PERMITIDO'
          ? '<span class="badge badge-permitido">Anexo Permitido</span>'
          : (isComp
              ? '<span class="badge badge-comp-' + esc(item.compCategoria || 'MONOFASICO_ART172') + '">' + esc(item.compBadge || 'Complementar') + '</span>'
              : '<span class="badge badge-sugestao">Regra Geral</span>');
        var axTxt = isComp
          ? (item.compPapel || item.compBadge || 'Complementar')
          : ((item.anexosCasados || []).map(function (a) {
              return 'Anexo ' + a.numero + (a.item ? ' / Item ' + a.item : '');
            }).join('; ') || '—');
        return '<tr class="clickable-row" data-cltr-id="' + cls.id + '">' +
          '<td class="mono"><strong>' + esc(cls.cstCd) + '</strong></td>' +
          '<td class="mono"><strong>' + esc(cls.cd) + '</strong></td>' +
          '<td>' + enx + '</td>' +
          '<td>' + esc(cls.desc) + '</td>' +
          '<td>' + esc(axTxt) + '</td>' +
          '<td>' + formatPct(item.reducoes.cbs) + '</td>' +
          '<td>' + formatPct(item.reducoes.ibs) + '</td>' +
          '<td>' + esc((item.dfes || []).map(function (d) { return d.sigla; }).join(', ')) + '</td>' +
        '</tr>';
      }).join('') +
      '</tbody></table></div>';
  }

  function renderWizardBlock(res) {
    if (!global.RTCWizard) return '';
    var wiz = global.RTCWizard.buildWizardForResult(res);
    if (!wiz) return '';
    return '<section id="wizardBox" class="wizard-card">' +
      '<div class="wizard-header">' +
        '<div>' +
          '<span class="badge badge-cst">Assistente Guiado</span> ' +
          '<strong style="margin-left:6px">' + esc(wiz.pergunta) + '</strong>' +
        '</div>' +
        '<span style="font-size:12px;color:var(--text-soft)">Clique na operação para obter o código exato</span>' +
      '</div>' +
      '<div class="wizard-options">' +
        wiz.options.map(function (op, idx) {
          var cls = op.item.cls;
          return '<button class="wizard-opt-btn" data-wiz-idx="' + idx + '" data-wiz-cltr="' + cls.id + '" type="button">' +
            '<strong>' + esc(op.label) + '</strong>' +
            '<span style="font-size:12px;color:var(--text-muted)">' + esc(op.desc) + '</span>' +
            '<span class="mono" style="font-size:12px;color:var(--primary);font-weight:700">CST ' + esc(cls.cstCd) + ' &bull; cClassTrib ' + esc(cls.cd) + '</span>' +
          '</button>';
        }).join('') +
      '</div>' +
      '<div id="wizardVerdictSlot"></div>' +
    '</section>';
  }

  function renderCompareBlock(res) {
    var comp = RTCEngine.compareNcmDates(res.ncm, '2026-11-30', '2027-06-01', {
      dfeId: getDfeIdBySigla(state.prefs.dfe)
    });
    if (comp.status !== 'ok') return '';
    var is2026 = comp.resA.impostoSeletivo;
    var is2027 = comp.resB.impostoSeletivo;

    return '<div class="compare-panel">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">' +
        '<strong>Comparativo de Vigência: 2026 vs 2027 (' + esc(res.ncmFormatado) + ')</strong>' +
        '<span class="badge ' + (comp.mudancaIs ? 'badge-warn' : 'badge-permitido') + '">' +
          (comp.mudancaIs ? 'Mudança no Imposto Seletivo em 2027' : 'Sem alteração de IS entre 2026 e 2027') +
        '</span>' +
      '</div>' +
      '<div class="compare-grid">' +
        '<div class="compare-col">' +
          '<div style="font-weight:700;margin-bottom:6px">Cenário 2026 (2026-11-30)</div>' +
          '<div style="font-size:13px">Anexos LC 214: <strong>' + comp.resA.recomendadosAnexo.length + '</strong> &bull; IS: <strong>' + (is2026.incide ? 'Ativo' : 'Não incide') + '</strong></div>' +
          '<div style="font-size:12px;color:var(--text-soft);margin-top:4px">Alíquota ref. padrão: CBS 0,9% / IBS UF 0,1%</div>' +
        '</div>' +
        '<div class="compare-col">' +
          '<div style="font-weight:700;margin-bottom:6px">Cenário 2027 (2027-06-01)</div>' +
          '<div style="font-size:13px">Anexos LC 214: <strong>' + comp.resB.recomendadosAnexo.length + '</strong> &bull; IS: <strong>' + (is2027.incide ? 'ATIVO (' + (is2027.temAliquotaAdValorem ? 'Ad Valorem' : 'Ad Rem') + ')' : 'Não incide') + '</strong></div>' +
          '<div style="font-size:12px;color:var(--text-soft);margin-top:4px">' +
            (comp.adicionados.length + comp.removidos.length + comp.alteracoesReducao.length === 0
              ? 'Mesmas classificações aplicáveis de anexo.'
              : ('Adicionados: ' + comp.adicionados.length + ' | Removidos: ' + comp.removidos.length + ' | Reduções alteradas: ' + comp.alteracoesReducao.length)) +
          '</div>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function renderConsultaResult(res) {
    $('consultaEmptyState').classList.add('hidden');
    $('consultaWorkspace').classList.remove('hidden');
    var area = $('consultaResultsArea');

    if (res.status === 'text_suggestions') {
      var sugs = res.suggestions || [];
      area.innerHTML = '<div class="ncm-summary-card">' +
        '<h3>Resultados para "' + esc(res.query) + '"</h3>' +
        (sugs.length === 0
          ? '<p>Nenhum NCM encontrado com essa descrição na data selecionada.</p>'
          : '<p>Selecione abaixo um NCM de 8 dígitos para ver a classificação tributária completa:</p>' +
            '<div class="children-grid">' +
            sugs.map(function (s) {
              return '<button class="child-ncm-btn" data-pick-ncm="' + esc(s.cd) + '" type="button">' +
                '<div style="display:flex;justify-content:space-between;align-items:center">' +
                  '<strong class="mono" style="color:var(--primary)">' + esc(s.cdFormatado) + '</strong>' +
                  (s.badgeComplementar
                    ? '<span class="badge badge-comp-' + esc(s.badgeComplementar.categoria) + '">' + esc(s.badgeComplementar.label) + '</span>'
                    : (s.temAnexo ? '<span class="badge badge-permitido">Anexo</span>' : '<span class="badge badge-neutral">Geral</span>')) +
                '</div>' +
                '<span style="font-size:12px">' + formatNcmDesc(s.desc) + '</span>' +
              '</button>';
            }).join('') +
            '</div>') +
      '</div>';
      return;
    }

    if (res.status === 'partial') {
      area.innerHTML = '<div class="banner banner-warn"><div>' +
        '<div class="banner-title">NCM parcial informado (' + esc(res.prefixFormatado) + ')</div>' +
        '<div class="banner-text">Conforme a Calculadora RTC da Receita Federal e o Portal da Conformidade Fácil, a classificação por anexo exige o código completo com <strong>8 dígitos</strong>.' +
        (res.prefixDesc ? ' Descrição do prefixo: <strong>' + formatNcmDesc(res.prefixDesc) + '</strong>.' : '') +
        '</div></div></div>' +
        '<div class="ncm-summary-card">' +
          '<h3>NCMs de 8 dígitos iniciados por <code>' + esc(res.prefix) + '</code> (' + res.children8.length + (res.children8.length >= 80 ? '+' : '') + ')</h3>' +
          (res.children8.length === 0
            ? '<p>Nenhum NCM vigente encontrado para esse prefixo.</p>'
            : '<div class="children-grid">' + res.children8.map(function (c) {
                return '<button class="child-ncm-btn" data-pick-ncm="' + esc(c.cd) + '" type="button">' +
                  '<div style="display:flex;justify-content:space-between;align-items:center">' +
                    '<strong class="mono" style="color:var(--primary)">' + esc(c.cdFormatado) + '</strong>' +
                    (c.badgeComplementar
                      ? '<span class="badge badge-comp-' + esc(c.badgeComplementar.categoria) + '">' + esc(c.badgeComplementar.label) + '</span>'
                      : (c.temAnexo ? '<span class="badge badge-permitido">Anexo LC 214</span>' : '<span class="badge badge-neutral">Regra Geral</span>')) +
                  '</div>' +
                  '<span style="font-size:12px">' + formatNcmDesc(c.desc) + '</span>' +
                '</button>';
              }).join('') + '</div>') +
        '</div>';
      return;
    }

    if (res.status === 'not_found') {
      area.innerHTML = '<div class="banner banner-danger"><div>' +
        '<div class="banner-title">NCM não encontrado ou fora de vigência (' + esc(res.ncmFormatado) + ')</div>' +
        '<div class="banner-text">O código informado não consta como vigente na tabela NCM oficial na data selecionada (<code>' + esc(state.prefs.dataVigencia) + '</code>). Verifique os 8 dígitos ou a data.</div>' +
      '</div></div>';
      return;
    }

    var html = '';
    var favActive = isFavoriteNcm(res.ncm);
    var matchedCompanyRules = state.companyRules.filter(function (r) { return r.ncm === res.ncm; });

    // 0. Company Rules Banner (if any)
    matchedCompanyRules.forEach(function (cr) {
      html += '<div class="banner banner-success">' +
        '<div>' +
          '<div class="banner-title">Regra Aprovada da Empresa &bull; CST ' + esc(cr.cstCd || '—') + ' / cClassTrib <span class="mono">' + esc(cr.cClassTrib) + '</span>' + (cr.sku ? ' (SKU: <code>' + esc(cr.sku) + '</code>)' : '') + '</div>' +
          '<div class="banner-text">' + esc(cr.parecer || 'Classificação interna aprovada no IndexedDB.') + (cr.aprovadoPor ? ' <em>(Aprovado por: ' + esc(cr.aprovadoPor) + ')</em>' : '') + '</div>' +
        '</div>' +
        '<span class="badge badge-permitido">Governança Interna</span>' +
      '</div>';
    });

    // 1. NCM Summary + Hierarchy
    html += '<div class="ncm-summary-card">' +
      '<div class="ncm-summary-top">' +
        '<div>' +
          '<div class="badge-row">' +
            '<span class="ncm-big-code">' + esc(res.ncmFormatado) + '</span>' +
            '<span class="badge badge-neutral">NCM: ' + esc(res.ncm) + '</span>' +
            '<span class="badge badge-neutral">Vigência: ' + esc(res.ncmRow.ini || '—') + (res.ncmRow.fim ? ' até ' + esc(res.ncmRow.fim) : ' (vigente)') + '</span>' +
          '</div>' +
          '<p class="ncm-main-desc">' + formatNcmDesc(res.ncmRow.desc) + '</p>' +
        '</div>' +
        '<div class="ncm-actions">' +
          '<button id="btnToggleFav" class="btn ' + (favActive ? 'btn-primary' : 'btn-outline') + ' btn-sm" type="button">' + (favActive ? '★ Favoritado' : '☆ Favoritar') + '</button>' +
          '<button id="btnCompareDates" class="btn btn-outline btn-sm" type="button">Comparar 2026 vs 2027</button>' +
          '<button id="btnCopyShareLink" class="btn btn-outline btn-sm" type="button">Copiar Link</button>' +
          '<button id="btnExportResultCsv" class="btn btn-outline btn-sm" type="button">CSV</button>' +
          '<button id="btnExportResultJson" class="btn btn-outline btn-sm" type="button">JSON</button>' +
        '</div>' +
      '</div>' +
      '<div class="hierarchy-list">' +
        res.hierarquia.map(function (h) {
          return '<div class="hierarchy-row">' +
            '<span class="h-level">' + esc(h.nivel) + '</span>' +
            '<span class="h-code">' + esc(h.codigoFormatado) + '</span>' +
            '<span>' + formatNcmDesc(h.descricao) + '</span>' +
          '</div>';
        }).join('') +
      '</div>' +
    '</div>';

    // Slot for Compare Dates (toggled on click)
    html += '<div id="compareDatesSlot" class="hidden"></div>';

    // 2. Imposto Seletivo Banner
    var isInfo = res.impostoSeletivo;
    if (isInfo.incide) {
      var isDetalhes = [];
      if (isInfo.temAliquotaAdValorem) {
        isDetalhes.push('Ad Valorem (prefixo <code>' + esc(RTCEngine.formatNcm(isInfo.ncmPrefixoAdValorem)) + '</code>): ' +
          (isInfo.aliquotaAdValorem != null ? '<strong>' + formatPct(isInfo.aliquotaAdValorem) + '</strong>' : '<em>alíquota pendente de definição em lei ordinária</em>'));
      }
      if (isInfo.temAliquotaAdRem) {
        isDetalhes.push('Ad Rem (prefixo <code>' + esc(RTCEngine.formatNcm(isInfo.ncmPrefixoAdRem)) + '</code>): ' +
          (isInfo.aliquotaAdRem != null ? '<strong>R$ ' + Number(isInfo.aliquotaAdRem).toFixed(2) + ' / ' + esc(isInfo.unidade) + '</strong>' : '<em>pendente (' + esc(isInfo.unidade) + ')</em>'));
      }
      html += '<div class="banner banner-warn"><div>' +
        '<div class="banner-title">Incidência de Imposto Seletivo (IS) na data ' + esc(res.data) + '</div>' +
        '<div class="banner-text">' + isDetalhes.join(' &bull; ') + '</div>' +
      '</div><span class="badge badge-warn">IS Ativo</span></div>';
    } else if (isInfo.previstoFuturo) {
      html += '<div class="banner banner-info"><div>' +
        '<div class="banner-title">Imposto Seletivo (IS): não incide em ' + esc(res.data) + ' (previsto a partir de ' + esc(isInfo.previstoFuturo.inicioVigencia) + ')</div>' +
        '<div class="banner-text">Este NCM está enquadrado nas tabelas do Imposto Seletivo (' + esc(isInfo.previstoFuturo.tipo) + ', prefixo <code>' + esc(RTCEngine.formatNcm(isInfo.previstoFuturo.ncmPrefixo)) + '</code>) com início de vigência em <strong>' + esc(isInfo.previstoFuturo.inicioVigencia) + '</strong>. Use <em>Comparar 2026 vs 2027</em> ou altere a data.</div>' +
      '</div><span class="badge badge-sugestao">IS Futuro</span></div>';
    } else {
      html += '<div class="banner banner-success"><div>' +
        '<div class="banner-title">Imposto Seletivo (IS): sem incidência mapeada</div>' +
        '<div class="banner-text">Este NCM não possui enquadramento nas tabelas vigentes de Imposto Seletivo (Ad Valorem / Ad Rem) na data ' + esc(res.data) + '.</div>' +
      '</div><span class="badge badge-permitido">Sem IS</span></div>';
    }

    // 2.2 Assistente Guiado ("Qual cClassTrib usar?")
    html += renderWizardBlock(res);

    // 2.5 Camada Complementar
    var compAtivo = state.prefs.regrasComplementaresAtivas !== false;
    var activeCompList = compAtivo ? (res.regrasComplementares || []) : [];
    var hasComp = activeCompList.length > 0;
    if (hasComp) {
      activeCompList.forEach(function (entry) {
        var reg = entry.regra;
        var itens = entry.itens;
        html += '<section class="comp-highlight-card comp-cat-' + esc(reg.categoria) + '">' +
          '<div class="comp-header">' +
            '<div class="comp-header-top">' +
              '<div class="comp-title">' +
                '<span class="badge badge-comp-' + esc(reg.categoria) + '">' + esc(reg.badge) + '</span>' +
                '<span>' + esc(reg.tituloGrupo) + '</span>' +
              '</div>' +
              '<div class="badge-row">' +
                '<span class="badge badge-neutral">' + esc(reg.fundamento) + '</span>' +
                (reg.unidadeAdRem ? '<span class="badge badge-neutral">Unidade ad rem (Art. 173): ' + esc(reg.unidadeAdRem) + '</span>' : '') +
              '</div>' +
            '</div>' +
            '<div class="comp-guidance">' +
              '<div><strong>Produto / Escopo:</strong> ' + esc(reg.produto) + ' &mdash; ' + esc(reg.notaOperacional) + '</div>' +
              (reg.condicao ? '<div class="comp-cond-box"><strong>Condição legal obrigatória:</strong> ' + esc(reg.condicao) + '</div>' : '') +
              '<div style="font-size:12px;color:var(--text-soft)"><strong>Origem:</strong> ' + esc(reg.origem) + ' &bull; A tabela <code>NCM_APLICAVEL</code> da RFB (<code>V0074</code>) não possui vínculo direto para este grupo.</div>' +
            '</div>' +
          '</div>' +
          (state.prefs.viewMode === 'tabela'
            ? renderTableHtml(itens)
            : '<div class="cst-cards-grid">' + itens.map(renderCardHtml).join('') + '</div>') +
        '</section>';
      });
    }

    // 3. Official Annexes or General Rules
    var apenasAnexo = state.prefs.apenasComAnexo;
    var hasAnexoMatches = res.recomendadosAnexo.length > 0;
    var groupsToShow = [];

    if (!hasAnexoMatches) {
      html += '<div class="banner banner-info"><div>' +
        '<div class="banner-title">' + (hasComp
          ? 'Demais Alternativas Gerais da base oficial (fora de anexo NCM_APLICAVEL)'
          : 'Esta NCM não está listada em anexo da LC 214/2025') + '</div>' +
        '<div class="banner-text">' + (hasComp
          ? 'Os códigos destacados acima vêm da camada complementar; abaixo estão as demais opções de <strong>Alternativas Gerais</strong> da base oficial RFB/SVRS (sem duplicação dos códigos destacados).'
          : 'Avalie as <strong>Alternativas Gerais (Regra Geral)</strong> aplicáveis abaixo ou ajuste os filtros de operação na barra lateral.') + '</div>' +
      '</div></div>';
      groupsToShow = hasComp ? res.gruposGeraisFiltradosPorCst : res.gruposGeraisPorCst;
    } else if (apenasAnexo) {
      groupsToShow = res.gruposAnexoPorCst;
    } else {
      groupsToShow = res.gruposTodosPorCst;
    }

    if (groupsToShow.length === 0) {
      html += '<div class="ncm-summary-card"><p>Nenhuma classificação tributária atende aos filtros selecionados. Clique em <strong>Limpar</strong> nos filtros laterais para ver todas as opções.</p></div>';
    } else if (state.prefs.viewMode === 'tabela') {
      var flat = [];
      groupsToShow.forEach(function (g) { flat = flat.concat(g.itens); });
      html += '<div class="cst-group-card">' +
        '<div class="cst-group-header"><div class="cst-group-title">Classificações Aplicáveis (' + flat.length + ')</div></div>' +
        renderTableHtml(flat) +
      '</div>';
    } else {
      groupsToShow.forEach(function (g) {
        html += '<section class="cst-group-card">' +
          '<div class="cst-group-header">' +
            '<div class="cst-group-title">' +
              '<span class="badge badge-cst">CST ' + esc(g.cstCd) + '</span>' +
              '<span>' + esc(g.cstDesc) + '</span>' +
            '</div>' +
            '<span class="badge badge-neutral">' + g.itens.length + (g.itens.length === 1 ? ' classificação' : ' classificações') + '</span>' +
          '</div>' +
          '<div class="cst-cards-grid">' +
            g.itens.map(renderCardHtml).join('') +
          '</div>' +
        '</section>';
      });
    }

    // 4. Exceções bloqueadoras (REG-011)
    if (res.excluidosPorExcecao && res.excluidosPorExcecao.length > 0) {
      html += '<details class="exceptions-box">' +
        '<summary>Exceções de Anexo aplicáveis a este NCM (' + res.excluidosPorExcecao.length + ' classificação(ões) excluída(s) pela regra REG-011)</summary>' +
        '<p style="font-size:12px;color:var(--text-muted);margin:8px 0 12px">Um código genérico de anexo cobria o capítulo/posição deste NCM, mas uma exceção específica na tabela <code>EXCECAO_NCM_APLICAVEL</code> impede seu uso para o código <code>' + esc(res.ncm) + '</code>:</p>' +
        '<div class="cst-cards-grid" style="padding:0">' +
          res.excluidosPorExcecao.map(renderCardHtml).join('') +
        '</div>' +
      '</details>';
    }

    area.innerHTML = html;

    // Bind Wizard option clicks
    var wizBox = $('wizardBox');
    if (wizBox) {
      wizBox.addEventListener('click', function (e) {
        var btn = e.target.closest('.wizard-opt-btn[data-wiz-cltr]');
        if (!btn) return;
        wizBox.querySelectorAll('.wizard-opt-btn').forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        var cltrId = Number(btn.getAttribute('data-wiz-cltr'));
        var info = RTCEngine.getClassificacaoById(cltrId, res.data);
        if (!info) return;
        var cls = info.cls;
        $('wizardVerdictSlot').innerHTML = '<div class="wizard-verdict">' +
          '<div>' +
            '<div style="font-weight:700;font-size:14px">Veredito Recomendado: <span class="mono">CST ' + esc(cls.cstCd) + ' &bull; cClassTrib ' + esc(cls.cd) + '</span></div>' +
            '<div style="font-size:12px;color:var(--text-muted)">' + esc(cls.desc) + ' (Red. CBS ' + formatPct(info.reducoes.cbs) + ' / Red. IBS ' + formatPct(info.reducoes.ibs) + ')</div>' +
          '</div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
            '<button class="btn btn-primary btn-sm" id="btnWizOpenDetail" type="button">Abrir Detalhes &amp; XML</button>' +
            '<button class="btn btn-outline btn-sm" id="btnWizSaveRule" type="button">Salvar como Regra da Empresa</button>' +
          '</div>' +
        '</div>';
        $('btnWizOpenDetail').addEventListener('click', function () { openDetailModal(cls.id); });
        $('btnWizSaveRule').addEventListener('click', async function () {
          state.companyRules = await RTCStorage.saveCompanyRule({
            ncm: res.ncm,
            sku: '',
            cstCd: cls.cstCd,
            cClassTrib: cls.cd,
            parecer: btn.querySelector('strong').textContent + ' — ' + cls.desc,
            aprovadoPor: 'Assistente Guiado'
          });
          showToast('Regra salva na empresa: ' + res.ncm + ' → ' + cls.cd);
          renderCompanyRules();
          renderStorageStats();
          renderConsultaResult(res);
        });
      });
    }

    var btnCompare = $('btnCompareDates');
    if (btnCompare) {
      btnCompare.addEventListener('click', function () {
        var slot = $('compareDatesSlot');
        if (!slot.classList.contains('hidden')) {
          slot.classList.add('hidden');
          return;
        }
        slot.innerHTML = renderCompareBlock(res);
        slot.classList.remove('hidden');
      });
    }

    var btnCopyLink = $('btnCopyShareLink');
    if (btnCopyLink) {
      btnCopyLink.addEventListener('click', function () {
        syncUrlHash(res.ncm);
        copyText(window.location.href, 'Link direto da consulta copiado!');
      });
    }

    var btnFav = $('btnToggleFav');
    if (btnFav) {
      btnFav.addEventListener('click', async function () {
        if (isFavoriteNcm(res.ncm)) {
          state.favorites = await RTCStorage.removeFavorite(res.ncm);
          showToast('NCM ' + res.ncm + ' removido dos favoritos.');
        } else {
          state.favorites = await RTCStorage.saveFavorite({
            ncm: res.ncm,
            descricao: res.ncmRow.desc,
            nota: ''
          });
          showToast('NCM ' + res.ncm + ' salvo nos favoritos (IndexedDB).');
        }
        renderFavoritesAndHistory();
        renderStorageStats();
        renderConsultaResult(res);
      });
    }

    var btnCsv = $('btnExportResultCsv');
    if (btnCsv) {
      btnCsv.addEventListener('click', function () {
        var compPart = [];
        activeCompList.forEach(function (c) { compPart = compPart.concat(c.itens); });
        var flat = compPart.concat(res.recomendadosAnexo).concat(apenasAnexo && hasAnexoMatches ? [] : res.regrasGerais);
        var csv = toCsv(flat, [
          { label: 'NCM', get: function () { return res.ncm; } },
          { label: 'Descricao_NCM', get: function () { return res.ncmRow.desc; } },
          { label: 'CST', get: function (x) { return x.cls.cstCd; } },
          { label: 'cClassTrib', get: function (x) { return x.cls.cd; } },
          { label: 'Enquadramento', get: function (x) { return x.kind; } },
          { label: 'Descricao_cClassTrib', get: function (x) { return x.cls.desc; } },
          { label: 'Anexo_Item', get: function (x) { return (x.anexosCasados || []).map(function (a) { return 'Anexo ' + a.numero + ' Item ' + a.item; }).join(' | '); } },
          { label: 'Reducao_CBS_Pct', get: function (x) { return x.reducoes.cbs != null ? x.reducoes.cbs : ''; } },
          { label: 'Reducao_IBS_Pct', get: function (x) { return x.reducoes.ibs != null ? x.reducoes.ibs : ''; } }
        ]);
        downloadFile('classificacao-' + res.ncm + '.csv', csv, 'text/csv;charset=utf-8');
      });
    }

    var btnJson = $('btnExportResultJson');
    if (btnJson) {
      btnJson.addEventListener('click', function () {
        downloadFile('classificacao-' + res.ncm + '.json', JSON.stringify(res, null, 2), 'application/json;charset=utf-8');
      });
    }
  }

  function openDetailModal(cltrId) {
    var data = state.prefs.dataVigencia || '2026-11-30';
    var info = RTCEngine.getClassificacaoById(cltrId, data);
    if (!info) return;

    var cls = info.cls;
    var cst = info.cst || {};
    $('modalCstPill').textContent = 'CST ' + cls.cstCd + ' • cClassTrib ' + cls.cd + ' (' + (cls.tributo === 'IS' ? 'Imposto Seletivo' : 'IBS / CBS') + ')';
    $('modalTitle').textContent = cls.desc;

    var boolBadge = function (v, yesLabel, noLabel) {
      return v ? '<span class="badge badge-permitido">' + (yesLabel || 'Sim') + '</span>' : '<span class="badge badge-neutral">' + (noLabel || 'Não') + '</span>';
    };

    var aliqRef = info.aliquotaReferencia;
    var ncmsVinc = info.ncmsVinculados || [];
    var ufs = RTCEngine.getUfs();
    var snInfo = info.tipoRbSnInfo;

    var html = '';

    // Section 1: Legal
    html += '<div class="modal-section"><h4>Fundamentação Legal &amp; Vigência</h4>' +
      '<p style="margin:0 0 8px"><strong>Vigência:</strong> ' + esc(cls.ini || '—') + (cls.fim ? ' até ' + esc(cls.fim) : ' (sem término definido)') +
      (cls.anexoNum ? ' &bull; <strong>Anexo LC 214/25:</strong> ' + esc(cls.anexoNum) : '') +
      (cls.nomenclatura ? ' &bull; <strong>Nomenclatura:</strong> ' + esc(cls.nomenclatura) : '') +
      (cls.tipoAliquota ? ' &bull; <strong>Tipo Alíquota:</strong> ' + esc(cls.tipoAliquota) : '') + '</p>' +
      (info.fundamentacoes.length > 0
        ? info.fundamentacoes.map(function (f) {
            return '<div class="anexo-box"><div class="anexo-box-title">' + esc(f.ref) + '</div><div class="anexo-box-text">' + esc(f.texto || f.textoCurto) + '</div></div>';
          }).join('')
        : '<p style="color:var(--text-muted)">Sem fundamentação detalhada cadastrada.</p>') +
      (cls.memoriaCalculo ? '<p style="margin:10px 0 0;font-size:13px"><strong>Memória de cálculo:</strong> ' + esc(cls.memoriaCalculo) + '</p>' : '') +
    '</div>';

    // Section 1.5: Simples Nacional (tpRBSN)
    if (snInfo) {
      html += '<div class="modal-section"><h4>Impacto no Simples Nacional (<code>tpRBSN = ' + esc(snInfo.cd) + '</code>)</h4>' +
        '<div class="anexo-box">' +
          '<div class="anexo-box-title">' + esc(snInfo.desc) + '</div>' +
          '<div class="anexo-box-text">Compõe receita bruta: <strong>' + (snInfo.compoeRec ? 'Sim' : 'Não') + '</strong> &bull; Fator receita: <strong>' + esc(snInfo.fator) + '</strong> &bull; Exige alíquota: <strong>' + (snInfo.exigeAliq ? 'Sim' : 'Não') + '</strong></div>' +
        '</div>' +
      '</div>';
    }

    var isMonoModal = (cls.tributo === 'IBS_CBS' && (cst.indGibscbsMono === 1 || cls.cstCd === '620'));
    var defaultMonoQtd = (state.currentResult && state.currentResult.ncm && state.currentResult.ncm.indexOf('271119') === 0) ? 13 : 100;

    // Section 2: Simulador (Monofasico Ad Rem / IBS-CBS Regular / Imposto Seletivo) + XML Snippet
    if (isMonoModal) {
      html += '<div class="modal-section"><h4>Simulador Monofásico Ad Rem (CST 620)</h4><div class="sim-box">';
      if (cls.tipoAliquota === 'Sem alíquota') {
        html += '<p style="margin:0 0 10px;font-size:13px;color:var(--text-muted)">Esta classificação possui tipo de alíquota <strong>Sem alíquota</strong> (ex.: perecimento, roubo ou extravio no regime monofásico). Os valores monofásicos permanecem zerados conforme NT 2025.002.</p>';
      } else {
        html += '<div class="sim-controls">' +
          '<div class="sim-field"><label for="simMonoQtdInput">Quantidade (qBCMono / un.)</label><input id="simMonoQtdInput" type="number" min="0" step="0.0001" value="' + defaultMonoQtd + '"></div>' +
          '<div class="sim-field"><label for="simMonoAdRemIbsInput">Ad Rem IBS (R$/un.)</label><input id="simMonoAdRemIbsInput" type="number" min="0" step="0.0001" value="0.7925"></div>' +
          '<div class="sim-field"><label for="simMonoAdRemCbsInput">Ad Rem CBS (R$/un.)</label><input id="simMonoAdRemCbsInput" type="number" min="0" step="0.0001" value="0.1922"></div>';
        if (cls.indGMonoReten) {
          html += '<div class="sim-field"><label for="simMonoPBioInput">% Biocombustível (pBio)</label><input id="simMonoPBioInput" type="number" min="0" max="99.99" step="0.01" value="30"></div>' +
            '<div class="sim-field"><label for="simMonoAdRemIbsRetenInput">Ad Rem IBS Retenção (R$)</label><input id="simMonoAdRemIbsRetenInput" type="number" min="0" step="0.0001" value="0.1922"></div>' +
            '<div class="sim-field"><label for="simMonoAdRemCbsRetenInput">Ad Rem CBS Retenção (R$)</label><input id="simMonoAdRemCbsRetenInput" type="number" min="0" step="0.0001" value="0.0500"></div>';
        }
        if (cls.indGMonoDif) {
          html += '<div class="sim-field"><label for="simMonoPDifIbsInput">% Diferimento IBS</label><input id="simMonoPDifIbsInput" type="number" min="0" max="100" step="0.01" value="100"></div>' +
            '<div class="sim-field"><label for="simMonoPDifCbsInput">% Diferimento CBS</label><input id="simMonoPDifCbsInput" type="number" min="0" max="100" step="0.01" value="100"></div>';
        }
        html += '</div>' +
          '<p style="margin:6px 0 8px;font-size:12px;color:var(--text-soft)">Alíquotas ad rem padrão são referências editáveis de simulação (R$/unidade) até a publicação das alíquotas setoriais definitivas ANP/CG-IBS.</p>';
      }
      html += '<div id="simResultsGrid" class="sim-grid"></div></div></div>';

      html += '<div class="modal-section">' +
        '<div style="display:flex;justify-content:space-between;align-items:center">' +
          '<h4 style="margin:0">Snippet XML NF-e / NFC-e (<code>&lt;IBSCBS&gt;</code> — NT 2025.002)</h4>' +
          '<button id="btnCopyModalXml" class="btn btn-outline btn-xs" type="button">Copiar XML</button>' +
        '</div>' +
        '<pre id="modalXmlPreview" class="xml-code"></pre>' +
      '</div>';
    } else if (cls.tributo === 'IBS_CBS') {
      html += '<div class="modal-section"><h4>Simulador de Transição 2026–2033 &amp; Localidade</h4>' +
        '<div class="sim-box">' +
          '<div class="sim-controls">' +
            '<div class="sim-field"><label for="simAnoSelect">Ano (Transição)</label>' +
              '<select id="simAnoSelect">' +
                '<option value="2026" selected>2026 (Teste 1,0%)</option>' +
                '<option value="2027">2027 (CBS cheia + IBS 0,1%)</option>' +
                '<option value="2028">2028 (CBS cheia + IBS 0,1%)</option>' +
                '<option value="2029">2029 (Transição IBS 10%)</option>' +
                '<option value="2030">2030 (Transição IBS 20%)</option>' +
                '<option value="2031">2031 (Transição IBS 30%)</option>' +
                '<option value="2032">2032 (Transição IBS 40%)</option>' +
                '<option value="2033">2033 (Pleno est. 26,5%)</option>' +
              '</select>' +
            '</div>' +
            '<div class="sim-field"><label for="simValorInput">Valor Operação (R$)</label><input id="simValorInput" type="number" min="0" step="0.01" value="1000"></div>' +
            '<div class="sim-field"><label for="simCbsInput">Alíq. CBS (%)</label><input id="simCbsInput" type="number" min="0" step="0.01" value="' + aliqRef.cbs + '"></div>' +
            '<div class="sim-field"><label for="simIbsUfInput">Alíq. IBS UF (%)</label><input id="simIbsUfInput" type="number" min="0" step="0.01" value="' + aliqRef.ibsUf + '"></div>' +
            '<div class="sim-field"><label for="simIbsMunInput">Alíq. IBS Mun (%)</label><input id="simIbsMunInput" type="number" min="0" step="0.01" value="' + aliqRef.ibsMun + '"></div>' +
            (cst.indGdif === 1
              ? '<div class="sim-field"><label for="simPDifInput">Diferimento pDif (%)</label><input id="simPDifInput" type="number" min="0" max="100" step="0.01" value="100"></div>'
              : '') +
            '<div class="sim-field"><label for="simUfSelect">UF Destino</label>' +
              '<select id="simUfSelect"><option value="">Padrão Nacional</option>' +
              ufs.map(function (u) { return '<option value="' + u.cd + '">' + esc(u.sigla) + ' — ' + esc(u.nome) + '</option>'; }).join('') +
              '</select>' +
            '</div>' +
            '<div class="sim-field"><label for="simMunSelect">Município</label><select id="simMunSelect"><option value="">Todos / Selecione UF</option></select></div>' +
          '</div>' +
          '<div style="display:flex;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:6px">' +
            '<label class="checkbox-toggle" style="font-size:12px"><input id="simCompraGovChk" type="checkbox"><span>Compra Governamental (aplicar redutor oficial quando vigente)</span></label>' +
            '<span id="simRedGovWrap" style="display:none;align-items:center;gap:6px"><label for="simRedGovInput" style="font-size:12px;color:var(--text-muted)">Redutor Compra Gov (%):</label><input id="simRedGovInput" type="number" min="0" max="100" step="0.01" value="0" style="width:82px;padding:3px 6px;border:1px solid var(--border);border-radius:6px"></span>' +
          '</div>' +
          '<div id="simResultsGrid" class="sim-grid"></div>' +
        '</div>' +
      '</div>';

      html += '<div class="modal-section">' +
        '<div style="display:flex;justify-content:space-between;align-items:center">' +
          '<h4 style="margin:0">Snippet XML NF-e / NFC-e (<code>&lt;IBSCBS&gt;</code> — NT 2025.002)</h4>' +
          '<button id="btnCopyModalXml" class="btn btn-outline btn-xs" type="button">Copiar XML</button>' +
        '</div>' +
        '<pre id="modalXmlPreview" class="xml-code"></pre>' +
      '</div>';
    } else if (cls.tributo === 'IS') {
      html += '<div class="modal-section"><h4>Simulador de Imposto Seletivo (IS)</h4>' +
        '<div class="sim-box">' +
          '<div class="sim-controls">' +
            '<div class="sim-field"><label for="simIsValorInput">Valor Base (vBCIS R$)</label><input id="simIsValorInput" type="number" min="0" step="0.01" value="1000"></div>' +
            '<div class="sim-field"><label for="simIsAliqInput">Alíq. Ad Valorem (pIS %)</label><input id="simIsAliqInput" type="number" min="0" step="0.01" value="10"></div>' +
            '<div class="sim-field"><label for="simIsQtdInput">Qtde Tributável (qTrib)</label><input id="simIsQtdInput" type="number" min="0" step="0.0001" value="1"></div>' +
            '<div class="sim-field"><label for="simIsEspecInput">Alíq. Específica (pISEspec R$)</label><input id="simIsEspecInput" type="number" min="0" step="0.0001" value="0"></div>' +
          '</div>' +
          '<div id="simResultsGrid" class="sim-grid"></div>' +
        '</div>' +
      '</div>';

      html += '<div class="modal-section">' +
        '<div style="display:flex;justify-content:space-between;align-items:center">' +
          '<h4 style="margin:0">Snippet XML NF-e / NFC-e (<code>&lt;IS&gt;</code> — NT 2025.002)</h4>' +
          '<button id="btnCopyModalXml" class="btn btn-outline btn-xs" type="button">Copiar XML</button>' +
        '</div>' +
        '<pre id="modalXmlPreview" class="xml-code"></pre>' +
      '</div>';
    }

    // Section 3: XML & CST Flags
    html += '<div class="modal-section"><h4>Indicadores Fiscais (CST &amp; cClassTrib)</h4>' +
      '<div class="flags-grid">' +
        '<div class="flag-item"><span>CST exige tributação (gIBSCBS)</span>' + boolBadge(cst.indGibscbs) + '</div>' +
        '<div class="flag-item"><span>CST permite redução (gRed)</span>' + boolBadge(cst.indGred) + '</div>' +
        '<div class="flag-item"><span>CST diferimento (gDif)</span>' + boolBadge(cst.indGdif) + '</div>' +
        '<div class="flag-item"><span>CST monofasia (gIBSCBSMono)</span>' + boolBadge(cst.indGibscbsMono) + '</div>' +
        '<div class="flag-item"><span>Apropriação Crédito CBS</span>' + boolBadge(cls.indApropCredCbs) + '</div>' +
        '<div class="flag-item"><span>Apropriação Crédito IBS</span>' + boolBadge(cls.indApropCredIbs) + '</div>' +
        '<div class="flag-item"><span>Créd. Presumido Fornecedor</span>' + boolBadge(cls.indCredPresForn) + '</div>' +
        '<div class="flag-item"><span>Créd. Presumido Adquirente</span>' + boolBadge(cls.indCredPresAdq) + '</div>' +
        '<div class="flag-item"><span>Grupo gEstornoCred</span>' + boolBadge(cls.indGEstornoCred) + '</div>' +
        '<div class="flag-item"><span>Grupo gpBioDiferenca</span>' + boolBadge(cls.indGpBioDiferenca) + '</div>' +
        '<div class="flag-item"><span>Tipo Doação (tpDoacao)</span><span class="badge badge-neutral">' + esc(cls.tpDoacao) + '</span></div>' +
        '<div class="flag-item"><span>DF-es compatíveis</span><span class="badge badge-neutral">' + esc((info.dfes || []).map(function (d) { return d.sigla; }).join(', ') || 'Todos') + '</span></div>' +
      '</div>' +
    '</div>';

    // Section 4: Linked NCMs
    html += '<div class="modal-section"><h4>NCMs Vinculados em Anexo (' + ncmsVinc.length + ')</h4>';
    if (ncmsVinc.length === 0) {
      html += '<p style="margin:0;color:var(--text-muted)">Esta classificação não restringe por código NCM em anexo.</p>';
    } else {
      html += '<input id="modalNcmFilter" class="input-control" type="text" placeholder="Filtrar NCMs vinculados..." style="width:100%;margin-bottom:8px">' +
        '<div id="modalNcmTableWrap" class="catalog-table-wrap" style="max-height:240px;overflow-y:auto"></div>';
    }
    html += '</div>';

    $('modalBody').innerHTML = html;
    $('detailModal').classList.remove('hidden');

    // Bind simulator + UF/Municipio + XML snippet
    if (isMonoModal) {
      var updateMonoSim = function () {
        var sim = RTCEngine.simulateTax({
          cls: cls,
          cst: cst,
          reducoes: info.reducoes,
          qBCMono: $('simMonoQtdInput') ? $('simMonoQtdInput').value : undefined,
          adRemIBS: $('simMonoAdRemIbsInput') ? $('simMonoAdRemIbsInput').value : undefined,
          adRemCBS: $('simMonoAdRemCbsInput') ? $('simMonoAdRemCbsInput').value : undefined,
          pBio: $('simMonoPBioInput') ? $('simMonoPBioInput').value : undefined,
          adRemIBSReten: $('simMonoAdRemIbsRetenInput') ? $('simMonoAdRemIbsRetenInput').value : undefined,
          adRemCBSReten: $('simMonoAdRemCbsRetenInput') ? $('simMonoAdRemCbsRetenInput').value : undefined,
          pDifIBS: $('simMonoPDifIbsInput') ? $('simMonoPDifIbsInput').value : undefined,
          pDifCBS: $('simMonoPDifCbsInput') ? $('simMonoPDifCbsInput').value : undefined
        });
        var m = sim.mono || {};
        if (cls.indGMonoRet && !cls.indGMonoPadrao && !cls.indGMonoReten) {
          $('simResultsGrid').innerHTML =
            '<div class="sim-stat"><span>IBS Retido Ant. (vIBSMonoRet)</span><strong>' + formatMoney(m.vIBSRetidoAnt) + '</strong></div>' +
            '<div class="sim-stat"><span>CBS Retida Ant. (vCBSMonoRet)</span><strong>' + formatMoney(m.vCBSRetidoAnt) + '</strong></div>' +
            '<div class="sim-stat"><span>Total Retido Anteriormente</span><strong>' + formatMoney((m.vIBSRetidoAnt || 0) + (m.vCBSRetidoAnt || 0)) + '</strong></div>' +
            '<div class="sim-stat"><span>Devido na Operação (vTotMonoItem)</span><strong>' + formatMoney((m.vTotIBSMonoItem || 0) + (m.vTotCBSMonoItem || 0)) + '</strong></div>';
        } else {
          $('simResultsGrid').innerHTML =
            '<div class="sim-stat"><span>IBS Monofásico (vTotIBSMonoItem)</span><strong>' + formatMoney(sim.valorIbsTotal) + '</strong></div>' +
            '<div class="sim-stat"><span>CBS Monofásica (vTotCBSMonoItem)</span><strong>' + formatMoney(sim.valorCbs) + '</strong></div>' +
            '<div class="sim-stat"><span>Total Monofásico Devido</span><strong>' + formatMoney(sim.valorTotalTributos) + '</strong></div>' +
            '<div class="sim-stat"><span>Crédito ao Adquirente</span><strong>' + formatMoney(sim.creditoCbsAdquirente + sim.creditoIbsAdquirente) + '</strong></div>';
        }
        if (global.RTCXmlTools) {
          $('modalXmlPreview').textContent = global.RTCXmlTools.generateNfeSnippet(info, sim);
        }
      };

      ['simMonoQtdInput', 'simMonoAdRemIbsInput', 'simMonoAdRemCbsInput', 'simMonoPBioInput', 'simMonoAdRemIbsRetenInput', 'simMonoAdRemCbsRetenInput', 'simMonoPDifIbsInput', 'simMonoPDifCbsInput'].forEach(function (id) {
        if ($(id)) $(id).addEventListener('input', updateMonoSim);
      });
      $('btnCopyModalXml').addEventListener('click', function () {
        copyText($('modalXmlPreview').textContent, 'Trecho XML <IBSCBS> copiado!');
      });
      updateMonoSim();
    } else if ($('simAnoSelect')) {
      var simAno = $('simAnoSelect');
      var updateSim = function () {
        var compraGov = $('simCompraGovChk').checked;
        var sim = RTCEngine.simulateTax({
          cls: cls,
          cst: cst,
          reducoes: info.reducoes,
          valor: $('simValorInput').value,
          ano: simAno.value,
          cbsAliq: $('simCbsInput').value,
          ibsUfAliq: $('simIbsUfInput').value,
          ibsMunAliq: $('simIbsMunInput').value,
          compraGov: compraGov,
          redGovPctOverride: compraGov && $('simRedGovInput') ? $('simRedGovInput').value : undefined,
          pDif: $('simPDifInput') ? $('simPDifInput').value : undefined,
          competApur: (state.prefs.dataVigencia || '2026-11-30').slice(0, 7)
        });

        if (cst.indGdif === 1) {
          $('simResultsGrid').innerHTML =
            '<div class="sim-stat"><span>CBS Devida (Diferido: ' + formatMoney(sim.vDifCbs) + ')</span><strong>' + formatMoney(sim.valorCbs) + '</strong></div>' +
            '<div class="sim-stat"><span>IBS Devido (Diferido: ' + formatMoney(sim.vDifIbsUf + sim.vDifIbsMun) + ')</span><strong>' + formatMoney(sim.valorIbsTotal) + '</strong></div>' +
            '<div class="sim-stat"><span>Total a Recolher</span><strong>' + formatMoney(sim.valorTotalTributos) + '</strong></div>' +
            '<div class="sim-stat"><span>Crédito ao Adquirente</span><strong>' + formatMoney(sim.creditoCbsAdquirente + sim.creditoIbsAdquirente) + '</strong></div>';
        } else {
          $('simResultsGrid').innerHTML =
            '<div class="sim-stat"><span>CBS Efetiva (' + sim.cbsEfetiva.toFixed(3) + '%)</span><strong>' + formatMoney(sim.valorCbs) + '</strong></div>' +
            '<div class="sim-stat"><span>IBS Total Efetiva (' + sim.ibsTotalEfetiva.toFixed(3) + '%)</span><strong>' + formatMoney(sim.valorIbsTotal) + '</strong></div>' +
            '<div class="sim-stat"><span>Total Tributos (CBS+IBS)</span><strong>' + formatMoney(sim.valorTotalTributos) + '</strong></div>' +
            '<div class="sim-stat"><span>Crédito ao Adquirente</span><strong>' + formatMoney(sim.creditoCbsAdquirente + sim.creditoIbsAdquirente) + '</strong></div>';
        }

        if (global.RTCXmlTools) {
          $('modalXmlPreview').textContent = global.RTCXmlTools.generateNfeSnippet(info, sim);
        }
      };

      simAno.addEventListener('change', function () {
        var preset = RTCEngine.getTransitionPreset(simAno.value);
        $('simCbsInput').value = preset.cbs;
        $('simIbsUfInput').value = preset.ibsUf;
        $('simIbsMunInput').value = preset.ibsMun;
        updateSim();
      });

      $('simUfSelect').addEventListener('change', function () {
        var muns = RTCEngine.getMunicipiosByUf($('simUfSelect').value);
        $('simMunSelect').innerHTML = '<option value="">' + (muns.length ? 'Selecione (' + muns.length + ' municípios)' : 'Todos') + '</option>' +
          muns.map(function (m) { return '<option value="' + m.cd + '">' + esc(m.nome) + ' (' + m.cd + ')</option>'; }).join('');
        updateSim();
      });

      $('simMunSelect').addEventListener('change', updateSim);

      $('simCompraGovChk').addEventListener('change', function () {
        var checked = $('simCompraGovChk').checked;
        if ($('simRedGovWrap')) {
          $('simRedGovWrap').style.display = checked ? 'inline-flex' : 'none';
        }
        if (checked && $('simRedGovInput') && $('simRedGovInput').value === '') {
          $('simRedGovInput').value = '0';
        }
        updateSim();
      });

      ['simValorInput', 'simCbsInput', 'simIbsUfInput', 'simIbsMunInput', 'simPDifInput', 'simRedGovInput'].forEach(function (id) {
        if ($(id)) $(id).addEventListener('input', updateSim);
      });

      $('btnCopyModalXml').addEventListener('click', function () {
        copyText($('modalXmlPreview').textContent, 'Trecho XML <IBSCBS> copiado!');
      });

      updateSim();
    } else if ($('simIsValorInput')) {
      var updateIsSim = function () {
        var simIs = RTCEngine.simulateIsTax({
          valor: $('simIsValorInput').value,
          pIS: $('simIsAliqInput').value,
          qTrib: $('simIsQtdInput').value,
          pISEspec: $('simIsEspecInput').value
        });
        $('simResultsGrid').innerHTML =
          '<div class="sim-stat"><span>Base vBCIS</span><strong>' + formatMoney(simIs.vBCIS) + '</strong></div>' +
          '<div class="sim-stat"><span>IS Ad Valorem (' + simIs.pIS.toFixed(2) + '%)</span><strong>' + formatMoney(simIs.vISAdValorem) + '</strong></div>' +
          '<div class="sim-stat"><span>IS Ad Rem (Específico)</span><strong>' + formatMoney(simIs.vISAdRem) + '</strong></div>' +
          '<div class="sim-stat"><span>Total Imposto Seletivo (vIS)</span><strong>' + formatMoney(simIs.vIS) + '</strong></div>';
        if (global.RTCXmlTools) {
          $('modalXmlPreview').textContent = global.RTCXmlTools.generateNfeSnippet(info, simIs);
        }
      };

      ['simIsValorInput', 'simIsAliqInput', 'simIsQtdInput', 'simIsEspecInput'].forEach(function (id) {
        if ($(id)) $(id).addEventListener('input', updateIsSim);
      });
      $('btnCopyModalXml').addEventListener('click', function () {
        copyText($('modalXmlPreview').textContent, 'Trecho XML <IS> copiado!');
      });
      updateIsSim();
    }

    if (ncmsVinc.length > 0) {
      var renderModalNcms = function (q) {
        var norm = RTCEngine.stripAccents(q || '');
        var filtered = norm
          ? ncmsVinc.filter(function (x) {
              return RTCEngine.stripAccents(x.ncm + ' ' + x.ncmDesc + ' ' + x.anexoItem).indexOf(norm) !== -1;
            })
          : ncmsVinc;
        var slice = filtered.slice(0, 120);
        $('modalNcmTableWrap').innerHTML = '<table class="data-table"><thead><tr><th>NCM</th><th>Anexo / Item</th><th>Descrição</th><th>Exceções</th></tr></thead><tbody>' +
          slice.map(function (x) {
            return '<tr>' +
              '<td class="mono"><strong>' + esc(x.ncmFormatado) + '</strong></td>' +
              '<td>Anexo ' + esc(x.anexoNum) + (x.anexoItem ? ' / ' + esc(x.anexoItem) : '') + '</td>' +
              '<td>' + esc(x.ncmDesc || '—') + '</td>' +
              '<td class="mono">' + esc(x.excecoes.map(RTCEngine.formatNcm).join(', ') || '—') + '</td>' +
            '</tr>';
          }).join('') +
        '</tbody></table>' +
        (filtered.length > 120 ? '<p style="padding:8px 12px;margin:0;font-size:12px;color:var(--text-soft)">Exibindo 120 de ' + filtered.length + ' registros. Use o filtro acima para refinar.</p>' : '');
      };
      $('modalNcmFilter').addEventListener('input', function (e) { renderModalNcms(e.target.value); });
      renderModalNcms('');
    }
  }

  // ==================== SERVIÇOS (NBS / LC 116 / cIndOp) ====================
  function runServiceQuery(rawVal) {
    var q = (rawVal != null ? rawVal : $('serviceInput').value).trim();
    if (!q) return;
    $('serviceInput').value = q;
    var res = RTCEngine.classifyService(q, { data: state.prefs.dataVigencia });
    var area = $('serviceResultsArea');

    if (res.status === 'suggestions') {
      if (res.suggestions.length === 0) {
        area.innerHTML = '<div class="banner banner-warn"><div><div class="banner-title">Nenhum serviço encontrado</div><div class="banner-text">Tente código LC 116 (ex: <code>1.01</code>), código NBS (ex: <code>115021000</code>) ou palavra-chave.</div></div></div>';
        return;
      }
      area.innerHTML = '<div class="children-grid">' + res.suggestions.map(function (s) {
        return '<button class="child-ncm-btn" data-pick-svc="' + esc(s.cd) + '" type="button">' +
          '<div style="display:flex;justify-content:space-between;align-items:center">' +
            '<strong class="mono" style="color:var(--primary)">' + esc(s.cdFormatado) + '</strong>' +
            '<span class="badge badge-cst">' + esc(s.tipo) + '</span>' +
          '</div>' +
          '<span style="font-size:12px">' + esc(s.desc) + '</span>' +
        '</button>';
      }).join('') + '</div>';
      return;
    }

    if (res.status !== 'ok') return;

    var html = '<div class="ncm-summary-card" style="margin-bottom:14px">' +
      '<div class="badge-row"><span class="ncm-big-code">' + esc(res.codigoFormatado) + '</span>' +
      (res.lc116Sugerido ? '<span class="badge badge-neutral">LC 116 ref.: ' + esc(res.lc116Sugerido) + '</span>' : '') + '</div>' +
      '<p class="ncm-main-desc">' + esc(res.descricao) + '</p>' +
      (res.hierarquia && res.hierarquia.length > 0
        ? '<div class="hierarchy-list">' + res.hierarquia.map(function (h) {
            return '<div class="hierarchy-row"><span class="h-level">' + esc(h.nivel) + '</span><span class="h-code">' + esc(h.codigoFormatado) + '</span><span>' + esc(h.descricao) + '</span></div>';
          }).join('') + '</div>'
        : '') +
    '</div>';

    if (res.anexosNbs && res.anexosNbs.length > 0) {
      html += '<div class="cst-group-card" style="margin-bottom:14px">' +
        '<div class="cst-group-header"><div class="cst-group-title">Enquadramento em Anexo LC 214/25 (NBS Aplicável)</div></div>' +
        '<div class="cst-cards-grid">' + res.anexosNbs.map(function (a) {
          return '<article class="cclass-card" data-cltr-id="' + a.cltrId + '">' +
            '<div class="cclass-card-top"><span class="cclass-code">' + esc(a.cClassTrib) + '</span><span class="badge badge-permitido">CST ' + esc(a.cstCd) + ' &bull; Anexo ' + esc(a.anexoNum) + '</span></div>' +
            '<div class="cclass-desc">' + esc(a.desc) + '</div>' +
            (a.textoItem ? '<div class="anexo-box"><div class="anexo-box-title">Item ' + esc(a.anexoItem) + '</div><div class="anexo-box-text">' + esc(a.textoItem) + '</div></div>' : '') +
            '<div class="reducao-metrics"><span class="metric-chip has-red">Red. CBS: ' + formatPct(a.reducoes.cbs) + '</span><span class="metric-chip has-red">Red. IBS: ' + formatPct(a.reducoes.ibs) + '</span></div>' +
          '</article>';
        }).join('') + '</div></div>';
    }

    html += '<div class="cst-group-card">' +
      '<div class="cst-group-header"><div class="cst-group-title">Cruzamentos Oficiais NBS &times; LC 116 &times; <code>cIndOp</code> (' + res.vinculos.length + ')</div></div>' +
      (res.vinculos.length === 0
        ? '<p style="padding:16px;margin:0;color:var(--text-muted)">Nenhum vínculo vigente encontrado em <code>CLASSIF_NBS_INDOP_LC</code> na data ' + esc(state.prefs.dataVigencia) + '.</p>'
        : '<div class="catalog-table-wrap" style="margin-top:0;border:none"><table class="data-table"><thead><tr>' +
            '<th>LC 116</th><th>NBS</th><th>cIndOp</th><th>Local de Incidência</th><th>CST / cClassTrib</th><th>Red. CBS / IBS</th>' +
          '</tr></thead><tbody>' +
          res.vinculos.slice(0, 120).map(function (v) {
            return '<tr class="clickable-row" data-cltr-id="' + v.cltrId + '">' +
              '<td class="mono"><strong>' + esc(v.lc) + '</strong></td>' +
              '<td class="mono">' + esc(v.nbsFormatado) + '<div style="font-size:11px;color:var(--text-soft);font-family:var(--font-sans)">' + esc(v.nbsDesc) + '</div></td>' +
              '<td class="mono"><strong>' + esc(v.cIndOp) + '</strong></td>' +
              '<td><strong>' + esc(v.localIncidencia) + '</strong><div style="font-size:11px;color:var(--text-soft)">' + esc(v.tipoOperacao) + '</div></td>' +
              '<td class="mono"><strong>' + esc(v.cstCd) + ' / ' + esc(v.cClassTrib) + '</strong> <button class="btn btn-outline btn-xs" style="margin-left:4px" data-cltr-id="' + v.cltrId + '" type="button">Detalhes</button><div style="font-size:11px;color:var(--text-soft);font-family:var(--font-sans)">' + esc(v.cClassDesc) + '</div></td>' +
              '<td>' + formatPct(v.redCbs) + ' / ' + formatPct(v.redIbs) + '</td>' +
            '</tr>';
          }).join('') +
        '</tbody></table></div>') +
    '</div>';

    area.innerHTML = html;
  }

  // ==================== AUDITOR XML NF-e ====================
  function runXmlAudit() {
    var xmlText = $('xmlTextarea').value;
    if (!xmlText.trim()) {
      showToast('Cole um XML ou clique em "Carregar NF-e de Exemplo".');
      return;
    }
    try {
      var audit = global.RTCXmlTools.auditNfeXml(xmlText, RTCEngine, { defaultDate: state.prefs.dataVigencia });
      var statusBadge = function (st) {
        if (st === 'CONFORME') return '<span class="badge badge-permitido">CONFORME</span>';
        if (st === 'SEM_IBSCBS') return '<span class="badge badge-sugestao">SEM &lt;IBSCBS&gt;</span>';
        if (st === 'ALERTA_DFE') return '<span class="badge badge-warn">ALERTA DF-e</span>';
        return '<span class="badge badge-danger">' + esc(st) + '</span>';
      };

      $('xmlAuditResults').innerHTML =
        '<div class="banner ' + (audit.resumo.erros > 0 ? 'banner-warn' : 'banner-success') + '" style="margin-bottom:14px">' +
          '<div>' +
            '<div class="banner-title">' + esc(audit.meta.dfeSigla) + ' nº ' + esc(audit.meta.nNF) + ' (Série ' + esc(audit.meta.serie) + ') &bull; Emissão: ' + esc(audit.meta.dataNota) + '</div>' +
            '<div class="banner-text">Emitente: <strong>' + esc(audit.meta.emitNome) + '</strong> &bull; Total itens: <strong>' + audit.resumo.total + '</strong> | Conformes: <strong>' + audit.resumo.conformes + '</strong> | Erros/Alertas: <strong>' + audit.resumo.erros + '</strong> | Sem grupo IBS/CBS: <strong>' + audit.resumo.semIbsCbs + '</strong></div>' +
          '</div>' +
        '</div>' +
        '<div class="catalog-table-wrap"><table class="data-table"><thead><tr>' +
          '<th>Item</th><th>SKU / Produto</th><th>NCM</th><th>XML (CST / cClass)</th><th>Status</th><th>Diagnóstico &amp; Sugestão</th><th>Ação</th>' +
        '</tr></thead><tbody>' +
        audit.itens.map(function (it) {
          return '<tr>' +
            '<td>' + esc(it.nItem) + '</td>' +
            '<td><code>' + esc(it.cProd) + '</code> — ' + esc(it.xProd) + '</td>' +
            '<td class="mono"><strong>' + esc(it.ncmFormatado) + '</strong></td>' +
            '<td class="mono">' + esc(it.xmlCst) + ' / ' + esc(it.xmlCClass) + '</td>' +
            '<td>' + statusBadge(it.status) + '</td>' +
            '<td>' + esc(it.mensagem) + '</td>' +
            '<td><button class="btn btn-outline btn-xs" data-open-ncm="' + esc(it.ncm) + '" type="button">Consultar</button></td>' +
          '</tr>';
        }).join('') +
        '</tbody></table></div>';
    } catch (err) {
      $('xmlAuditResults').innerHTML = '<div class="banner banner-danger"><div><div class="banner-title">Falha ao auditar XML</div><div class="banner-text">' + esc(err.message) + '</div></div></div>';
    }
  }

  // ==================== CATÁLOGO & LOTE ERP ====================
  function renderCatalog() {
    var list = RTCEngine.getCatalog({
      data: state.prefs.dataVigencia,
      search: $('catSearchInput').value,
      tributo: $('catTributoSelect').value,
      cst: $('catCstSelect').value,
      dfeId: $('catDfeSelect').value,
      anexoOnly: $('catAnexoOnly').checked
    });
    state.catalogResults = list;
    $('catalogSummary').textContent = 'Exibindo ' + list.length + ' classificações tributárias vigentes em ' + state.prefs.dataVigencia + '.';

    if (list.length === 0) {
      $('catalogContainer').innerHTML = '<p style="padding:20px;margin:0;color:var(--text-muted)">Nenhuma classificação encontrada para os filtros selecionados.</p>';
      return;
    }

    $('catalogContainer').innerHTML = '<table class="data-table"><thead><tr>' +
      '<th>Tributo</th><th>CST</th><th>cClassTrib</th><th>Descrição</th><th>Anexo</th><th>Red. CBS</th><th>Red. IBS</th><th>DF-es</th>' +
      '</tr></thead><tbody>' +
      list.map(function (row) {
        var c = row.cls;
        return '<tr class="clickable-row" data-cltr-id="' + c.id + '">' +
          '<td><span class="badge ' + (c.tributo === 'IS' ? 'badge-warn' : 'badge-cst') + '">' + esc(c.tributo === 'IS' ? 'IS' : 'IBS/CBS') + '</span></td>' +
          '<td class="mono"><strong>' + esc(c.cstCd) + '</strong></td>' +
          '<td class="mono"><strong>' + esc(c.cd) + '</strong></td>' +
          '<td>' + esc(c.desc) + '</td>' +
          '<td>' + (c.anexoNum ? 'Anexo ' + esc(c.anexoNum) : (c.temAnexoNcm ? 'Sim' : '—')) + '</td>' +
          '<td>' + formatPct(row.reducoes.cbs) + '</td>' +
          '<td>' + formatPct(row.reducoes.ibs) + '</td>' +
          '<td>' + esc(row.dfes.map(function (d) { return d.sigla; }).join(', ') || '—') + '</td>' +
        '</tr>';
      }).join('') +
    '</tbody></table>';
  }

  function runBatchQuery() {
    var txt = $('batchTextarea').value;
    if (!txt.trim()) {
      showToast('Informe ao menos um NCM ou cole um CSV ERP.');
      return;
    }
    var dfeSigla = $('batchDfeSelect').value;
    var dfeId = getDfeIdBySigla(dfeSigla);
    var data = $('batchDateInput').value || state.prefs.dataVigencia;
    var results = RTCEngine.classifyErpBatch(txt, {
      data: data,
      dfeId: dfeId,
      regrasComplementaresAtivas: state.prefs.regrasComplementaresAtivas !== false,
      companyRules: state.companyRules
    });
    state.batchResults = results;

    $('btnExportBatchCsv').disabled = results.length === 0;
    $('btnExportBatchJson').disabled = results.length === 0;

    $('batchResultsContainer').innerHTML = '<table class="data-table"><thead><tr>' +
      '<th>SKU</th><th>Desc. ERP / Oficial</th><th>NCM</th><th>Enquadramento</th><th>CST / cClassTrib (Revisão)</th><th>Red. CBS / IBS</th><th>IS</th><th>Ação</th>' +
      '</tr></thead><tbody>' +
      results.map(function (r, idx) {
        var isCompPrimary = String(r.status || '').indexOf('COMPLEMENTAR_') === 0;
        var badge = r.status === 'REGRA_EMPRESA'
          ? '<span class="badge badge-permitido">Regra da Empresa</span>'
          : (r.status === 'ANEXO_LC214'
              ? '<span class="badge badge-permitido">Anexo LC 214 (' + r.qtdAnexo + ')</span>'
              : (isCompPrimary
                  ? '<span class="badge badge-comp-' + esc(r.compCategoria || 'MONOFASICO_ART172') + '">' + esc(r.compBadge) + ' (' + r.qtdComp + ')</span>'
                  : (r.status === 'REGRA_GERAL'
                      ? '<span class="badge badge-sugestao">Regra Geral (' + r.qtdGeral + ')</span>'
                      : '<span class="badge badge-danger">' + esc(r.status) + '</span>')));
        if (r.compCondicionalBadge) {
          badge += ' <span class="badge badge-comp-' + esc(r.compCondicionalCategoria) + '">' + esc(r.compCondicionalBadge) + '</span>';
        }
        if (r.ambiguo) {
          badge += ' <span class="badge badge-warn">Revisar (' + r.opcoes.length + ')</span>';
        }

        var cClassCell = r.opcoes && r.opcoes.length > 1
          ? '<select class="select-control select-sm" data-batch-pick="' + idx + '">' +
              r.opcoes.map(function (op) {
                return '<option value="' + esc(op.cd) + '" ' + (op.cd === r.principalCClass ? 'selected' : '') + '>' +
                  esc(op.cstCd + ' / ' + op.cd + ' — ' + op.tag + ' (' + (op.redCbs != null ? op.redCbs + '%' : '0%') + ')') +
                '</option>';
              }).join('') +
            '</select>'
          : '<span class="mono"><strong>' + esc(r.principalCst) + ' / ' + esc(r.principalCClass) + '</strong></span>';

        var isTxt = r.impostoSeletivo
          ? (r.impostoSeletivo.incide ? '<span class="badge badge-warn">IS Ativo</span>' : (r.impostoSeletivo.previstoFuturo ? '<span class="badge badge-neutral">IS 2027</span>' : 'Não'))
          : '—';
        return '<tr>' +
          '<td class="mono">' + esc(r.sku || '—') + '</td>' +
          '<td>' + (r.descErp ? '<strong>' + esc(r.descErp) + '</strong><div style="font-size:11px;color:var(--text-soft)">' + formatNcmDesc(r.descricao) + '</div>' : formatNcmDesc(r.descricao)) + '</td>' +
          '<td class="mono"><strong>' + esc(r.ncmFormatado || r.ncm) + '</strong></td>' +
          '<td>' + badge + '</td>' +
          '<td>' + cClassCell + '</td>' +
          '<td>' + formatPct(r.redCbs) + ' / ' + formatPct(r.redIbs) + '</td>' +
          '<td>' + isTxt + '</td>' +
          '<td>' + (r.status === 'ANEXO_LC214' || isCompPrimary || r.status === 'REGRA_GERAL' || r.status === 'REGRA_EMPRESA'
            ? '<button class="btn btn-outline btn-xs" data-open-ncm="' + esc(r.ncm) + '" type="button">Abrir</button>'
            : '') + '</td>' +
        '</tr>';
      }).join('') +
    '</tbody></table>';
  }

  function renderCompanyRules() {
    var listEl = $('companyRulesList');
    if (state.companyRules.length === 0) {
      listEl.innerHTML = '<p style="color:var(--text-muted);margin:0">Nenhuma regra interna cadastrada. Cadastre acima ou use o Assistente Guiado na consulta por NCM.</p>';
      return;
    }
    listEl.innerHTML = state.companyRules.map(function (r) {
      return '<div class="saved-item">' +
        '<div class="saved-item-top">' +
          '<div>' +
            '<strong class="mono" style="color:var(--primary)">' + esc(RTCEngine.formatNcm(r.ncm)) + '</strong>' +
            (r.sku ? ' &bull; SKU: <code>' + esc(r.sku) + '</code>' : '') +
            ' &rarr; <span class="badge badge-permitido">CST ' + esc(r.cstCd || '—') + ' / ' + esc(r.cClassTrib) + '</span>' +
          '</div>' +
          '<div style="display:flex;gap:6px">' +
            '<button class="btn btn-primary btn-xs" data-open-ncm="' + esc(r.ncm) + '" type="button">Consultar</button>' +
            '<button class="btn btn-ghost btn-xs" data-del-cr="' + esc(r.id) + '" type="button">Excluir</button>' +
          '</div>' +
        '</div>' +
        (r.parecer || r.aprovadoPor
          ? '<div style="font-size:12px;color:var(--text-muted)">' + esc(r.parecer) + (r.aprovadoPor ? ' <em>(' + esc(r.aprovadoPor) + ')</em>' : '') + '</div>'
          : '') +
      '</div>';
    }).join('');
  }

  function renderFavoritesAndHistory() {
    $('favCountBadge').textContent = state.favorites.length + state.companyRules.length;
    renderCompanyRules();

    var favEl = $('favoritesList');
    if (state.favorites.length === 0) {
      favEl.innerHTML = '<p style="color:var(--text-muted);margin:0">Nenhum NCM favoritado ainda. Ao consultar um NCM, clique em <strong>☆ Favoritar</strong>.</p>';
    } else {
      favEl.innerHTML = state.favorites.map(function (f) {
        return '<div class="saved-item">' +
          '<div class="saved-item-top">' +
            '<div><strong class="mono" style="color:var(--primary)">' + esc(RTCEngine.formatNcm(f.ncm)) + '</strong> — ' + formatNcmDesc(f.descricao) + '</div>' +
            '<div style="display:flex;gap:6px">' +
              '<button class="btn btn-primary btn-xs" data-open-ncm="' + esc(f.ncm) + '" type="button">Consultar</button>' +
              '<button class="btn btn-ghost btn-xs" data-del-fav="' + esc(f.ncm) + '" type="button">Remover</button>' +
            '</div>' +
          '</div>' +
          '<input class="input-control" type="text" data-fav-note="' + esc(f.ncm) + '" value="' + esc(f.nota || '') + '" placeholder="Adicionar anotação fiscal (salva automaticamente no IndexedDB)...">' +
        '</div>';
      }).join('');
    }

    var histEl = $('historyList');
    if (state.history.length === 0) {
      histEl.innerHTML = '<p style="color:var(--text-muted);margin:0">Nenhuma consulta registrada neste navegador ainda.</p>';
    } else {
      histEl.innerHTML = state.history.map(function (h) {
        return '<div class="saved-item">' +
          '<div class="saved-item-top">' +
            '<div><strong class="mono" style="color:var(--primary)">' + esc(RTCEngine.formatNcm(h.ncm)) + '</strong> — ' + formatNcmDesc(h.descricao) + '</div>' +
            '<button class="btn btn-outline btn-xs" data-open-ncm="' + esc(h.ncm) + '" type="button">Reabrir</button>' +
          '</div>' +
          '<div style="font-size:12px;color:var(--text-soft);display:flex;gap:10px;flex-wrap:wrap">' +
            '<span>DF-e: ' + esc(h.dfe) + '</span>' +
            '<span>Data: ' + esc(h.data) + '</span>' +
            '<span>Anexo: ' + h.totalAnexos + ' | Geral: ' + h.totalGerais + '</span>' +
          '</div>' +
        '</div>';
      }).join('');
    }
  }

  async function renderStorageStats() {
    var stats = await RTCStorage.getStorageStats();
    var meta = (state.dataset && state.dataset.meta) || {};
    var usageStr = '—';
    if (stats.estimate && stats.estimate.usage != null) {
      usageStr = (stats.estimate.usage / (1024 * 1024)).toFixed(2) + ' MB';
    }

    var cards = [
      { label: 'Mecanismo', value: stats.mode === 'indexeddb' ? 'IndexedDB v2' : 'Memória', sub: stats.dbName },
      { label: 'Versão da Base', value: meta.versaoDb || 'V0074', sub: (meta.dataVersaoDb || '').slice(0, 10) },
      { label: 'Uso Estimado no Navegador', value: usageStr, sub: 'Armazenamento local persistente' },
      { label: 'NCMs Indexados', value: (stats.counts.ncms || 0).toLocaleString('pt-BR'), sub: 'Store: ncms' },
      { label: 'Serviços NBS / LC 116', value: (stats.counts.nbs || 0) + ' / ' + (stats.counts.lc116 || 0), sub: '3.280 vínculos cIndOp' },
      { label: 'Classificações (cClassTrib)', value: stats.counts.classificacoes || 0, sub: 'CSTs: ' + (stats.counts.csts || 0) + ' | Anexos: ' + (stats.counts.anexos || 0) },
      { label: 'Municípios (IBGE)', value: (stats.counts.municipios || 0).toLocaleString('pt-BR'), sub: '28 UFs carregadas' },
      { label: 'Regras Complementares', value: stats.counts.regrasComplementares || 0, sub: '2 SVRS • 16 Art. 172 • 3 Anvisa • 6 Livros • 1 PCD' },
      { label: 'Empresa / Favoritos / Hist.', value: (stats.counts.regrasEmpresa || 0) + ' / ' + (stats.counts.favoritos || 0) + ' / ' + (stats.counts.historico || 0), sub: 'Dados internos persistidos' }
    ];

    $('storageStatsGrid').innerHTML = cards.map(function (c) {
      return '<div class="stat-card">' +
        '<div class="stat-label">' + esc(c.label) + '</div>' +
        '<div class="stat-value">' + esc(c.value) + '</div>' +
        '<div class="stat-sub">' + esc(c.sub) + '</div>' +
      '</div>';
    }).join('');

    $('pwaStatusBox').innerHTML = '<div><div class="banner-title">Modo Offline / PWA</div><div class="banner-text">' + esc(state.swStatus) + '</div></div><span class="badge badge-cst">PWA</span>';
  }

  function switchTab(tabName) {
    document.querySelectorAll('.nav-tab').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-tab') === tabName);
    });
    document.querySelectorAll('.tab-panel').forEach(function (panel) {
      panel.classList.toggle('active', panel.id === 'tab-' + tabName);
    });
    if (tabName === 'catalogo') renderCatalog();
    if (tabName === 'base') renderStorageStats();
    if (tabName === 'favoritos') renderFavoritesAndHistory();
  }

  function syncDfePills() {
    document.querySelectorAll('#dfePills .pill').forEach(function (p) {
      p.classList.toggle('active', p.getAttribute('data-dfe') === state.prefs.dfe);
    });
  }

  function syncViewModePills() {
    $('btnViewCartoes').classList.toggle('active', state.prefs.viewMode === 'cartoes');
    $('btnViewTabela').classList.toggle('active', state.prefs.viewMode === 'tabela');
  }

  async function handleJsonImportFile(file) {
    if (!file) return;
    var feedback = $('importFeedback');
    var diffBox = $('importDiffBox');
    feedback.classList.remove('hidden', 'banner-danger', 'banner-success');
    diffBox.classList.add('hidden');
    try {
      var text = await file.text();
      var parsed = JSON.parse(text);
      var res = await RTCStorage.importDatasetJson(parsed);
      state.dataset = res.dataset;
      RTCEngine.init(state.dataset);
      state.favorites = await RTCStorage.listFavorites();
      state.history = await RTCStorage.listHistory();
      state.companyRules = await RTCStorage.listCompanyRules();
      updateHeaderStorageBadge();
      populateActorAndCstSelects();
      renderStorageStats();
      renderFavoritesAndHistory();
      renderCatalog();
      feedback.classList.add('banner-success');
      feedback.textContent = res.message;
      if (res.diff) {
        diffBox.innerHTML = '<div class="banner banner-info"><div>' +
          '<div class="banner-title">Relatório de Diferenças (' + esc(res.diff.oldVersao) + ' &rarr; ' + esc(res.diff.newVersao) + ')</div>' +
          '<div class="banner-text">NCMs adicionados: <strong>' + res.diff.ncmsAdicionados + '</strong> | removidos: <strong>' + res.diff.ncmsRemovidos + '</strong> &bull; cClassTrib adicionados: <strong>' + res.diff.cClassAdicionados + '</strong> | alterados: <strong>' + res.diff.cClassAlterados + '</strong> | removidos: <strong>' + res.diff.cClassRemovidos + '</strong></div>' +
        '</div></div>';
        diffBox.classList.remove('hidden');
      }
      showToast(res.message);
    } catch (err) {
      feedback.classList.add('banner-danger');
      feedback.textContent = 'Erro na importação: ' + err.message;
    }
  }

  function bindEvents() {
    document.querySelectorAll('.nav-tab').forEach(function (btn) {
      btn.addEventListener('click', function () {
        switchTab(btn.getAttribute('data-tab'));
      });
    });

    $('btnThemeToggle').addEventListener('click', function () {
      var next = state.prefs.theme === 'dark' ? 'light' : 'dark';
      state.prefs = RTCStorage.savePrefs({ theme: next });
      applyTheme(next);
    });

    $('ncmSearchForm').addEventListener('submit', function (e) {
      e.preventDefault();
      runNcmQuery();
    });

    $('ncmInput').addEventListener('input', function (e) {
      $('btnClearInput').classList.toggle('hidden', !e.target.value);
      renderAutocomplete(e.target.value);
    });

    $('ncmInput').addEventListener('keydown', function (e) {
      var dd = $('ncmAutocomplete');
      if (dd.classList.contains('hidden') || state.acItems.length === 0) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        state.acIndex = Math.min(state.acIndex + 1, state.acItems.length - 1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        state.acIndex = Math.max(state.acIndex - 1, 0);
      } else if (e.key === 'Enter' && state.acIndex >= 0) {
        e.preventDefault();
        var picked = state.acItems[state.acIndex];
        if (picked) runNcmQuery(picked.cd);
        return;
      } else if (e.key === 'Escape') {
        dd.classList.add('hidden');
        return;
      } else {
        return;
      }
      dd.querySelectorAll('.ac-item').forEach(function (el, idx) {
        el.classList.toggle('selected', idx === state.acIndex);
      });
    });

    $('btnClearInput').addEventListener('click', function () {
      $('ncmInput').value = '';
      $('btnClearInput').classList.add('hidden');
      $('ncmAutocomplete').classList.add('hidden');
      $('ncmInput').focus();
    });

    $('ncmAutocomplete').addEventListener('click', function (e) {
      var item = e.target.closest('.ac-item[data-cd]');
      if (item) runNcmQuery(item.getAttribute('data-cd'));
    });

    document.addEventListener('click', function (e) {
      if (!e.target.closest('.search-input-wrap')) {
        $('ncmAutocomplete').classList.add('hidden');
      }
    });

    // Global keyboard shortcuts: / and Ctrl+K
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        $('detailModal').classList.add('hidden');
        $('ncmAutocomplete').classList.add('hidden');
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        switchTab('consulta');
        $('ncmInput').focus();
        $('ncmInput').select();
        return;
      }
      if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test((document.activeElement && document.activeElement.tagName) || '')) {
        e.preventDefault();
        switchTab('consulta');
        $('ncmInput').focus();
      }
    });

    document.querySelectorAll('.chip-example').forEach(function (chip) {
      chip.addEventListener('click', function () {
        runNcmQuery(chip.getAttribute('data-ncm'));
      });
    });

    $('dfePills').addEventListener('click', function (e) {
      var btn = e.target.closest('.pill[data-dfe]');
      if (!btn) return;
      state.prefs = RTCStorage.savePrefs({ dfe: btn.getAttribute('data-dfe') });
      syncDfePills();
      if (state.currentResult) runNcmQuery($('ncmInput').value, true);
    });

    $('dataVigenciaInput').addEventListener('change', function (e) {
      state.prefs = RTCStorage.savePrefs({ dataVigencia: e.target.value || '2026-11-30' });
      populateActorAndCstSelects();
      if (state.currentResult) runNcmQuery($('ncmInput').value, true);
    });

    $('chkApenasAnexo').addEventListener('change', function (e) {
      state.prefs = RTCStorage.savePrefs({ apenasComAnexo: !!e.target.checked });
      if (state.currentResult && state.currentResult.status === 'ok') renderConsultaResult(state.currentResult);
    });

    $('chkDestaqueMono').addEventListener('change', function (e) {
      var val = !!e.target.checked;
      state.prefs = RTCStorage.savePrefs({ regrasComplementaresAtivas: val, destaqueMonofasico: val });
      if (state.currentResult && state.currentResult.status === 'ok') renderConsultaResult(state.currentResult);
    });

    $('btnViewCartoes').addEventListener('click', function () {
      state.prefs = RTCStorage.savePrefs({ viewMode: 'cartoes' });
      syncViewModePills();
      if (state.currentResult && state.currentResult.status === 'ok') renderConsultaResult(state.currentResult);
    });

    $('btnViewTabela').addEventListener('click', function () {
      state.prefs = RTCStorage.savePrefs({ viewMode: 'tabela' });
      syncViewModePills();
      if (state.currentResult && state.currentResult.status === 'ok') renderConsultaResult(state.currentResult);
    });

    $('selectFornecedor').addEventListener('change', function (e) {
      state.selectedFornecedor = e.target.value;
      if (state.currentResult) runNcmQuery($('ncmInput').value, true);
    });
    $('selectAdquirente').addEventListener('change', function (e) {
      state.selectedAdquirente = e.target.value;
      if (state.currentResult) runNcmQuery($('ncmInput').value, true);
    });
    $('selectCstFilter').addEventListener('change', function (e) {
      state.selectedCstFilter = e.target.value;
      if (state.currentResult) runNcmQuery($('ncmInput').value, true);
    });
    $('reducaoFilterGroup').addEventListener('click', function (e) {
      var btn = e.target.closest('.pill[data-red]');
      if (!btn) return;
      state.selectedReducaoFilter = btn.getAttribute('data-red');
      $('reducaoFilterGroup').querySelectorAll('.pill').forEach(function (p) { p.classList.toggle('active', p === btn); });
      if (state.currentResult) runNcmQuery($('ncmInput').value, true);
    });
    $('btnLimparFiltros').addEventListener('click', function () {
      state.selectedFornecedor = '';
      state.selectedAdquirente = '';
      state.selectedCstFilter = '';
      state.selectedReducaoFilter = '';
      $('selectFornecedor').value = '';
      $('selectAdquirente').value = '';
      $('selectCstFilter').value = '';
      $('reducaoFilterGroup').querySelectorAll('.pill').forEach(function (p) { p.classList.toggle('active', p.getAttribute('data-red') === ''); });
      if (state.currentResult) runNcmQuery($('ncmInput').value, true);
    });

    $('consultaResultsArea').addEventListener('click', function (e) {
      var pick = e.target.closest('[data-pick-ncm]');
      if (pick) { runNcmQuery(pick.getAttribute('data-pick-ncm')); return; }
      var card = e.target.closest('[data-cltr-id]');
      if (card) openDetailModal(card.getAttribute('data-cltr-id'));
    });

    // Services tab
    $('serviceSearchForm').addEventListener('submit', function (e) {
      e.preventDefault();
      runServiceQuery();
    });
    document.querySelectorAll('.chip-service').forEach(function (c) {
      c.addEventListener('click', function () { runServiceQuery(c.getAttribute('data-svc')); });
    });
    $('serviceResultsArea').addEventListener('click', function (e) {
      var pick = e.target.closest('[data-pick-svc]');
      if (pick) { runServiceQuery(pick.getAttribute('data-pick-svc')); return; }
      var row = e.target.closest('[data-cltr-id]');
      if (row) openDetailModal(row.getAttribute('data-cltr-id'));
    });

    // XML Audit tab
    $('btnLoadSampleXml').addEventListener('click', function () {
      if (window.RTCXmlTools) {
        $('xmlTextarea').value = window.RTCXmlTools.SAMPLE_NFE_XML;
        runXmlAudit();
      }
    });
    $('btnAuditXml').addEventListener('click', runXmlAudit);
    $('xmlFileInput').addEventListener('change', async function (e) {
      var file = e.target.files[0];
      if (!file) return;
      $('xmlTextarea').value = await file.text();
      runXmlAudit();
    });
    $('xmlAuditResults').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-open-ncm]');
      if (btn) {
        switchTab('consulta');
        runNcmQuery(btn.getAttribute('data-open-ncm'));
      }
    });

    // Catalog tab
    $('catalogContainer').addEventListener('click', function (e) {
      var row = e.target.closest('[data-cltr-id]');
      if (row) openDetailModal(row.getAttribute('data-cltr-id'));
    });
    ['catSearchInput', 'catTributoSelect', 'catCstSelect', 'catDfeSelect', 'catAnexoOnly'].forEach(function (id) {
      $(id).addEventListener(id === 'catSearchInput' ? 'input' : 'change', renderCatalog);
    });
    $('btnExportCatalogCsv').addEventListener('click', function () {
      var csv = toCsv(state.catalogResults, [
        { label: 'Tributo', get: function (r) { return r.cls.tributo; } },
        { label: 'CST', get: function (r) { return r.cls.cstCd; } },
        { label: 'cClassTrib', get: function (r) { return r.cls.cd; } },
        { label: 'Descricao', get: function (r) { return r.cls.desc; } },
        { label: 'Anexo', get: function (r) { return r.cls.anexoNum || ''; } },
        { label: 'Red_CBS', get: function (r) { return r.reducoes.cbs != null ? r.reducoes.cbs : ''; } },
        { label: 'Red_IBS', get: function (r) { return r.reducoes.ibs != null ? r.reducoes.ibs : ''; } }
      ]);
      downloadFile('catalogo-cclasstrib-rtc.csv', csv, 'text/csv;charset=utf-8');
    });
    $('btnExportCatalogJson').addEventListener('click', function () {
      downloadFile('catalogo-cclasstrib-rtc.json', JSON.stringify(state.catalogResults, null, 2), 'application/json;charset=utf-8');
    });

    // Batch / ERP CSV
    $('btnBatchExample').addEventListener('click', function () {
      $('batchTextarea').value = '10063021\n27111910\n27160000\n96190000\n30049099\n49019900\n22021000\n84713012';
    });
    $('btnBatchErpExample').addEventListener('click', function () {
      $('batchTextarea').value = [
        'SKU;Descricao;NCM',
        'ARZ-001;Arroz Branco Tipo 1 5kg;10063021',
        'GLP-P13;Gas de Cozinha Botijao P13;27111910',
        'ABS-008;Absorvente Higienico Noturno;96190000',
        'MED-500;Dipirona Comprimidos 500mg;30049099',
        'LIV-010;Livro Tecnico Reforma Tributaria;49019900',
        'NBK-I5;Notebook Corporativo 15pol;84713012'
      ].join('\n');
    });
    $('btnRunBatch').addEventListener('click', runBatchQuery);
    $('batchFileInput').addEventListener('change', async function (e) {
      var file = e.target.files[0];
      if (!file) return;
      $('batchTextarea').value = await file.text();
      runBatchQuery();
    });
    $('batchResultsContainer').addEventListener('change', function (e) {
      var sel = e.target.closest('[data-batch-pick]');
      if (!sel) return;
      var idx = Number(sel.getAttribute('data-batch-pick'));
      var row = state.batchResults[idx];
      if (!row || !row.opcoes) return;
      var chosen = row.opcoes.find(function (o) { return o.cd === sel.value; });
      if (chosen) {
        row.principalCst = chosen.cstCd;
        row.principalCClass = chosen.cd;
        row.principalDesc = chosen.desc;
        row.redCbs = chosen.redCbs;
        row.redIbs = chosen.redIbs;
        showToast('Item ' + (row.sku || row.ncmFormatado) + ' atualizado para ' + chosen.cd);
      }
    });
    $('batchResultsContainer').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-open-ncm]');
      if (btn) {
        switchTab('consulta');
        runNcmQuery(btn.getAttribute('data-open-ncm'));
      }
    });
    $('btnExportBatchCsv').addEventListener('click', function () {
      var csv = toCsv(state.batchResults, [
        { label: 'SKU', get: function (r) { return r.sku || ''; } },
        { label: 'Descricao_ERP', get: function (r) { return r.descErp || ''; } },
        { label: 'NCM', get: function (r) { return r.ncm; } },
        { label: 'Status', get: function (r) { return r.status; } },
        { label: 'Ambiguo_Revisar', get: function (r) { return r.ambiguo ? 'SIM' : 'NAO'; } },
        { label: 'CST_Selecionado', get: function (r) { return r.principalCst; } },
        { label: 'cClassTrib_Selecionado', get: function (r) { return r.principalCClass; } },
        { label: 'Red_CBS_Pct', get: function (r) { return r.redCbs != null ? r.redCbs : ''; } },
        { label: 'Red_IBS_Pct', get: function (r) { return r.redIbs != null ? r.redIbs : ''; } }
      ]);
      downloadFile('lote-erp-classificado.csv', csv, 'text/csv;charset=utf-8');
    });
    $('btnExportBatchJson').addEventListener('click', function () {
      downloadFile('lote-erp-classificado.json', JSON.stringify(state.batchResults, null, 2), 'application/json;charset=utf-8');
    });

    // Company Rules & Favorites & History
    $('companyRuleForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      var ncm = RTCEngine.normalizeNcm($('crNcm').value);
      var cClass = $('crCClass').value.trim();
      if (ncm.length !== 8 || !cClass) {
        showToast('Informe NCM com 8 dígitos e cClassTrib.');
        return;
      }
      var matchCls = (state.dataset.classificacoes || []).find(function (c) { return c.tributo === 'IBS_CBS' && c.cd === cClass; });
      state.companyRules = await RTCStorage.saveCompanyRule({
        ncm: ncm,
        sku: $('crSku').value,
        cstCd: matchCls ? matchCls.cstCd : '',
        cClassTrib: cClass,
        aprovadoPor: $('crAprovado').value,
        parecer: $('crParecer').value
      });
      $('companyRuleForm').reset();
      renderFavoritesAndHistory();
      renderStorageStats();
      showToast('Regra da empresa salva no IndexedDB!');
    });

    $('tab-favoritos').addEventListener('click', async function (e) {
      var openBtn = e.target.closest('[data-open-ncm]');
      if (openBtn) {
        switchTab('consulta');
        runNcmQuery(openBtn.getAttribute('data-open-ncm'));
        return;
      }
      var delCr = e.target.closest('[data-del-cr]');
      if (delCr) {
        state.companyRules = await RTCStorage.deleteCompanyRule(delCr.getAttribute('data-del-cr'));
        renderFavoritesAndHistory();
        renderStorageStats();
        showToast('Regra da empresa removida.');
        return;
      }
      var delBtn = e.target.closest('[data-del-fav]');
      if (delBtn) {
        state.favorites = await RTCStorage.removeFavorite(delBtn.getAttribute('data-del-fav'));
        renderFavoritesAndHistory();
        renderStorageStats();
        showToast('Favorito removido.');
      }
    });

    $('tab-favoritos').addEventListener('change', async function (e) {
      var noteInput = e.target.closest('[data-fav-note]');
      if (!noteInput) return;
      var ncm = noteInput.getAttribute('data-fav-note');
      var fav = state.favorites.find(function (f) { return f.ncm === ncm; });
      if (fav) {
        state.favorites = await RTCStorage.saveFavorite({
          ncm: fav.ncm,
          descricao: fav.descricao,
          nota: noteInput.value,
          criadoEm: fav.criadoEm
        });
        showToast('Anotação salva no IndexedDB.');
      }
    });

    $('btnClearHistory').addEventListener('click', async function () {
      state.history = await RTCStorage.clearHistory();
      renderFavoritesAndHistory();
      renderStorageStats();
      showToast('Histórico limpo.');
    });

    // Storage tab
    $('btnExportBackup').addEventListener('click', async function () {
      var backup = await RTCStorage.exportFullBackup();
      downloadFile('rtc-classifica-backup.json', JSON.stringify(backup), 'application/json;charset=utf-8');
      showToast('Backup completo exportado.');
    });

    $('btnResetSeed').addEventListener('click', async function () {
      state.dataset = await RTCStorage.resetToOfficialSeed();
      RTCEngine.init(state.dataset);
      updateHeaderStorageBadge();
      populateActorAndCstSelects();
      renderStorageStats();
      renderCatalog();
      showToast('Base oficial restaurada no IndexedDB.');
    });

    $('importJsonInput').addEventListener('change', function (e) {
      handleJsonImportFile(e.target.files[0]);
    });

    var dz = $('importDropzone');
    dz.addEventListener('dragover', function (e) { e.preventDefault(); dz.classList.add('dragover'); });
    dz.addEventListener('dragleave', function () { dz.classList.remove('dragover'); });
    dz.addEventListener('drop', function (e) {
      e.preventDefault();
      dz.classList.remove('dragover');
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
        handleJsonImportFile(e.dataTransfer.files[0]);
      }
    });

    $('btnCloseModal').addEventListener('click', function () { $('detailModal').classList.add('hidden'); });
    $('detailModal').addEventListener('click', function (e) {
      if (e.target === $('detailModal')) $('detailModal').classList.add('hidden');
    });
  }

  function registerPwa() {
    if (!('serviceWorker' in navigator)) {
      state.swStatus = 'Service Worker não suportado neste navegador.';
      return;
    }
    if (window.location.protocol !== 'http:' && window.location.protocol !== 'https:') {
      state.swStatus = 'Modo arquivo local (file://) — dados já operam offline via IndexedDB; execute via http://localhost:8765 para instalar como PWA.';
      return;
    }
    navigator.serviceWorker.register('./sw.js').then(function () {
      state.swStatus = 'Service Worker ativo — o aplicativo está pronto para instalação como PWA e funcionamento 100% offline.';
      renderStorageStats();
    }).catch(function (err) {
      state.swStatus = 'Service Worker indisponível (' + err.message + ').';
    });
  }

  async function bootstrap() {
    state.prefs = RTCStorage.loadPrefs();
    var hashParams = readHashParams();
    if (hashParams) {
      if (hashParams.dfe) state.prefs.dfe = hashParams.dfe;
      if (hashParams.data) state.prefs.dataVigencia = hashParams.data;
    }

    applyTheme(state.prefs.theme);
    $('dataVigenciaInput').value = state.prefs.dataVigencia;
    $('batchDateInput').value = state.prefs.dataVigencia;
    $('chkApenasAnexo').checked = !!state.prefs.apenasComAnexo;
    $('chkDestaqueMono').checked = state.prefs.regrasComplementaresAtivas !== false;
    syncDfePills();
    syncViewModePills();

    try {
      state.dataset = await RTCStorage.init(function (pct, msg) {
        $('bootProgressBar').style.width = pct + '%';
        $('bootPercent').textContent = pct + '%';
        $('bootMessage').textContent = msg;
      });
      RTCEngine.init(state.dataset);
      state.favorites = await RTCStorage.listFavorites();
      state.history = await RTCStorage.listHistory();
      state.companyRules = await RTCStorage.listCompanyRules();

      updateHeaderStorageBadge();
      populateActorAndCstSelects();
      renderFavoritesAndHistory();
      registerPwa();
      await renderStorageStats();
      bindEvents();

      $('bootOverlay').classList.add('hidden');

      var initialNcm = (hashParams && hashParams.ncm) ? hashParams.ncm : state.prefs.lastNcm;
      if (initialNcm) {
        runNcmQuery(initialNcm, true);
      }
    } catch (err) {
      $('bootMessage').textContent = 'Erro ao inicializar base: ' + err.message;
      console.error(err);
    }
  }

  document.addEventListener('DOMContentLoaded', bootstrap);
})(typeof window !== 'undefined' ? window : this);
