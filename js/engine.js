(function (global) {
  'use strict';

  var _ds = null;
  var _ncmByCd = new Map();
  var _ncms8 = [];
  var _ncmComAnexoSet = new Set();
  var _cstById = new Map();
  var _anexoById = new Map();
  var _dfeById = new Map();
  var _atorById = new Map();
  var _grupoAtorById = new Map();
  var _ncmAplicavelByCltr = new Map();
  var _excByNcmaId = new Map();
  var _excAdValByAavp = new Map();
  var _excAdRemByAarp = new Map();
  var _compExactMap = new Map();
  var _compPrefixRules = [];
  var _nbsByCd = new Map();
  var _nbsList = [];
  var _lc116ByCd = new Map();
  var _lc116List = [];
  var _indOpById = new Map();
  var _cnilByNbs = new Map();
  var _cnilByLc = new Map();
  var _nbsAplicavelByCltr = new Map();
  var _clsById = new Map();
  var _tipoRbSnByCd = new Map();
  var _ufByCd = new Map();
  var _municipiosByUf = new Map();

  function stripAccents(str) {
    if (!str) return '';
    return String(str)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  }

  function normalizeNcm(input) {
    return String(input || '').replace(/\D+/g, '');
  }

  function formatNcm(cd) {
    var s = String(cd || '');
    if (s.length === 8) return s.slice(0, 4) + '.' + s.slice(4, 6) + '.' + s.slice(6, 8);
    if (s.length === 7) return s.slice(0, 4) + '.' + s.slice(4, 6) + '.' + s.slice(6, 7);
    if (s.length === 6) return s.slice(0, 4) + '.' + s.slice(4, 6);
    if (s.length === 4) return s.slice(0, 2) + '.' + s.slice(2, 4);
    return s;
  }

  function isVigente(ini, fim, data) {
    var d = String(data || '').slice(0, 10);
    if (!d) return true;
    var i = ini ? String(ini).slice(0, 10) : null;
    var f = fim ? String(fim).slice(0, 10) : null;
    if (i && d < i) return false;
    if (f && d > f) return false;
    return true;
  }

  function init(dataset) {
    _ds = dataset;
    _ncmByCd = new Map();
    _ncms8 = [];
    _ncmComAnexoSet = new Set();
    _cstById = new Map();
    _anexoById = new Map();
    _dfeById = new Map();
    _atorById = new Map();
    _grupoAtorById = new Map();
    _ncmAplicavelByCltr = new Map();
    _excByNcmaId = new Map();
    _excAdValByAavp = new Map();
    _excAdRemByAarp = new Map();
    _compExactMap = new Map();
    _compPrefixRules = [];
    _nbsByCd = new Map();
    _nbsList = [];
    _lc116ByCd = new Map();
    _lc116List = [];
    _indOpById = new Map();
    _cnilByNbs = new Map();
    _cnilByLc = new Map();
    _nbsAplicavelByCltr = new Map();
    _clsById = new Map();
    _tipoRbSnByCd = new Map();
    _ufByCd = new Map();
    _municipiosByUf = new Map();

    (dataset.classificacoes || []).forEach(function (c) { _clsById.set(c.id, c); });
    (dataset.tipoRbSn || []).forEach(function (t) { _tipoRbSnByCd.set(t.cd, t); });
    (dataset.ufs || []).forEach(function (u) { _ufByCd.set(u.cd, u); });
    (dataset.municipios || []).forEach(function (m) {
      var ufCd = m[1];
      var arr = _municipiosByUf.get(ufCd);
      if (!arr) { arr = []; _municipiosByUf.set(ufCd, arr); }
      arr.push({ cd: m[0], ufCd: ufCd, nome: m[2] });
    });

    (dataset.nbs || []).forEach(function (n) {
      _nbsByCd.set(n.cd, n);
      _nbsList.push({
        cd: n.cd,
        desc: n.desc || '',
        normDesc: stripAccents(n.desc || ''),
        lc116: n.lc116 || null,
        ini: n.ini || null,
        fim: n.fim || null
      });
    });

    (dataset.lc116 || []).forEach(function (l) {
      _lc116ByCd.set(l.cd, l);
      _lc116List.push({
        cd: l.cd,
        desc: l.desc || '',
        normDesc: stripAccents(l.desc || ''),
        ini: l.ini || null,
        fim: l.fim || null
      });
    });

    (dataset.indOp || []).forEach(function (io) { _indOpById.set(io.id, io); });
    (dataset.nbsAplicavel || []).forEach(function (na) {
      var arr = _nbsAplicavelByCltr.get(na.cltrId);
      if (!arr) { arr = []; _nbsAplicavelByCltr.set(na.cltrId, arr); }
      arr.push(na);
    });

    (dataset.classifNbsIndopLc || []).forEach(function (row) {
      if (row.nbs) {
        var byN = _cnilByNbs.get(row.nbs);
        if (!byN) { byN = []; _cnilByNbs.set(row.nbs, byN); }
        byN.push(row);
      }
      if (row.lc) {
        var byL = _cnilByLc.get(row.lc);
        if (!byL) { byL = []; _cnilByLc.set(row.lc, byL); }
        byL.push(row);
      }
    });

    (dataset.regrasComplementares || []).forEach(function (r) {
      if (!r || !r.ncm) return;
      if (r.matchType === 'prefix') {
        _compPrefixRules.push(r);
      } else {
        var arr = _compExactMap.get(r.ncm);
        if (!arr) {
          arr = [];
          _compExactMap.set(r.ncm, arr);
        }
        arr.push(r);
      }
    });

    var ncms = dataset.ncms || [];
    for (var i = 0; i < ncms.length; i++) {
      var n = ncms[i];
      _ncmByCd.set(n.cd, n);
      if (n.cd && n.cd.length === 8) {
        _ncms8.push({
          cd: n.cd,
          desc: n.desc || '',
          normDesc: stripAccents(n.desc || ''),
          ini: n.ini || null,
          fim: n.fim || null
        });
      }
    }

    (dataset.csts || []).forEach(function (c) { _cstById.set(c.id, c); });
    (dataset.anexos || []).forEach(function (a) { _anexoById.set(a.id, a); });
    (dataset.tiposDfe || []).forEach(function (d) { _dfeById.set(d.id, d); });
    (dataset.atores || []).forEach(function (a) { _atorById.set(a.id, a); });
    (dataset.gruposAtor || []).forEach(function (g) { _grupoAtorById.set(g.id, g); });

    (dataset.ncmAplicavel || []).forEach(function (na) {
      var arr = _ncmAplicavelByCltr.get(na.cltrId);
      if (!arr) {
        arr = [];
        _ncmAplicavelByCltr.set(na.cltrId, arr);
      }
      arr.push(na);
    });

    (dataset.excecaoNcmAplicavel || []).forEach(function (ex) {
      var arr = _excByNcmaId.get(ex.ncmaId);
      if (!arr) {
        arr = [];
        _excByNcmaId.set(ex.ncmaId, arr);
      }
      arr.push(ex);
    });

    // Precompute which 8-digit NCMs match at least one NCM_APLICAVEL prefix (for UI badge)
    var prefixSet = new Set();
    (dataset.ncmAplicavel || []).forEach(function (na) {
      if (na.ncm) prefixSet.add(na.ncm);
    });
    for (var j = 0; j < _ncms8.length; j++) {
      var cd = _ncms8[j].cd;
      for (var len = 1; len <= 8; len++) {
        if (prefixSet.has(cd.slice(0, len))) {
          _ncmComAnexoSet.add(cd);
          break;
        }
      }
    }

    var isData = dataset.impostoSeletivo || {};
    (isData.excecaoAdValorem || []).forEach(function (ex) {
      var arr = _excAdValByAavp.get(ex.aavpId);
      if (!arr) {
        arr = [];
        _excAdValByAavp.set(ex.aavpId, arr);
      }
      arr.push(ex);
    });
    (isData.excecaoAdRem || []).forEach(function (ex) {
      var arr = _excAdRemByAarp.get(ex.aarpId);
      if (!arr) {
        arr = [];
        _excAdRemByAarp.set(ex.aarpId, arr);
      }
      arr.push(ex);
    });
  }

  function findComplementaryRules(ncm8) {
    var out = [];
    var exact = _compExactMap.get(ncm8);
    if (exact && exact.length > 0) {
      for (var i = 0; i < exact.length; i++) out.push(exact[i]);
    }
    for (var j = 0; j < _compPrefixRules.length; j++) {
      var r = _compPrefixRules[j];
      if (ncm8.startsWith(r.ncm)) out.push(r);
    }
    return out;
  }

  function getComplementaryBadge(ncm8) {
    var rules = findComplementaryRules(ncm8);
    if (rules.length === 0) return null;
    return {
      categoria: rules[0].categoria,
      label: rules[0].badge
    };
  }

  function getNcmHierarchy(ncm8, data) {
    var levels = [
      { len: 2, label: 'Capítulo' },
      { len: 4, label: 'Posição' },
      { len: 6, label: 'Subposição' },
      { len: 7, label: 'Item' },
      { len: 8, label: 'Subitem' }
    ];
    var out = [];
    for (var i = 0; i < levels.length; i++) {
      var lv = levels[i];
      var code = ncm8.slice(0, lv.len);
      var row = _ncmByCd.get(code);
      if (row && isVigente(row.ini, row.fim, data)) {
        out.push({
          nivel: lv.label,
          codigo: code,
          codigoFormatado: formatNcm(code),
          descricao: row.desc,
          ini: row.ini,
          fim: row.fim
        });
      }
    }
    return out;
  }

  function searchNcmSuggestions(query, data, limit) {
    var max = limit || 20;
    var qRaw = String(query || '').trim();
    if (!qRaw) return [];

    var digits = normalizeNcm(qRaw);
    var isNumericSearch = digits.length > 0 && /^[\d.\-\s]+$/.test(qRaw);
    var results = [];

    if (isNumericSearch) {
      // Exact match first, then prefix matches
      for (var i = 0; i < _ncms8.length; i++) {
        var item = _ncms8[i];
        if (!isVigente(item.ini, item.fim, data)) continue;
        if (item.cd.startsWith(digits)) {
          results.push({
            cd: item.cd,
            cdFormatado: formatNcm(item.cd),
            desc: item.desc,
            temAnexo: _ncmComAnexoSet.has(item.cd),
            badgeComplementar: getComplementaryBadge(item.cd),
            exact: item.cd === digits
          });
          if (results.length >= max) break;
        }
      }
      // If no 8-digit match, also check shorter NCM prefix match (e.g., 1006)
      if (results.length === 0 && _ncmByCd.has(digits)) {
        var shortRow = _ncmByCd.get(digits);
        if (isVigente(shortRow.ini, shortRow.fim, data)) {
          results.push({
            cd: shortRow.cd,
            cdFormatado: formatNcm(shortRow.cd),
            desc: shortRow.desc,
            temAnexo: false,
            isPrefixo: true
          });
        }
      }
      return results;
    }

    var terms = stripAccents(qRaw).split(/\s+/).filter(Boolean);
    if (terms.length === 0) return [];

    for (var j = 0; j < _ncms8.length; j++) {
      var n = _ncms8[j];
      if (!isVigente(n.ini, n.fim, data)) continue;
      // Include parent position description for richer text matching (e.g. "arroz polido", "notebook")
      var pos = _ncmByCd.get(n.cd.slice(0, 4));
      var subpos = _ncmByCd.get(n.cd.slice(0, 6));
      var combined = n.normDesc + ' ' + (pos ? stripAccents(pos.desc) : '') + ' ' + (subpos ? stripAccents(subpos.desc) : '');

      var matchAll = true;
      for (var t = 0; t < terms.length; t++) {
        if (combined.indexOf(terms[t]) === -1) {
          matchAll = false;
          break;
        }
      }
      if (matchAll) {
        results.push({
          cd: n.cd,
          cdFormatado: formatNcm(n.cd),
          desc: n.desc,
          contexto: pos ? pos.desc : '',
          temAnexo: _ncmComAnexoSet.has(n.cd),
          badgeComplementar: getComplementaryBadge(n.cd)
        });
        if (results.length >= max) break;
      }
    }
    return results;
  }

  function getActiveReducoes(cls, data) {
    var cbs = null;
    var ibsUf = null;
    var ibsMun = null;
    var reds = cls.reducoes || [];
    for (var i = 0; i < reds.length; i++) {
      var r = reds[i];
      if (!isVigente(r.ini, r.fim, data)) continue;
      if (r.tbtoId === 2) cbs = r.valor;
      else if (r.tbtoId === 3) ibsUf = r.valor;
      else if (r.tbtoId === 4) ibsMun = r.valor;
    }
    var ibs = ibsUf !== null ? ibsUf : ibsMun;
    return { cbs: cbs, ibsUf: ibsUf, ibsMun: ibsMun, ibs: ibs };
  }

  function getAliquotasReferencia(data) {
    var list = _ds ? (_ds.aliquotasReferencia || []) : [];
    var cbs = null;
    var ibsUf = null;
    var ibsMun = null;
    var usedFallback = false;

    for (var i = 0; i < list.length; i++) {
      var r = list[i];
      if (!isVigente(r.ini, r.fim, data)) continue;
      if (r.tbtoId === 2) cbs = r.valor;
      else if (r.tbtoId === 3) ibsUf = r.valor;
      else if (r.tbtoId === 4) ibsMun = r.valor;
    }

    if (cbs === null && ibsUf === null && list.length > 0) {
      usedFallback = true;
      for (var j = 0; j < list.length; j++) {
        var r2 = list[j];
        if (r2.tbtoId === 2 && cbs === null) cbs = r2.valor;
        else if (r2.tbtoId === 3 && ibsUf === null) ibsUf = r2.valor;
        else if (r2.tbtoId === 4 && ibsMun === null) ibsMun = r2.valor;
      }
    }

    return {
      cbs: cbs !== null ? cbs : 0.9,
      ibsUf: ibsUf !== null ? ibsUf : 0.1,
      ibsMun: ibsMun !== null ? ibsMun : 0.0,
      usedFallback: usedFallback
    };
  }

  function matchesDfe(cls, dfeId, data) {
    if (!dfeId) return true;
    var dfes = cls.dfes || [];
    for (var i = 0; i < dfes.length; i++) {
      var d = dfes[i];
      if (d.tpdfId === dfeId && isVigente(d.ini, d.fim, data)) {
        return true;
      }
    }
    return false;
  }

  function matchesAtores(cls, fornecedorId, adquirenteId, data) {
    var atores = cls.atores || [];
    if (fornecedorId) {
      var temAlgumFornecedor = false;
      var temFornecedorMatch = false;
      for (var i = 0; i < atores.length; i++) {
        var a = atores[i];
        if (a.papel === 'Fornecedor' && isVigente(a.ini, a.fim, data)) {
          temAlgumFornecedor = true;
          if (a.atorId === fornecedorId) temFornecedorMatch = true;
        }
      }
      if (temAlgumFornecedor && !temFornecedorMatch) return false;
    }

    if (adquirenteId) {
      var temAlgumAdquirente = false;
      var temAdquirenteMatch = false;
      for (var j = 0; j < atores.length; j++) {
        var b = atores[j];
        if (b.papel === 'Adquirente' && isVigente(b.ini, b.fim, data)) {
          temAlgumAdquirente = true;
          if (b.atorId === adquirenteId) temAdquirenteMatch = true;
        }
      }
      if (temAlgumAdquirente && !temAdquirenteMatch) return false;
    }

    return true;
  }

  function evaluateImpostoSeletivo(ncm8, data) {
    var isData = (_ds && _ds.impostoSeletivo) ? _ds.impostoSeletivo : {};
    var adVal = isData.adValorem || [];
    var adRem = isData.adRem || [];

    function findMatch(rules, excMap, targetDate, allowFuture) {
      var best = null;
      var futureCandidates = [];
      for (var i = 0; i < rules.length; i++) {
        var r = rules[i];
        if (!ncm8.startsWith(r.ncm)) continue;

        var activeOnDate = isVigente(r.ini, r.fim, targetDate);
        var isFuture = !activeOnDate && r.ini && String(r.ini).slice(0, 10) > targetDate;
        if (!activeOnDate && !(allowFuture && isFuture)) continue;

        var checkDate = activeOnDate ? targetDate : String(r.ini).slice(0, 10);
        var excs = excMap.get(r.id) || [];
        var excluded = false;
        for (var j = 0; j < excs.length; j++) {
          var ex = excs[j];
          if (!isVigente(ex.ini, ex.fim, checkDate)) continue;
          if (ncm8.startsWith(ex.ncm) || r.ncm.startsWith(ex.ncm)) {
            excluded = true;
            break;
          }
        }
        if (excluded) continue;

        if (activeOnDate) {
          if (!best || r.ncm.length > best.ncm.length) {
            best = r;
          }
        } else if (isFuture) {
          futureCandidates.push(r);
        }
      }
      if (best) return { active: best, future: null };
      if (futureCandidates.length > 0) {
        futureCandidates.sort(function (a, b) {
          var da = String(a.ini || '');
          var db = String(b.ini || '');
          if (da !== db) return da.localeCompare(db);
          return b.ncm.length - a.ncm.length;
        });
        return { active: null, future: futureCandidates[0] };
      }
      return { active: null, future: null };
    }

    var resVal = findMatch(adVal, _excAdValByAavp, data, true);
    var resRem = findMatch(adRem, _excAdRemByAarp, data, true);

    var incide = !!(resVal.active || resRem.active);
    var previstoFuturo = null;
    if (!incide && (resVal.future || resRem.future)) {
      var f = resVal.future || resRem.future;
      previstoFuturo = {
        inicioVigencia: f.ini,
        fimVigencia: f.fim,
        ncmPrefixo: f.ncm,
        tipo: resVal.future ? 'Ad Valorem' : 'Ad Rem',
        unidade: resRem.future ? resRem.future.unidade : null
      };
    }

    return {
      incide: incide,
      temAliquotaAdValorem: !!resVal.active,
      temAliquotaAdRem: !!resRem.active,
      aliquotaAdValorem: resVal.active ? resVal.active.valor : null,
      aliquotaAdRem: resRem.active ? resRem.active.valor : null,
      unidade: resRem.active ? resRem.active.unidade : null,
      unidadeNome: resRem.active ? resRem.active.unidadeNome : null,
      ncmPrefixoAdValorem: resVal.active ? resVal.active.ncm : null,
      ncmPrefixoAdRem: resRem.active ? resRem.active.ncm : null,
      previstoFuturo: previstoFuturo
    };
  }

  function groupByCst(items) {
    var groupsMap = new Map();
    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      var cstCd = item.cls.cstCd || '000';
      var g = groupsMap.get(cstCd);
      if (!g) {
        var cstObj = _cstById.get(item.cls.sitrId) || { cd: cstCd, desc: '' };
        g = {
          cstCd: cstCd,
          cstDesc: cstObj.desc || '',
          cst: cstObj,
          itens: []
        };
        groupsMap.set(cstCd, g);
      }
      g.itens.push(item);
    }
    return Array.from(groupsMap.values()).sort(function (a, b) {
      return a.cstCd.localeCompare(b.cstCd, 'pt-BR', { numeric: true });
    });
  }

  function buildResultItem(cls, data, kind, anexosCasados, excecoesMotivo) {
    var reducoes = getActiveReducoes(cls, data);
    var dfesVigentes = (cls.dfes || [])
      .filter(function (d) { return isVigente(d.ini, d.fim, data); })
      .map(function (d) { return _dfeById.get(d.tpdfId); })
      .filter(Boolean);

    var fundVigentes = (cls.fundamentacoes || []).filter(function (f) {
      return isVigente(f.ini, f.fim, data);
    });

    var tratVigentes = (cls.tratamentos || []).filter(function (t) {
      return isVigente(t.ini, t.fim, data);
    });

    return {
      cls: cls,
      kind: kind, // 'ANEXO_PERMITIDO' | 'REGRA_GERAL' | 'EXCLUIDO_EXCECAO'
      reducoes: reducoes,
      dfes: dfesVigentes,
      fundamentacoes: fundVigentes,
      tratamentos: tratVigentes,
      anexosCasados: anexosCasados || [],
      excecoesMotivo: excecoesMotivo || []
    };
  }

  function applyExtraFilters(item, options) {
    if (options.cstFilter && item.cls.cstCd !== options.cstFilter) return false;
    if (options.reducaoFilter) {
      var rCbs = item.reducoes.cbs;
      var rIbs = item.reducoes.ibs;
      var maxRed = Math.max(rCbs || 0, rIbs || 0);
      if (options.reducaoFilter === '100' && maxRed !== 100) return false;
      if (options.reducaoFilter === '60' && maxRed !== 60) return false;
      if (options.reducaoFilter === '30' && maxRed !== 30) return false;
      if (options.reducaoFilter === 'other' && (maxRed === 0 || maxRed === 100 || maxRed === 60 || maxRed === 30)) return false;
      if (options.reducaoFilter === '0' && maxRed > 0) return false;
    }
    return true;
  }

  function classifyNcm(rawInput, options) {
    if (!_ds) throw new Error('RTCEngine não inicializado.');
    var opts = options || {};
    var data = String(opts.data || '2026-11-30').slice(0, 10);
    var dfeId = opts.dfeId ? Number(opts.dfeId) : null;
    var fornecedorId = opts.fornecedorId ? Number(opts.fornecedorId) : null;
    var adquirenteId = opts.adquirenteId ? Number(opts.adquirenteId) : null;

    var digits = normalizeNcm(rawInput);
    if (!digits) {
      return { status: 'empty', query: rawInput };
    }

    // Text input fallback -> try first suggestion if user submitted text directly
    if (!/^\d+$/.test(String(rawInput).replace(/[.\-\s]/g, ''))) {
      var sug = searchNcmSuggestions(rawInput, data, 10);
      if (sug.length === 1) {
        digits = sug[0].cd;
      } else {
        return {
          status: 'text_suggestions',
          query: rawInput,
          suggestions: sug
        };
      }
    }

    if (digits.length < 8) {
      var children8 = [];
      for (var i = 0; i < _ncms8.length; i++) {
        var n8 = _ncms8[i];
        if (!isVigente(n8.ini, n8.fim, data)) continue;
        if (n8.cd.startsWith(digits)) {
          children8.push({
            cd: n8.cd,
            cdFormatado: formatNcm(n8.cd),
            desc: n8.desc,
            temAnexo: _ncmComAnexoSet.has(n8.cd),
            badgeComplementar: getComplementaryBadge(n8.cd)
          });
          if (children8.length >= 80) break;
        }
      }
      var prefixRow = _ncmByCd.get(digits);
      return {
        status: 'partial',
        prefix: digits,
        prefixFormatado: formatNcm(digits),
        prefixDesc: prefixRow ? prefixRow.desc : null,
        children8: children8
      };
    }

    if (digits.length > 8) {
      digits = digits.slice(0, 8);
    }

    var ncmRow = _ncmByCd.get(digits);
    if (!ncmRow || !isVigente(ncmRow.ini, ncmRow.fim, data)) {
      return {
        status: 'not_found',
        ncm: digits,
        ncmFormatado: formatNcm(digits),
        suggestions: searchNcmSuggestions(digits.slice(0, 4), data, 10)
      };
    }

    var hierarquia = getNcmHierarchy(digits, data);
    var impostoSeletivo = evaluateImpostoSeletivo(digits, data);
    var aliqRef = getAliquotasReferencia(data);

    var recomendadosAnexo = [];
    var regrasGerais = [];
    var excluidosPorExcecao = [];

    var clsList = _ds.classificacoes || [];
    for (var c = 0; c < clsList.length; c++) {
      var cls = clsList[c];
      if (cls.tributo !== 'IBS_CBS') continue;
      if (!isVigente(cls.ini, cls.fim, data)) continue;
      if (cls.nomenclatura === 'NBS') continue;
      if (!matchesDfe(cls, dfeId, data)) continue;
      if (!matchesAtores(cls, fornecedorId, adquirenteId, data)) continue;

      var allLinks = _ncmAplicavelByCltr.get(cls.id) || [];
      var activeLinks = [];
      for (var k = 0; k < allLinks.length; k++) {
        if (isVigente(allLinks[k].ini, allLinks[k].fim, data)) {
          activeLinks.push(allLinks[k]);
        }
      }

      if (activeLinks.length > 0) {
        // NcmAplicavelService truth table: A, E, S
        var matchedLinks = [];
        for (var m = 0; m < activeLinks.length; m++) {
          if (digits.startsWith(activeLinks[m].ncm)) {
            matchedLinks.push(activeLinks[m]);
          }
        }
        if (matchedLinks.length === 0) {
          continue; // !A -> rejeitar
        }

        var hasExc = false;
        var hasLinkWithoutAnyActiveExc = false;
        var validMatchedLinks = [];
        var matchedExcecoes = new Set();

        for (var ml = 0; ml < matchedLinks.length; ml++) {
          var link = matchedLinks[ml];
          var linkExcs = _excByNcmaId.get(link.id) || [];
          var activeExcsForLink = [];
          var linkExcCoversNcm = false;

          for (var exIdx = 0; exIdx < linkExcs.length; exIdx++) {
            var ex = linkExcs[exIdx];
            if (!isVigente(ex.ini, ex.fim, data)) continue;
            activeExcsForLink.push(ex);
            if (digits.startsWith(ex.ncm)) {
              hasExc = true;
              linkExcCoversNcm = true;
              matchedExcecoes.add(ex.ncm);
            }
          }

          if (activeExcsForLink.length === 0) {
            hasLinkWithoutAnyActiveExc = true;
          }
          if (!linkExcCoversNcm) {
            validMatchedLinks.push(link);
          }
        }

        // Regra oficial: rejeitar quando !A || (E && !S)
        if (hasExc && !hasLinkWithoutAnyActiveExc) {
          var excAnexos = [];
          var seenExcAnx = new Set();
          matchedLinks.forEach(function (l) {
            var anx = _anexoById.get(l.anxoId);
            if (anx && !seenExcAnx.has(anx.id)) {
              seenExcAnx.add(anx.id);
              excAnexos.push({
                anxoId: anx.id,
                numero: anx.num,
                descricao: anx.desc,
                item: anx.item,
                textoItem: anx.textoItem,
                prefixoCasado: l.ncm
              });
            }
          });
          var excItem = buildResultItem(cls, data, 'EXCLUIDO_EXCECAO', excAnexos, Array.from(matchedExcecoes));
          if (applyExtraFilters(excItem, opts)) {
            excluidosPorExcecao.push(excItem);
          }
          continue;
        }

        // Aceito! Deduplicar anexos casados
        var linksToUse = validMatchedLinks.length > 0 ? validMatchedLinks : matchedLinks;
        var anexosCasados = [];
        var seenAnexo = new Set();
        for (var va = 0; va < linksToUse.length; va++) {
          var lk = linksToUse[va];
          var anexoObj = _anexoById.get(lk.anxoId);
          var dedupKey = (anexoObj ? anexoObj.id : lk.anxoId) + ':' + lk.ncm;
          if (!seenAnexo.has(dedupKey)) {
            seenAnexo.add(dedupKey);
            anexosCasados.push({
              anxoId: lk.anxoId,
              numero: anexoObj ? anexoObj.num : (cls.anexoNum || ''),
              descricao: anexoObj ? anexoObj.desc : '',
              item: anexoObj ? anexoObj.item : '',
              textoItem: anexoObj ? anexoObj.textoItem : '',
              prefixoCasado: lk.ncm
            });
          }
        }
        var recItem = buildResultItem(cls, data, 'ANEXO_PERMITIDO', anexosCasados, []);
        if (applyExtraFilters(recItem, opts)) {
          recomendadosAnexo.push(recItem);
        }
      } else {
        var genItem = buildResultItem(cls, data, 'REGRA_GERAL', [], []);
        if (applyExtraFilters(genItem, opts)) {
          regrasGerais.push(genItem);
        }
      }
    }

    var matchedCompRules = findComplementaryRules(digits);
    var regrasComplementares = [];
    var suppressedCodes = new Set();
    var suppressedCsts = new Set();

    var ibsClsByCd = new Map();
    for (var ic = 0; ic < clsList.length; ic++) {
      var candidate = clsList[ic];
      if (candidate.tributo === 'IBS_CBS' && isVigente(candidate.ini, candidate.fim, data)) {
        ibsClsByCd.set(candidate.cd, candidate);
      }
    }

    for (var rc = 0; rc < matchedCompRules.length; rc++) {
      var rule = matchedCompRules[rc];
      if (rule.suprimirCstNosGerais) {
        suppressedCsts.add(rule.suprimirCstNosGerais);
      }
      var ruleItens = [];
      var codigos = rule.codigos || [];
      for (var kIdx = 0; kIdx < codigos.length; kIdx++) {
        var code = codigos[kIdx];
        var cCls = ibsClsByCd.get(code);
        if (!cCls) continue;
        if (!matchesDfe(cCls, dfeId, data)) continue;
        if (!matchesAtores(cCls, fornecedorId, adquirenteId, data)) continue;
        var cItem = buildResultItem(cCls, data, 'COMPLEMENTAR_' + rule.categoria, [], []);
        cItem.compPapel = (rule.papeis && rule.papeis[cCls.cd]) || '';
        cItem.compBadge = rule.badge;
        cItem.compCategoria = rule.categoria;
        if (applyExtraFilters(cItem, opts)) {
          ruleItens.push(cItem);
          suppressedCodes.add(cCls.cd);
        }
      }
      if (ruleItens.length > 0) {
        regrasComplementares.push({
          regra: rule,
          itens: ruleItens
        });
      }
    }

    var regrasGeraisFiltradas = regrasGerais.filter(function (item) {
      if (suppressedCodes.has(item.cls.cd)) return false;
      if (suppressedCsts.has(item.cls.cstCd)) return false;
      return true;
    });

    return {
      status: 'ok',
      ncm: digits,
      ncmFormatado: formatNcm(digits),
      ncmRow: ncmRow,
      data: data,
      dfeId: dfeId,
      hierarquia: hierarquia,
      impostoSeletivo: impostoSeletivo,
      aliquotaReferencia: aliqRef,
      regrasComplementares: regrasComplementares,
      recomendadosAnexo: recomendadosAnexo,
      regrasGerais: regrasGerais,
      excluidosPorExcecao: excluidosPorExcecao,
      gruposAnexoPorCst: groupByCst(recomendadosAnexo),
      gruposGeraisPorCst: groupByCst(regrasGerais),
      gruposGeraisFiltradosPorCst: groupByCst(regrasGeraisFiltradas),
      gruposTodosPorCst: groupByCst(recomendadosAnexo.concat(regrasGerais))
    };
  }

  function getNcmsForClassificacao(cltrId, data) {
    var links = _ncmAplicavelByCltr.get(cltrId) || [];
    var out = [];
    for (var i = 0; i < links.length; i++) {
      var l = links[i];
      if (!isVigente(l.ini, l.fim, data)) continue;
      var nRow = _ncmByCd.get(l.ncm);
      var anx = _anexoById.get(l.anxoId);
      var excs = (_excByNcmaId.get(l.id) || []).filter(function (e) {
        return isVigente(e.ini, e.fim, data);
      });
      out.push({
        ncm: l.ncm,
        ncmFormatado: formatNcm(l.ncm),
        ncmDesc: nRow ? nRow.desc : '',
        anexoNum: anx ? anx.num : '',
        anexoItem: anx ? anx.item : '',
        ini: l.ini,
        fim: l.fim,
        excecoes: excs.map(function (e) { return e.ncm; })
      });
    }
    return out;
  }

  function getCatalog(filters) {
    if (!_ds) return [];
    var f = filters || {};
    var data = String(f.data || '2026-11-30').slice(0, 10);
    var searchNorm = stripAccents(f.search || '');
    var out = [];

    (_ds.classificacoes || []).forEach(function (cls) {
      if (f.vigenteOnly !== false && !isVigente(cls.ini, cls.fim, data)) return;
      if (f.tributo && f.tributo !== 'ALL' && cls.tributo !== f.tributo) return;
      if (f.cst && cls.cstCd !== f.cst) return;
      if (f.dfeId && !matchesDfe(cls, Number(f.dfeId), data)) return;
      if (f.anexoOnly && !cls.temAnexoNcm) return;
      if (searchNorm) {
        var cstObj = _cstById.get(cls.sitrId);
        var hay = stripAccents(
          cls.cd + ' ' + cls.cstCd + ' ' + (cls.desc || '') + ' ' + (cls.anexoNum || '') + ' ' + (cstObj ? cstObj.desc : '')
        );
        if (hay.indexOf(searchNorm) === -1) return;
      }

      var reducoes = getActiveReducoes(cls, data);
      var dfes = (cls.dfes || [])
        .filter(function (d) { return isVigente(d.ini, d.fim, data); })
        .map(function (d) { return _dfeById.get(d.tpdfId); })
        .filter(Boolean);
      var cst = _cstById.get(cls.sitrId) || { cd: cls.cstCd, desc: '' };
      out.push({
        cls: cls,
        cst: cst,
        reducoes: reducoes,
        dfes: dfes
      });
    });
    return out;
  }

  function getClassificacaoById(cltrId, data) {
    if (!_ds) return null;
    var refDate = data || '2026-11-30';
    var cls = _clsById.get(Number(cltrId));
    if (!cls) return null;
    var item = buildResultItem(cls, refDate, cls.temAnexoNcm ? 'ANEXO_PERMITIDO' : 'REGRA_GERAL', [], []);
    item.cst = _cstById.get(cls.sitrId) || { cd: cls.cstCd, desc: '' };
    item.ncmsVinculados = getNcmsForClassificacao(cls.id, refDate);
    item.aliquotaReferencia = getAliquotasReferencia(refDate);
    item.tipoRbSnInfo = getTipoRbSnInfo(cls.tpRbSn);
    return item;
  }

  function formatNbs(cd) {
    var s = String(cd || '');
    if (s.length === 9) return s[0] + '.' + s.slice(1, 5) + '.' + s.slice(5, 7) + '.' + s.slice(7, 9);
    if (s.length === 7) return s[0] + '.' + s.slice(1, 5) + '.' + s.slice(5, 7);
    if (s.length === 5) return s[0] + '.' + s.slice(1, 5);
    return s;
  }

  function getNbsHierarchy(nbsCode, data) {
    var lens = [3, 5, 6, 7, 9];
    var labels = ['Seção/Cap.', 'Grupo', 'Classe', 'Subclasse', 'Item NBS'];
    var out = [];
    for (var i = 0; i < lens.length; i++) {
      var code = nbsCode.slice(0, lens[i]);
      if (code.length < lens[i]) break;
      var row = _nbsByCd.get(code);
      if (row && isVigente(row.ini, row.fim, data)) {
        out.push({ nivel: labels[i], codigo: code, codigoFormatado: formatNbs(code), descricao: row.desc });
      }
    }
    return out;
  }

  function searchServices(query, data, limit) {
    var max = limit || 24;
    var qRaw = String(query || '').trim();
    if (!qRaw) return [];
    var normQ = stripAccents(qRaw);
    var digits = qRaw.replace(/\D+/g, '');
    var out = [];

    // LC 116 matches first (exact code like 1.01 or description)
    for (var i = 0; i < _lc116List.length; i++) {
      var lc = _lc116List[i];
      if (!isVigente(lc.ini, lc.fim, data)) continue;
      if (lc.cd === qRaw || lc.cd.startsWith(qRaw) || lc.normDesc.indexOf(normQ) !== -1) {
        out.push({ tipo: 'LC116', cd: lc.cd, cdFormatado: 'LC 116 ' + lc.cd, desc: lc.desc });
        if (out.length >= max) return out;
      }
    }

    // NBS matches (code or text)
    for (var j = 0; j < _nbsList.length; j++) {
      var nb = _nbsList[j];
      if (!isVigente(nb.ini, nb.fim, data)) continue;
      var match = digits && /^[\d.\s]+$/.test(qRaw)
        ? nb.cd.startsWith(digits)
        : (nb.normDesc.indexOf(normQ) !== -1);
      if (match) {
        out.push({
          tipo: 'NBS',
          cd: nb.cd,
          cdFormatado: 'NBS ' + formatNbs(nb.cd),
          desc: nb.desc,
          lc116: nb.lc116
        });
        if (out.length >= max) break;
      }
    }
    return out;
  }

  function mapCnilRows(rows, data) {
    var out = [];
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (!isVigente(r.ini, r.fim, data)) continue;
      var cls = _clsById.get(r.cltrId);
      if (!cls || !isVigente(cls.ini, cls.fim, data)) continue;
      var indOp = _indOpById.get(r.ioId) || {};
      var lcObj = _lc116ByCd.get(r.lc) || {};
      var nbsObj = _nbsByCd.get(r.nbs) || {};
      var red = getActiveReducoes(cls, data);
      out.push({
        lc: r.lc,
        lcDesc: lcObj.desc || '',
        nbs: r.nbs,
        nbsFormatado: formatNbs(r.nbs),
        nbsDesc: nbsObj.desc || '',
        cIndOp: indOp.cd || '',
        localIncidencia: indOp.local || '',
        tipoOperacao: indOp.tipoOp || '',
        onerosa: r.onerosa === 1,
        adqExterior: r.adqExt === 1,
        cltrId: cls.id,
        cstCd: cls.cstCd,
        cClassTrib: cls.cd,
        cClassDesc: cls.desc,
        redCbs: red.cbs,
        redIbs: red.ibs
      });
    }
    return out;
  }

  function classifyService(rawInput, options) {
    if (!_ds) throw new Error('RTCEngine não inicializado.');
    var opts = options || {};
    var data = String(opts.data || '2026-11-30').slice(0, 10);
    var q = String(rawInput || '').trim();
    if (!q) return { status: 'empty' };

    // LC 116 format (e.g. "1.01", "4.01", "17.06" or single-item "1")
    if (_lc116ByCd.has(q)) {
      var lcRow = _lc116ByCd.get(q);
      var rowsLc = _cnilByLc.get(q) || [];
      if (rowsLc.length === 0) {
        // Check subitems starting with "q."
        var prefixRows = [];
        _lc116List.forEach(function (item) {
          if (item.cd.startsWith(q + '.')) {
            prefixRows = prefixRows.concat(_cnilByLc.get(item.cd) || []);
          }
        });
        rowsLc = prefixRows;
      }
      return {
        status: 'ok',
        tipo: 'LC116',
        codigo: q,
        codigoFormatado: 'LC 116 • ' + q,
        descricao: lcRow.desc,
        hierarquia: [],
        vinculos: mapCnilRows(rowsLc, data),
        anexosNbs: []
      };
    }

    var digits = q.replace(/\D+/g, '');
    if (digits && _nbsByCd.has(digits)) {
      var nbsRow = _nbsByCd.get(digits);
      var cnilRows = _cnilByNbs.get(digits) || [];
      // Also check NBS_APLICAVEL matches by prefix
      var anexosNbs = [];
      var seenAnx = new Set();
      _nbsAplicavelByCltr.forEach(function (links, cltrId) {
        var cls = _clsById.get(cltrId);
        if (!cls || !isVigente(cls.ini, cls.fim, data)) return;
        for (var i = 0; i < links.length; i++) {
          var l = links[i];
          if (!isVigente(l.ini, l.fim, data)) continue;
          if (digits.startsWith(l.nbs)) {
            var anx = _anexoById.get(l.anxoId);
            var key = cls.id + ':' + l.anxoId;
            if (!seenAnx.has(key)) {
              seenAnx.add(key);
              anexosNbs.push({
                cltrId: cls.id,
                cstCd: cls.cstCd,
                cClassTrib: cls.cd,
                desc: cls.desc,
                anexoNum: anx ? anx.num : (cls.anexoNum || ''),
                anexoItem: anx ? anx.item : '',
                textoItem: anx ? anx.textoItem : '',
                reducoes: getActiveReducoes(cls, data)
              });
            }
          }
        }
      });

      return {
        status: 'ok',
        tipo: 'NBS',
        codigo: digits,
        codigoFormatado: 'NBS ' + formatNbs(digits),
        descricao: nbsRow.desc,
        lc116Sugerido: nbsRow.lc116,
        hierarquia: getNbsHierarchy(digits, data),
        vinculos: mapCnilRows(cnilRows, data),
        anexosNbs: anexosNbs
      };
    }

    var sugs = searchServices(q, data, 30);
    return { status: 'suggestions', query: q, suggestions: sugs };
  }

  function getTipoRbSnInfo(tpRbSn) {
    if (tpRbSn == null) return null;
    return _tipoRbSnByCd.get(Number(tpRbSn)) || null;
  }

  function getUfs() {
    return _ds ? (_ds.ufs || []) : [];
  }

  function getMunicipiosByUf(ufCd) {
    return _municipiosByUf.get(Number(ufCd)) || [];
  }

  var TRANSITION_PRESETS = {
    '2026': { cbs: 0.9, ibsUf: 0.1, ibsMun: 0.0, label: '2026 — Alíquota-teste oficial (LC 214/25)' },
    '2027': { cbs: 8.8, ibsUf: 0.1, ibsMun: 0.0, label: '2027 — CBS cheia estimada + IBS teste' },
    '2028': { cbs: 8.8, ibsUf: 0.1, ibsMun: 0.0, label: '2028 — CBS cheia estimada + IBS teste' },
    '2029': { cbs: 8.8, ibsUf: 1.2, ibsMun: 0.57, label: '2029 — Transição IBS 10% (estimativa)' },
    '2030': { cbs: 8.8, ibsUf: 2.4, ibsMun: 1.14, label: '2030 — Transição IBS 20% (estimativa)' },
    '2031': { cbs: 8.8, ibsUf: 3.6, ibsMun: 1.71, label: '2031 — Transição IBS 30% (estimativa)' },
    '2032': { cbs: 8.8, ibsUf: 4.8, ibsMun: 2.28, label: '2032 — Transição IBS 40% (estimativa)' },
    '2033': { cbs: 8.8, ibsUf: 12.0, ibsMun: 5.7, label: '2033 — Alíquota plena estimada (26,5%)' }
  };

  function getTransitionPreset(year) {
    return TRANSITION_PRESETS[String(year)] || TRANSITION_PRESETS['2026'];
  }

  function round2(n) {
    return Math.round((Number(n) || 0) * 100) / 100;
  }

  function round4(n) {
    return Math.round((Number(n) || 0) * 10000) / 10000;
  }

  function simulateTax(params) {
    var p = params || {};
    var cls = p.cls || {};
    var cst = p.cst || (cls.sitrId != null ? _cstById.get(Number(cls.sitrId)) : null) || {};
    var red = p.reducoes || {};

    // Tributacao Monofasica (CST 620 / indGibscbsMono = 1): apuracao por quantidade x aliquota ad rem
    if (cst.indGibscbsMono === 1 || cls.cstCd === '620') {
      if (cls.tipoAliquota === 'Sem alíquota') {
        return {
          mode: 'mono',
          isSemAliquota: true,
          mono: {
            gMonoPadrao: null,
            gMonoReten: null,
            gMonoRet: null,
            gMonoDif: null,
            vTotIBSMonoItem: 0,
            vTotCBSMonoItem: 0,
            vIBSRetidoAnt: 0,
            vCBSRetidoAnt: 0
          },
          valorBase: round2(p.valor || 0),
          cbsEfetiva: 0,
          ibsTotalEfetiva: 0,
          valorCbs: 0,
          valorIbsTotal: 0,
          valorTotalTributos: 0,
          creditoCbsAdquirente: 0,
          creditoIbsAdquirente: 0
        };
      }

      var q = Math.max(0, round4(p.qBCMono != null ? p.qBCMono : 100));
      var adRemIBS = Math.max(0, round4(p.adRemIBS != null ? p.adRemIBS : 0.7925));
      var adRemCBS = Math.max(0, round4(p.adRemCBS != null ? p.adRemCBS : 0.1922));
      var pBio = Math.min(99.99, Math.max(0, round4(p.pBio != null ? p.pBio : 30)));
      var adRemIBSReten = Math.max(0, round4(p.adRemIBSReten != null ? p.adRemIBSReten : 0.1922));
      var adRemCBSReten = Math.max(0, round4(p.adRemCBSReten != null ? p.adRemCBSReten : 0.0500));
      var pDifIBS = Math.min(100, Math.max(0, round4(p.pDifIBS != null ? p.pDifIBS : 100)));
      var pDifCBS = Math.min(100, Math.max(0, round4(p.pDifCBS != null ? p.pDifCBS : 100)));

      var gMonoPadrao = cls.indGMonoPadrao
        ? {
            qBCMono: q,
            adRemIBS: adRemIBS,
            adRemCBS: adRemCBS,
            vIBSMono: round2(q * adRemIBS),
            vCBSMono: round2(q * adRemCBS)
          }
        : null;

      var gMonoReten = null;
      if (cls.indGMonoReten) {
        var qReten = round4(q * (pBio / (100 - pBio)));
        gMonoReten = {
          qBCMonoReten: qReten,
          adRemIBSReten: adRemIBSReten,
          vIBSMonoReten: round2(qReten * adRemIBSReten),
          adRemCBSReten: adRemCBSReten,
          vCBSMonoReten: round2(qReten * adRemCBSReten)
        };
      }

      var gMonoRet = cls.indGMonoRet
        ? {
            qBCMonoRet: q,
            adRemIBSRet: adRemIBS,
            vIBSMonoRet: round2(q * adRemIBS),
            adRemCBSRet: adRemCBS,
            vCBSMonoRet: round2(q * adRemCBS)
          }
        : null;

      var gMonoDif = null;
      if (cls.indGMonoDif) {
        var baseMonoIbs = round2(q * adRemIBS);
        var baseMonoCbs = round2(q * adRemCBS);
        gMonoDif = {
          pDifIBS: pDifIBS,
          vIBSMonoDif: round2(baseMonoIbs * (pDifIBS / 100)),
          pDifCBS: pDifCBS,
          vCBSMonoDif: round2(baseMonoCbs * (pDifCBS / 100))
        };
      }

      var vTotIBSMonoItem;
      var vTotCBSMonoItem;
      if (cls.indGMonoDif && !cls.indGMonoPadrao) {
        vTotIBSMonoItem = Math.max(0, round2(round2(q * adRemIBS) - gMonoDif.vIBSMonoDif));
        vTotCBSMonoItem = Math.max(0, round2(round2(q * adRemCBS) - gMonoDif.vCBSMonoDif));
      } else {
        vTotIBSMonoItem = Math.max(0, round2(
          (gMonoPadrao ? gMonoPadrao.vIBSMono : 0) +
          (gMonoReten ? gMonoReten.vIBSMonoReten : 0) -
          (gMonoDif ? gMonoDif.vIBSMonoDif : 0)
        ));
        vTotCBSMonoItem = Math.max(0, round2(
          (gMonoPadrao ? gMonoPadrao.vCBSMono : 0) +
          (gMonoReten ? gMonoReten.vCBSMonoReten : 0) -
          (gMonoDif ? gMonoDif.vCBSMonoDif : 0)
        ));
      }

      var vIBSRetidoAnt = gMonoRet ? gMonoRet.vIBSMonoRet : 0;
      var vCBSRetidoAnt = gMonoRet ? gMonoRet.vCBSMonoRet : 0;

      return {
        mode: 'mono',
        isSemAliquota: false,
        mono: {
          gMonoPadrao: gMonoPadrao,
          gMonoReten: gMonoReten,
          gMonoRet: gMonoRet,
          gMonoDif: gMonoDif,
          vTotIBSMonoItem: vTotIBSMonoItem,
          vTotCBSMonoItem: vTotCBSMonoItem,
          vIBSRetidoAnt: vIBSRetidoAnt,
          vCBSRetidoAnt: vCBSRetidoAnt
        },
        valorBase: round2(p.valor || 0),
        cbsEfetiva: 0,
        ibsTotalEfetiva: 0,
        valorCbs: vTotCBSMonoItem,
        valorIbsTotal: vTotIBSMonoItem,
        valorTotalTributos: round2(vTotIBSMonoItem + vTotCBSMonoItem),
        creditoCbsAdquirente: cls.indApropCredCbs ? (vTotCBSMonoItem || vCBSRetidoAnt) : 0,
        creditoIbsAdquirente: cls.indApropCredIbs ? (vTotIBSMonoItem || vIBSRetidoAnt) : 0
      };
    }

    // Demais CSTs (IBS/CBS regular, reducao, diferimento, suspensao, transferencia/ajuste/estorno)
    var valor = round2(Math.max(0, Number(p.valor) || 0));
    var redCbs = Number(red.cbs) || 0;
    var redIbsUf = red.ibsUf != null ? Number(red.ibsUf) : (Number(red.ibs) || 0);
    var redIbsMun = red.ibsMun != null ? Number(red.ibsMun) : (Number(red.ibs) || 0);

    var cbsPadrao = Math.max(0, round4(p.cbsAliq != null ? p.cbsAliq : 0.9));
    var ibsUfPadrao = Math.max(0, round4(p.ibsUfAliq != null ? p.ibsUfAliq : 0.1));
    var ibsMunPadrao = Math.max(0, round4(p.ibsMunAliq != null ? p.ibsMunAliq : 0.0));

    var isNoTax = (cls.cstCd === '400' || cls.cstCd === '410');
    var hasSpecialGroup = !!(cst.indGtransfCred || cst.indGcredPresIbsZfm || cst.indGajusteCompet || cls.indGEstornoCred);
    var isSuspenso = !hasSpecialGroup && (cls.cstCd === '550' || cls.tipoAliquota === 'Sem alíquota');
    var isZeroTax = isNoTax || isSuspenso;

    var cbsEf = isZeroTax ? 0 : round4(cbsPadrao * (1 - redCbs / 100));
    var ibsUfEf = isZeroTax ? 0 : round4(ibsUfPadrao * (1 - redIbsUf / 100));
    var ibsMunEf = isZeroTax ? 0 : round4(ibsMunPadrao * (1 - redIbsMun / 100));

    // Redutor de compra governamental (quando aplicavel e marcado)
    var redGovPct = 0;
    if (p.compraGov) {
      if (p.redGovPctOverride != null && p.redGovPctOverride !== '' && isFinite(Number(p.redGovPctOverride))) {
        redGovPct = Math.min(100, Math.max(0, round4(Number(p.redGovPctOverride))));
      } else if (_ds && Array.isArray(_ds.redutorCompraGov)) {
        var dataRef = String((p.ano || '2026')) + '-06-01';
        var govRow = _ds.redutorCompraGov.find(function (r) { return isVigente(r.ini, r.fim, dataRef); });
        if (govRow) redGovPct = Math.min(100, Math.max(0, round4(Number(govRow.valor) || 0)));
      }
    }

    var fatorGov = 1 - redGovPct / 100;
    cbsEf = round4(cbsEf * fatorGov);
    ibsUfEf = round4(ibsUfEf * fatorGov);
    ibsMunEf = round4(ibsMunEf * fatorGov);

    var brutoCbs = round2(valor * (cbsEf / 100));
    var brutoIbsUf = round2(valor * (ibsUfEf / 100));
    var brutoIbsMun = round2(valor * (ibsMunEf / 100));

    var pDif = 0;
    var vDifCbs = 0;
    var vDifIbsUf = 0;
    var vDifIbsMun = 0;
    var valCbs = brutoCbs;
    var valIbsUf = brutoIbsUf;
    var valIbsMun = brutoIbsMun;

    if (cst.indGdif === 1 && !isZeroTax) {
      pDif = Math.min(100, Math.max(0, round4(p.pDif != null ? p.pDif : 100)));
      vDifCbs = round2(valor * (cbsEf / 100) * (pDif / 100));
      vDifIbsUf = round2(valor * (ibsUfEf / 100) * (pDif / 100));
      vDifIbsMun = round2(valor * (ibsMunEf / 100) * (pDif / 100));
      valCbs = Math.max(0, round2(brutoCbs - vDifCbs));
      valIbsUf = Math.max(0, round2(brutoIbsUf - vDifIbsUf));
      valIbsMun = Math.max(0, round2(brutoIbsMun - vDifIbsMun));
    }

    var valIbsTotal = round2(valIbsUf + valIbsMun);
    var valTotal = round2(valCbs + valIbsTotal);

    return {
      mode: 'regular',
      compraGov: !!p.compraGov,
      competApur: String(p.competApur || '2026-11').slice(0, 7),
      isNoTax: isNoTax,
      isSuspenso: isSuspenso,
      valorBase: valor,
      cbsPadrao: cbsPadrao,
      ibsUfPadrao: ibsUfPadrao,
      ibsMunPadrao: ibsMunPadrao,
      redCbs: redCbs,
      redIbsUf: redIbsUf,
      redIbsMun: redIbsMun,
      redGovPct: redGovPct,
      pDif: pDif,
      vDifCbs: vDifCbs,
      vDifIbsUf: vDifIbsUf,
      vDifIbsMun: vDifIbsMun,
      brutoCbs: brutoCbs,
      brutoIbsUf: brutoIbsUf,
      brutoIbsMun: brutoIbsMun,
      cbsEfetiva: cbsEf,
      ibsUfEfetiva: ibsUfEf,
      ibsMunEfetiva: ibsMunEf,
      ibsTotalEfetiva: round4(ibsUfEf + ibsMunEf),
      valorCbs: valCbs,
      valorIbsUf: valIbsUf,
      valorIbsMun: valIbsMun,
      valorIbsTotal: valIbsTotal,
      valorTotalTributos: valTotal,
      creditoCbsAdquirente: cls.indApropCredCbs ? valCbs : 0,
      creditoIbsAdquirente: cls.indApropCredIbs ? valIbsTotal : 0
    };
  }

  function simulateIsTax(params) {
    var p = params || {};
    var vBCIS = round2(Math.max(0, Number(p.valor) || 0));
    var pIS = Math.max(0, round4(p.pIS != null ? p.pIS : 10.0));
    var pISEspec = Math.max(0, round4(p.pISEspec != null ? p.pISEspec : 0));
    var qTrib = Math.max(0, round4(p.qTrib != null ? p.qTrib : 1));
    var uTrib = String(p.uTrib || 'UN').trim() || 'UN';
    var vISAdValorem = round2(vBCIS * (pIS / 100));
    var vISAdRem = round2(qTrib * pISEspec);
    var vIS = round2(vISAdValorem + vISAdRem);
    return {
      mode: 'is',
      vBCIS: vBCIS,
      pIS: pIS,
      pISEspec: pISEspec,
      qTrib: qTrib,
      uTrib: uTrib,
      vISAdValorem: vISAdValorem,
      vISAdRem: vISAdRem,
      vIS: vIS
    };
  }

  function compareNcmDates(ncm8, dateA, dateB, options) {
    var baseOpts = Object.assign({}, options || {});
    var resA = classifyNcm(ncm8, Object.assign({}, baseOpts, { data: dateA }));
    var resB = classifyNcm(ncm8, Object.assign({}, baseOpts, { data: dateB }));
    if (resA.status !== 'ok' || resB.status !== 'ok') {
      return { status: 'error', resA: resA, resB: resB };
    }

    var mapA = new Map();
    resA.recomendadosAnexo.forEach(function (x) { mapA.set(x.cls.cd, x); });
    var mapB = new Map();
    resB.recomendadosAnexo.forEach(function (x) { mapB.set(x.cls.cd, x); });

    var adicionados = [];
    var removidos = [];
    var alteracoesReducao = [];

    mapB.forEach(function (xb, cd) {
      var xa = mapA.get(cd);
      if (!xa) {
        adicionados.push(xb);
      } else if (xa.reducoes.cbs !== xb.reducoes.cbs || xa.reducoes.ibs !== xb.reducoes.ibs) {
        alteracoesReducao.push({ cd: cd, antes: xa.reducoes, depois: xb.reducoes, desc: xb.cls.desc });
      }
    });
    mapA.forEach(function (xa, cd) {
      if (!mapB.has(cd)) removidos.push(xa);
    });

    return {
      status: 'ok',
      ncm: resA.ncm,
      ncmFormatado: resA.ncmFormatado,
      dateA: dateA,
      dateB: dateB,
      resA: resA,
      resB: resB,
      mudancaIs: resA.impostoSeletivo.incide !== resB.impostoSeletivo.incide,
      adicionados: adicionados,
      removidos: removidos,
      alteracoesReducao: alteracoesReducao
    };
  }

  function splitCsvLine(line, sep) {
    var out = [];
    var cur = '';
    var inQuotes = false;
    for (var i = 0; i < line.length; i++) {
      var ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === sep && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  }

  function parseErpCsv(rawText) {
    var lines = String(rawText || '').split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
    if (lines.length === 0) return { mode: 'simple', rows: [] };

    // Detect delimiter on first line
    var first = lines[0];
    var sep = first.indexOf(';') !== -1 ? ';' : (first.indexOf('\t') !== -1 ? '\t' : (first.indexOf(',') !== -1 ? ',' : null));
    if (!sep || lines.every(function (l) { return /^[\d.\-\s]+$/.test(l); })) {
      // Simple NCM list (one per line or comma/semicolon separated)
      var tokens = String(rawText || '').split(/[\r\n,;]+/).map(function (s) { return s.trim(); }).filter(Boolean);
      return {
        mode: 'simple',
        rows: tokens.map(function (t, idx) {
          return { lineNo: idx + 1, sku: '', descErp: '', ncmRaw: t };
        })
      };
    }

    var firstCells = splitCsvLine(first, sep);
    var normCells = firstCells.map(function (c) { return stripAccents(c); });
    var ncmCol = normCells.findIndex(function (c) { return c === 'ncm' || c.indexOf('ncm') !== -1; });
    var skuCol = normCells.findIndex(function (c) { return c === 'sku' || c === 'codigo' || c === 'cod' || c.indexOf('produto') === 0; });
    var descCol = normCells.findIndex(function (c) { return c.indexOf('desc') !== -1 || c.indexOf('nome') !== -1; });
    var hasHeader = ncmCol !== -1 || skuCol !== -1 || descCol !== -1;

    var startIdx = hasHeader ? 1 : 0;
    if (ncmCol === -1) {
      // Guess NCM column from second/first data line (8 digits pattern)
      var probe = splitCsvLine(lines[startIdx] || first, sep);
      ncmCol = probe.findIndex(function (c) { return /^\d{4}\.?\d{2}\.?\d{2}$/.test(c.replace(/\s+/g, '')); });
      if (ncmCol === -1) ncmCol = probe.length - 1;
    }

    var rows = [];
    for (var i = startIdx; i < lines.length; i++) {
      var cells = splitCsvLine(lines[i], sep);
      var ncmRaw = cells[ncmCol] || '';
      if (!ncmRaw) continue;
      rows.push({
        lineNo: i + 1,
        sku: (skuCol !== -1 && skuCol !== ncmCol) ? (cells[skuCol] || '') : (ncmCol > 0 ? cells[0] : ''),
        descErp: (descCol !== -1 && descCol !== ncmCol) ? (cells[descCol] || '') : (ncmCol > 1 ? cells[1] : ''),
        ncmRaw: ncmRaw
      });
    }
    return { mode: 'erp', rows: rows };
  }

  function classifyErpBatch(rawText, options) {
    var parsed = parseErpCsv(rawText);
    var opts = options || {};
    var companyRules = opts.companyRules || [];
    var companyBySku = new Map();
    var companyByNcm = new Map();
    companyRules.forEach(function (r) {
      if (r.sku) companyBySku.set(r.sku.toLowerCase(), r);
      if (r.ncm) companyByNcm.set(r.ncm, r);
    });

    return parsed.rows.map(function (row) {
      var res = classifyNcm(row.ncmRaw, opts);
      var skuMatch = row.sku ? companyBySku.get(row.sku.toLowerCase()) : null;
      var ncmMatch = res.status === 'ok' ? companyByNcm.get(res.ncm) : null;
      var companyRule = skuMatch || ncmMatch || null;

      if (res.status !== 'ok') {
        return {
          lineNo: row.lineNo,
          sku: row.sku,
          descErp: row.descErp,
          entrada: row.ncmRaw,
          ncm: normalizeNcm(row.ncmRaw) || row.ncmRaw,
          status: res.status,
          descricao: res.status === 'partial' ? 'Código parcial (' + res.prefix + '): informe 8 dígitos' : 'NCM não encontrado / fora de vigência',
          principalCst: '-',
          principalCClass: '-',
          principalDesc: '-',
          redCbs: null,
          redIbs: null,
          ambiguo: false,
          opcoes: [],
          impostoSeletivo: null
        };
      }

      var compAtivo = opts.regrasComplementaresAtivas !== false;
      var compList = compAtivo ? (res.regrasComplementares || []) : [];
      var prioComp = compList.find(function (c) { return c.regra.priorizarNoLote && c.itens.length > 0; }) || null;
      var useCompAsPrimary = !!(prioComp && res.recomendadosAnexo.length === 0);
      var condComp = useCompAsPrimary ? null : (compList.find(function (c) { return c.itens.length > 0; }) || null);

      var candidatos = [];
      if (res.recomendadosAnexo.length > 0) candidatos = candidatos.concat(res.recomendadosAnexo);
      if (compAtivo) {
        compList.forEach(function (c) {
          c.itens.forEach(function (it) {
            if (!candidatos.some(function (x) { return x.cls.cd === it.cls.cd; })) candidatos.push(it);
          });
        });
      }
      if (candidatos.length === 0 && res.regrasGerais.length > 0) {
        candidatos.push(res.regrasGerais[0]);
      }

      var top = null;
      if (companyRule) {
        top = candidatos.find(function (x) { return x.cls.cd === companyRule.cClassTrib; }) ||
          res.regrasGerais.find(function (x) { return x.cls.cd === companyRule.cClassTrib; });
        if (!top) {
          var directCls = Array.from(_clsById.values()).find(function (c) { return c.tributo === 'IBS_CBS' && c.cd === companyRule.cClassTrib; });
          if (directCls) top = buildResultItem(directCls, res.data, 'REGRA_EMPRESA', [], []);
        }
      }
      if (!top) {
        if (useCompAsPrimary) {
          if (prioComp.regra.categoria === 'MONOFASICO_ART172') {
            var preferCode = (opts && Number(opts.dfeId) === 3) ? '620006' : '620001';
            top = prioComp.itens.find(function (x) { return x.cls.cd === preferCode; }) || prioComp.itens[0];
          } else {
            top = prioComp.itens[0];
          }
        } else {
          top = res.recomendadosAnexo[0] || res.regrasGerais[0] || null;
        }
      }

      return {
        lineNo: row.lineNo,
        sku: row.sku,
        descErp: row.descErp,
        entrada: row.ncmRaw,
        ncm: res.ncm,
        ncmFormatado: res.ncmFormatado,
        status: companyRule
          ? 'REGRA_EMPRESA'
          : (res.recomendadosAnexo.length > 0
              ? 'ANEXO_LC214'
              : (useCompAsPrimary ? ('COMPLEMENTAR_' + prioComp.regra.categoria) : 'REGRA_GERAL')),
        companyRule: companyRule,
        compBadge: useCompAsPrimary ? prioComp.regra.badge : null,
        compCategoria: useCompAsPrimary ? prioComp.regra.categoria : null,
        compCondicionalBadge: condComp ? condComp.regra.badge : null,
        compCondicionalCategoria: condComp ? condComp.regra.categoria : null,
        descricao: res.ncmRow.desc,
        qtdAnexo: res.recomendadosAnexo.length,
        qtdComp: useCompAsPrimary ? prioComp.itens.length : 0,
        qtdGeral: res.regrasGerais.length,
        ambiguo: !companyRule && candidatos.length > 1,
        opcoes: candidatos.map(function (c) {
          return {
            cstCd: c.cls.cstCd,
            cd: c.cls.cd,
            desc: c.cls.desc,
            redCbs: c.reducoes.cbs,
            redIbs: c.reducoes.ibs,
            tag: c.compBadge || (c.kind === 'ANEXO_PERMITIDO' ? 'Anexo LC 214' : 'Geral')
          };
        }),
        principalCst: top ? top.cls.cstCd : '-',
        principalCClass: top ? top.cls.cd : '-',
        principalDesc: top ? top.cls.desc : '-',
        redCbs: top ? top.reducoes.cbs : null,
        redIbs: top ? top.reducoes.ibs : null,
        impostoSeletivo: res.impostoSeletivo
      };
    });
  }

  function classifyBatch(rawText, options) {
    return classifyErpBatch(rawText, options);
  }

  function getAtoresAgrupados(papel, data) {
    if (!_ds) return [];
    var grupos = (_ds.gruposAtor || []).filter(function (g) { return isVigente(g.ini, g.fim, data); });
    var atores = (_ds.atores || []).filter(function (a) {
      if (!isVigente(a.ini, a.fim, data)) return false;
      if (papel === 'Fornecedor') return a.ehFornecedor === 1;
      if (papel === 'Adquirente') return a.ehAdquirente === 1;
      return true;
    });
    return grupos
      .map(function (g) {
        return {
          id: g.id,
          desc: g.desc,
          atores: atores.filter(function (a) { return a.grupoId === g.id; })
        };
      })
      .filter(function (g) { return g.atores.length > 0; });
  }

  global.RTCEngine = {
    init: init,
    normalizeNcm: normalizeNcm,
    formatNcm: formatNcm,
    isVigente: isVigente,
    stripAccents: stripAccents,
    searchNcmSuggestions: searchNcmSuggestions,
    classifyNcm: classifyNcm,
    evaluateImpostoSeletivo: evaluateImpostoSeletivo,
    getNcmsForClassificacao: getNcmsForClassificacao,
    getClassificacaoById: getClassificacaoById,
    getCatalog: getCatalog,
    classifyBatch: classifyBatch,
    classifyErpBatch: classifyErpBatch,
    getAtoresAgrupados: getAtoresAgrupados,
    getAliquotasReferencia: getAliquotasReferencia,
    formatNbs: formatNbs,
    searchServices: searchServices,
    classifyService: classifyService,
    getTipoRbSnInfo: getTipoRbSnInfo,
    getUfs: getUfs,
    getMunicipiosByUf: getMunicipiosByUf,
    getTransitionPreset: getTransitionPreset,
    simulateTax: simulateTax,
    simulateIsTax: simulateIsTax,
    compareNcmDates: compareNcmDates
  };
})(window);
