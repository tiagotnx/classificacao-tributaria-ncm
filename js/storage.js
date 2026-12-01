(function (global) {
  'use strict';

  var DB_NAME = 'RTCClassificacaoNCM_v1';
  var DB_VERSION = 2;
  var PREFS_KEY = 'rtc_ncm_prefs_v1';
  var FALLBACK_FAVS_KEY = 'rtc_ncm_favs_fallback_v1';
  var FALLBACK_HIST_KEY = 'rtc_ncm_hist_fallback_v1';
  var FALLBACK_COMPANY_KEY = 'rtc_ncm_company_rules_v1';
  var BASE_STORES = [
    'meta',
    'ncms',
    'csts',
    'classificacoes',
    'anexos',
    'ncmAplicavel',
    'excecaoNcmAplicavel',
    'auxiliares'
  ];

  var DEFAULT_PREFS = {
    dfe: 'NF-e',
    dataVigencia: '2026-11-30',
    apenasComAnexo: true,
    destaqueMonofasico: true,
    regrasComplementaresAtivas: true,
    viewMode: 'cartoes',
    theme: 'light',
    lastNcm: ''
  };

  var REGRAS_COMPLEMENTARES_VERSION = 2;

  var PAPEIS_MONO_MISTURA_EAC = {
    '620001': 'Refinaria, produtor, CPQ ou importador — incidência única (Art. 172)',
    '620002': 'Retenção e recolhimento na mistura Gasolina A + EAC (Art. 178)',
    '620003': 'Responsabilidade de retenção por terceiros — Gasolina A + EAC (Art. 178)',
    '620004': 'Mistura de EAC com Gasolina A em percentual superior ao obrigatório (Art. 179, II, a)',
    '620005': 'Mistura de EAC com Gasolina A em percentual inferior ao obrigatório (Art. 179, II, b)',
    '620006': 'Distribuidora, revenda ou varejo — tributação cobrada anteriormente (Art. 180)',
    '620007': 'Excepcional: estorno por perecimento, deterioração, roubo, furto ou extravio (Art. 47, § 6º)'
  };

  var PAPEIS_MONO_SIMPLES = {
    '620001': 'Refinaria, produtor ou importador — incidência única na saída/importação (Art. 172)',
    '620006': 'Distribuidora, revenda ou varejo — tributação cobrada anteriormente (Art. 180)',
    '620007': 'Excepcional: estorno por perecimento, deterioração, roubo, furto ou extravio (Art. 47, § 6º)'
  };

  var PAPEIS_ANVISA_PADRAO = {
    '200032': 'Regra geral (Red. 60%): medicamento registrado na Anvisa ou manipulado (ressalvados os de alíquota zero)',
    '200009': 'Alíquota zero (Red. 100%): medicamento incluído na lista específica MS/MF do Anexo XIV (Art. 146)',
    '200010': 'Alíquota zero (Red. 100%): medicamento registrado na Anvisa adquirido por órgão da Administração Pública',
    '200053': 'Redução de 60%: medicamento registrado na Anvisa classificado como soro ou vacina'
  };

  var CODIGOS_MONO_MISTURA_EAC = ['620001', '620002', '620003', '620004', '620005', '620006', '620007'];
  var CODIGOS_MONO_SIMPLES = ['620001', '620006', '620007'];

  // Camada complementar v2 (28 regras):
  // 1) SVRS_ANEXO_9XXXX (2): NCMs publicados nos modais do Portal SVRS ausentes na NCM_APLICAVEL da RFB
  // 2) MONOFASICO_ART172 (16): Combustíveis do Art. 172 da LC 214/2025 (CST 620)
  // 3) MEDICAMENTO_ANVISA (3): Capítulos 30.02, 30.03 e 30.04 condicionados a registro Anvisa
  // 4) IMUNIDADE_LIVROS (6): Livros, jornais, periódicos e papel destinado à impressão (Art. 9º / CF Art. 150)
  // 5) AUTOMOVEL_PCD_TAXI (1): Automóveis de fabricação nacional para taxistas/PCD (Art. 149)
  var DEFAULT_REGRAS_COMPLEMENTARES = [
    // --- Grupo 1: Vínculos oficiais no Portal SVRS (Anexos 9xxxx) ---
    {
      id: 'svrs-90281-energia',
      ncm: '27160000',
      matchType: 'exact',
      categoria: 'SVRS_ANEXO_9XXXX',
      badge: 'Anexo SVRS 90281',
      tituloGrupo: 'Anexo SVRS 90281 — Energia Elétrica (CST 510)',
      produto: 'Energia elétrica',
      fundamento: 'Art. 28 da LC nº 214/2025',
      origem: 'Portal da Conformidade Fácil (SVRS) — Anexo 90281',
      unidadeAdRem: '',
      condicao: '',
      notaOperacional: 'Operações sujeitas a diferimento com energia elétrica (importação, geração, comercialização, distribuição e transmissão). NCM publicado no modal do Anexo 90281 do Portal SVRS.',
      codigos: ['510001'],
      suprimirCstNosGerais: null,
      papeis: {
        '510001': 'Diferimento nas operações com energia elétrica conforme Art. 28 da LC nº 214/2025'
      },
      priorizarNoLote: true
    },
    {
      id: 'svrs-91471-menstrual',
      ncm: '96190000',
      matchType: 'exact',
      categoria: 'SVRS_ANEXO_9XXXX',
      badge: 'Anexo SVRS 91471',
      tituloGrupo: 'Anexo SVRS 91471 — Cuidados Básicos à Saúde Menstrual (CST 200)',
      produto: 'Tampões e absorventes higiênicos (saúde menstrual)',
      fundamento: 'Art. 147 da LC nº 214/2025',
      origem: 'Portal da Conformidade Fácil (SVRS) — Anexo 91471',
      unidadeAdRem: '',
      condicao: 'Aplicável exclusivamente a tampões higiênicos, absorventes higiênicos internos ou externos, coletores menstruais e calcinhas absorventes (não abrange fraldas infantis/geriátricas classificadas no mesmo NCM).',
      notaOperacional: 'Redução de 100% das alíquotas de IBS e CBS. NCM publicado no modal do Anexo 91471 do Portal SVRS.',
      codigos: ['200013'],
      suprimirCstNosGerais: null,
      papeis: {
        '200013': 'Alíquota zero (Red. 100%) exclusiva para produtos de cuidados básicos à saúde menstrual (Art. 147)'
      },
      priorizarNoLote: true
    },

    // --- Grupo 2: Combustíveis Monofásicos (Art. 172 da LC 214/2025 — CST 620) ---
    {
      id: 'mono-27101259',
      ncm: '27101259',
      matchType: 'exact',
      categoria: 'MONOFASICO_ART172',
      badge: 'Monofásico Art. 172, I',
      tituloGrupo: 'CST 620 — Tributação Monofásica sobre Combustíveis',
      produto: 'Gasolina automotiva e suas correntes',
      fundamento: 'Art. 172, I, Arts. 178–180 da LC nº 214/2025',
      origem: 'Art. 172 da LC 214/2025 (combustível com mistura EAC)',
      unidadeAdRem: 'L (litro)',
      condicao: '',
      notaOperacional: 'Incidência única no produtor/importador (620001). Distribuidoras/postos utilizam 620006. Inclui 620002–620005 aplicáveis à retenção/mistura de EAC com Gasolina A (Arts. 178 e 179).',
      codigos: CODIGOS_MONO_MISTURA_EAC,
      suprimirCstNosGerais: '620',
      papeis: PAPEIS_MONO_MISTURA_EAC,
      priorizarNoLote: true
    },
    {
      id: 'mono-22071010',
      ncm: '22071010',
      matchType: 'exact',
      categoria: 'MONOFASICO_ART172',
      badge: 'Monofásico Art. 172, II',
      tituloGrupo: 'CST 620 — Tributação Monofásica sobre Combustíveis',
      produto: 'Etanol anidro combustível (EAC)',
      fundamento: 'Art. 172, II, Arts. 178–180 da LC nº 214/2025',
      origem: 'Art. 172 da LC 214/2025 (combustível com mistura em Gasolina A)',
      unidadeAdRem: 'L (litro)',
      condicao: 'Regime monofásico aplicável quando destinado a uso combustível / mistura com gasolina A (inclui 620002–620005 conforme Arts. 178 e 179).',
      notaOperacional: 'Usina/importador: 620001; retenção/mistura EAC com Gasolina A: 620002–620005; revenda: 620006.',
      codigos: CODIGOS_MONO_MISTURA_EAC,
      suprimirCstNosGerais: '620',
      papeis: PAPEIS_MONO_MISTURA_EAC,
      priorizarNoLote: true
    },
    {
      id: 'mono-22072011',
      ncm: '22072011',
      matchType: 'exact',
      categoria: 'MONOFASICO_ART172',
      badge: 'Monofásico Art. 172, II',
      tituloGrupo: 'CST 620 — Tributação Monofásica sobre Combustíveis',
      produto: 'Etanol anidro combustível desnaturado (EAC)',
      fundamento: 'Art. 172, II, Arts. 178–180 da LC nº 214/2025',
      origem: 'Art. 172 da LC 214/2025 (combustível com mistura em Gasolina A)',
      unidadeAdRem: 'L (litro)',
      condicao: 'Regime monofásico aplicável quando destinado a uso combustível / mistura com gasolina A.',
      notaOperacional: 'Inclui códigos 620002–620005 da retenção/mistura de EAC com Gasolina A (Arts. 178 e 179).',
      codigos: CODIGOS_MONO_MISTURA_EAC,
      suprimirCstNosGerais: '620',
      papeis: PAPEIS_MONO_MISTURA_EAC,
      priorizarNoLote: true
    },
    {
      id: 'mono-27111910',
      ncm: '27111910',
      matchType: 'exact',
      categoria: 'MONOFASICO_ART172',
      badge: 'Monofásico Art. 172, V',
      tituloGrupo: 'CST 620 — Tributação Monofásica sobre Combustíveis',
      produto: 'Gás liquefeito de petróleo (GLP / gás de cozinha)',
      fundamento: 'Art. 172, V e Art. 180 da LC nº 214/2025',
      origem: 'Art. 172, V da LC 214/2025',
      unidadeAdRem: 'kg (quilograma)',
      condicao: '',
      notaOperacional: 'Apenas 620001 (refinaria/produtor/importador), 620006 (distribuidora/revenda/varejo NF-e e NFC-e) e 620007 (estorno por perda/roubo/extravio). Os códigos 620002–620005 não se aplicam ao GLP por serem exclusivos da mistura de EAC com Gasolina A (Arts. 178 e 179).',
      codigos: CODIGOS_MONO_SIMPLES,
      suprimirCstNosGerais: '620',
      papeis: PAPEIS_MONO_SIMPLES,
      priorizarNoLote: true
    },
    {
      id: 'mono-27111210',
      ncm: '27111210',
      matchType: 'exact',
      categoria: 'MONOFASICO_ART172',
      badge: 'Monofásico Art. 172, V',
      tituloGrupo: 'CST 620 — Tributação Monofásica sobre Combustíveis',
      produto: 'Propano bruto liquefeito (corrente de GLP/GLGN)',
      fundamento: 'Art. 172, V e Art. 180 da LC nº 214/2025',
      origem: 'Art. 172, V da LC 214/2025',
      unidadeAdRem: 'kg (quilograma)',
      condicao: 'Aplicável quando caracterizado como GLP/GLGN combustível.',
      notaOperacional: 'Produtor/importador: 620001; revenda/distribuidora: 620006; estorno por perda/extravio: 620007.',
      codigos: CODIGOS_MONO_SIMPLES,
      suprimirCstNosGerais: '620',
      papeis: PAPEIS_MONO_SIMPLES,
      priorizarNoLote: true
    },
    {
      id: 'mono-27111290',
      ncm: '27111290',
      matchType: 'exact',
      categoria: 'MONOFASICO_ART172',
      badge: 'Monofásico Art. 172, V',
      tituloGrupo: 'CST 620 — Tributação Monofásica sobre Combustíveis',
      produto: 'Outros propanos liquefeitos (corrente de GLP/GLGN)',
      fundamento: 'Art. 172, V e Art. 180 da LC nº 214/2025',
      origem: 'Art. 172, V da LC 214/2025',
      unidadeAdRem: 'kg (quilograma)',
      condicao: 'Aplicável quando caracterizado como GLP/GLGN combustível.',
      notaOperacional: 'Produtor/importador: 620001; revenda/distribuidora: 620006; estorno por perda/extravio: 620007.',
      codigos: CODIGOS_MONO_SIMPLES,
      suprimirCstNosGerais: '620',
      papeis: PAPEIS_MONO_SIMPLES,
      priorizarNoLote: true
    },
    {
      id: 'mono-27111300',
      ncm: '27111300',
      matchType: 'exact',
      categoria: 'MONOFASICO_ART172',
      badge: 'Monofásico Art. 172, V',
      tituloGrupo: 'CST 620 — Tributação Monofásica sobre Combustíveis',
      produto: 'Butanos liquefeitos (corrente de GLP/GLGN)',
      fundamento: 'Art. 172, V e Art. 180 da LC nº 214/2025',
      origem: 'Art. 172, V da LC 214/2025',
      unidadeAdRem: 'kg (quilograma)',
      condicao: 'Aplicável quando caracterizado como GLP/GLGN combustível.',
      notaOperacional: 'Produtor/importador: 620001; revenda/distribuidora: 620006; estorno por perda/extravio: 620007.',
      codigos: CODIGOS_MONO_SIMPLES,
      suprimirCstNosGerais: '620',
      papeis: PAPEIS_MONO_SIMPLES,
      priorizarNoLote: true
    },
    {
      id: 'mono-27101921',
      ncm: '27101921',
      matchType: 'exact',
      categoria: 'MONOFASICO_ART172',
      badge: 'Monofásico Art. 172, III',
      tituloGrupo: 'CST 620 — Tributação Monofásica sobre Combustíveis',
      produto: 'Óleo diesel e suas correntes',
      fundamento: 'Art. 172, III e Art. 180 da LC nº 214/2025',
      origem: 'Art. 172, III da LC 214/2025',
      unidadeAdRem: 'L (litro)',
      condicao: '',
      notaOperacional: 'Produtor/importador: 620001; distribuidoras e postos revendedores: 620006; estorno excepcional: 620007.',
      codigos: CODIGOS_MONO_SIMPLES,
      suprimirCstNosGerais: '620',
      papeis: PAPEIS_MONO_SIMPLES,
      priorizarNoLote: true
    },
    {
      id: 'mono-38260000',
      ncm: '38260000',
      matchType: 'exact',
      categoria: 'MONOFASICO_ART172',
      badge: 'Monofásico Art. 172, IV',
      tituloGrupo: 'CST 620 — Tributação Monofásica sobre Combustíveis',
      produto: 'Biodiesel (B100)',
      fundamento: 'Art. 172, IV e Art. 180 da LC nº 214/2025',
      origem: 'Art. 172, IV da LC 214/2025',
      unidadeAdRem: 'L (litro)',
      condicao: '',
      notaOperacional: 'Produtor/importador: 620001; distribuidora/revenda: 620006; estorno excepcional: 620007.',
      codigos: CODIGOS_MONO_SIMPLES,
      suprimirCstNosGerais: '620',
      papeis: PAPEIS_MONO_SIMPLES,
      priorizarNoLote: true
    },
    {
      id: 'mono-27101251',
      ncm: '27101251',
      matchType: 'exact',
      categoria: 'MONOFASICO_ART172',
      badge: 'Monofásico Art. 172, I',
      tituloGrupo: 'CST 620 — Tributação Monofásica sobre Combustíveis',
      produto: 'Gasolina de aviação',
      fundamento: 'Art. 172, I e Art. 180 da LC nº 214/2025',
      origem: 'Art. 172, I da LC 214/2025',
      unidadeAdRem: 'L (litro)',
      condicao: '',
      notaOperacional: 'Produtor/importador: 620001; revenda: 620006; estorno excepcional: 620007.',
      codigos: CODIGOS_MONO_SIMPLES,
      suprimirCstNosGerais: '620',
      papeis: PAPEIS_MONO_SIMPLES,
      priorizarNoLote: true
    },
    {
      id: 'mono-22071090',
      ncm: '22071090',
      matchType: 'exact',
      categoria: 'MONOFASICO_ART172',
      badge: 'Monofásico Art. 172, VI',
      tituloGrupo: 'CST 620 — Tributação Monofásica sobre Combustíveis',
      produto: 'Etanol hidratado combustível (EHC)',
      fundamento: 'Art. 172, VI e Art. 180 da LC nº 214/2025',
      origem: 'Art. 172, VI da LC 214/2025',
      unidadeAdRem: 'L (litro)',
      condicao: 'Aplicável quando comercializado como etanol hidratado combustível (EHC).',
      notaOperacional: 'Usina/importador: 620001; distribuidora/posto: 620006; estorno excepcional: 620007.',
      codigos: CODIGOS_MONO_SIMPLES,
      suprimirCstNosGerais: '620',
      papeis: PAPEIS_MONO_SIMPLES,
      priorizarNoLote: true
    },
    {
      id: 'mono-22072019',
      ncm: '22072019',
      matchType: 'exact',
      categoria: 'MONOFASICO_ART172',
      badge: 'Monofásico Art. 172, VI',
      tituloGrupo: 'CST 620 — Tributação Monofásica sobre Combustíveis',
      produto: 'Etanol hidratado combustível desnaturado (EHC)',
      fundamento: 'Art. 172, VI e Art. 180 da LC nº 214/2025',
      origem: 'Art. 172, VI da LC 214/2025',
      unidadeAdRem: 'L (litro)',
      condicao: 'Aplicável quando comercializado como etanol hidratado combustível (EHC).',
      notaOperacional: 'Usina/importador: 620001; distribuidora/posto: 620006; estorno excepcional: 620007.',
      codigos: CODIGOS_MONO_SIMPLES,
      suprimirCstNosGerais: '620',
      papeis: PAPEIS_MONO_SIMPLES,
      priorizarNoLote: true
    },
    {
      id: 'mono-27101911',
      ncm: '27101911',
      matchType: 'exact',
      categoria: 'MONOFASICO_ART172',
      badge: 'Monofásico Art. 172, VII',
      tituloGrupo: 'CST 620 — Tributação Monofásica sobre Combustíveis',
      produto: 'Querosene de aviação (QAV)',
      fundamento: 'Art. 172, VII e Art. 180 da LC nº 214/2025',
      origem: 'Art. 172, VII da LC 214/2025',
      unidadeAdRem: 'L (litro)',
      condicao: '',
      notaOperacional: 'Produtor/importador: 620001; revenda: 620006; estorno excepcional: 620007.',
      codigos: CODIGOS_MONO_SIMPLES,
      suprimirCstNosGerais: '620',
      papeis: PAPEIS_MONO_SIMPLES,
      priorizarNoLote: true
    },
    {
      id: 'mono-27101922',
      ncm: '27101922',
      matchType: 'exact',
      categoria: 'MONOFASICO_ART172',
      badge: 'Monofásico Art. 172, VIII',
      tituloGrupo: 'CST 620 — Tributação Monofásica sobre Combustíveis',
      produto: 'Óleo combustível (Fuel-oil)',
      fundamento: 'Art. 172, VIII e Art. 180 da LC nº 214/2025',
      origem: 'Art. 172, VIII da LC 214/2025',
      unidadeAdRem: 'kg (quilograma)',
      condicao: '',
      notaOperacional: 'Produtor/importador: 620001; revenda: 620006; estorno excepcional: 620007.',
      codigos: CODIGOS_MONO_SIMPLES,
      suprimirCstNosGerais: '620',
      papeis: PAPEIS_MONO_SIMPLES,
      priorizarNoLote: true
    },
    {
      id: 'mono-27111100',
      ncm: '27111100',
      matchType: 'exact',
      categoria: 'MONOFASICO_ART172',
      badge: 'Monofásico Art. 172, IX',
      tituloGrupo: 'CST 620 — Tributação Monofásica sobre Combustíveis',
      produto: 'Gás natural liquefeito (GNL)',
      fundamento: 'Art. 172, IX e Art. 180 da LC nº 214/2025',
      origem: 'Art. 172, IX da LC 214/2025',
      unidadeAdRem: 'm³ (metro cúbico)',
      condicao: 'Aplicável ao gás natural liquefeito destinado a uso combustível.',
      notaOperacional: 'Produtor/importador: 620001; revenda: 620006; estorno excepcional: 620007.',
      codigos: CODIGOS_MONO_SIMPLES,
      suprimirCstNosGerais: '620',
      papeis: PAPEIS_MONO_SIMPLES,
      priorizarNoLote: true
    },
    {
      id: 'mono-27112100',
      ncm: '27112100',
      matchType: 'exact',
      categoria: 'MONOFASICO_ART172',
      badge: 'Monofásico Art. 172, IX–XI',
      tituloGrupo: 'CST 620 — Tributação Monofásica sobre Combustíveis',
      produto: 'Gás natural processado / Biometano / GNV',
      fundamento: 'Art. 172, IX, X e XI e Art. 180 da LC nº 214/2025',
      origem: 'Art. 172, IX–XI da LC 214/2025',
      unidadeAdRem: 'm³ (metro cúbico)',
      condicao: '',
      notaOperacional: 'Produtor/importador: 620001; distribuidora/posto GNV: 620006; estorno excepcional: 620007.',
      codigos: CODIGOS_MONO_SIMPLES,
      suprimirCstNosGerais: '620',
      papeis: PAPEIS_MONO_SIMPLES,
      priorizarNoLote: true
    },

    // --- Grupo 3: Medicamentos condicionados a registro Anvisa (Arts. 133 e 146) ---
    {
      id: 'anvisa-3002',
      ncm: '3002',
      matchType: 'prefix',
      categoria: 'MEDICAMENTO_ANVISA',
      badge: 'Anvisa / Soros e Vacinas',
      tituloGrupo: 'Medicamentos, Soros e Vacinas — Registro Anvisa (CST 200)',
      produto: 'Soros, vacinas e produtos imunológicos (Posição 30.02)',
      fundamento: 'Arts. 133 e 146 da LC nº 214/2025',
      origem: 'Critério legal (Registro Anvisa — não listado por NCM fixo na RFB)',
      unidadeAdRem: '',
      condicao: 'O benefício exige registro válido na Anvisa (ou manipulação em farmácia conforme o código). Produtos não registrados como medicamento seguem tributação normal.',
      notaOperacional: 'Soros e vacinas registrados na Anvisa utilizam 200053 (60%), 200009 (100% lista MS/MF) ou 200010 (100% órgãos públicos).',
      codigos: ['200053', '200009', '200010', '200032'],
      suprimirCstNosGerais: null,
      papeis: PAPEIS_ANVISA_PADRAO,
      priorizarNoLote: false
    },
    {
      id: 'anvisa-3003',
      ncm: '3003',
      matchType: 'prefix',
      categoria: 'MEDICAMENTO_ANVISA',
      badge: 'Anvisa / Medicamentos',
      tituloGrupo: 'Medicamentos com Registro na Anvisa (CST 200)',
      produto: 'Medicamentos não acondicionados para venda a retalho (Posição 30.03)',
      fundamento: 'Arts. 133 e 146 da LC nº 214/2025',
      origem: 'Critério legal (Registro Anvisa — não listado por NCM fixo na RFB)',
      unidadeAdRem: '',
      condicao: 'Aplicável apenas a medicamentos com registro na Anvisa ou manipulados (Art. 133). A alíquota zero (200009) restringe-se à lista conjunta MS/MF (Anexo XIV).',
      notaOperacional: 'Redução de 60% como regra geral para medicamentos Anvisa (200032) ou redução de 100% para lista específica/órgãos públicos (200009 / 200010).',
      codigos: ['200032', '200009', '200010'],
      suprimirCstNosGerais: null,
      papeis: PAPEIS_ANVISA_PADRAO,
      priorizarNoLote: false
    },
    {
      id: 'anvisa-3004',
      ncm: '3004',
      matchType: 'prefix',
      categoria: 'MEDICAMENTO_ANVISA',
      badge: 'Anvisa / Medicamentos',
      tituloGrupo: 'Medicamentos com Registro na Anvisa (CST 200)',
      produto: 'Medicamentos acondicionados em doses ou para retalho (Posição 30.04)',
      fundamento: 'Arts. 133 e 146 da LC nº 214/2025',
      origem: 'Critério legal (Registro Anvisa — não listado por NCM fixo na RFB)',
      unidadeAdRem: '',
      condicao: 'Aplicável apenas a medicamentos com registro na Anvisa ou manipulados. Para uso veterinário, observe os códigos do Anexo IX já listados abaixo (200038 / 515001).',
      notaOperacional: 'Uso humano registrado na Anvisa: 200032 (Red. 60%), 200009 (Red. 100% lista MS/MF) ou 200010 (Red. 100% Administração Pública).',
      codigos: ['200032', '200009', '200010'],
      suprimirCstNosGerais: null,
      papeis: PAPEIS_ANVISA_PADRAO,
      priorizarNoLote: false
    },

    // --- Grupo 4: Imunidade de Livros, Jornais, Periódicos e Papel (CF Art. 150, VI, "d" & Art. 9º LC 214) ---
    {
      id: 'imun-4901',
      ncm: '4901',
      matchType: 'prefix',
      categoria: 'IMUNIDADE_LIVROS',
      badge: 'Imunidade Art. 9º',
      tituloGrupo: 'CST 410 — Imunidade de Livros, Jornais e Periódicos',
      produto: 'Livros, brochuras e impressos semelhantes (Posição 49.01)',
      fundamento: 'CF/88 Art. 150, VI, "d" e Art. 9º, IV da LC nº 214/2025',
      origem: 'Imunidade constitucional / LC 214/2025 (sem tabela fechada em NCM_APLICAVEL)',
      unidadeAdRem: '',
      condicao: 'Imunidade aplicável a livros, jornais, periódicos e ao papel destinado à sua impressão (não alcança impressos meramente publicitários ou agendas sem conteúdo editorial).',
      notaOperacional: 'Enquadramento no CST 410 — código 410008.',
      codigos: ['410008'],
      suprimirCstNosGerais: null,
      papeis: {
        '410008': 'Imunidade na operação com livros, jornais, periódicos e papel destinado à sua impressão'
      },
      priorizarNoLote: true
    },
    {
      id: 'imun-4902',
      ncm: '4902',
      matchType: 'prefix',
      categoria: 'IMUNIDADE_LIVROS',
      badge: 'Imunidade Art. 9º',
      tituloGrupo: 'CST 410 — Imunidade de Livros, Jornais e Periódicos',
      produto: 'Jornais e publicações periódicas (Posição 49.02)',
      fundamento: 'CF/88 Art. 150, VI, "d" e Art. 9º, IV da LC nº 214/2025',
      origem: 'Imunidade constitucional / LC 214/2025',
      unidadeAdRem: '',
      condicao: 'Imunidade aplicável a jornais e publicações periódicas, mesmo ilustrados ou que contenham publicidade.',
      notaOperacional: 'Enquadramento no CST 410 — código 410008.',
      codigos: ['410008'],
      suprimirCstNosGerais: null,
      papeis: {
        '410008': 'Imunidade na operação com jornais e publicações periódicas'
      },
      priorizarNoLote: true
    },
    {
      id: 'imun-4903',
      ncm: '4903',
      matchType: 'prefix',
      categoria: 'IMUNIDADE_LIVROS',
      badge: 'Imunidade Art. 9º',
      tituloGrupo: 'CST 410 — Imunidade de Livros, Jornais e Periódicos',
      produto: 'Álbuns ou livros de ilustrações infantis (Posição 49.03)',
      fundamento: 'CF/88 Art. 150, VI, "d" e Art. 9º, IV da LC nº 214/2025',
      origem: 'Imunidade constitucional / LC 214/2025',
      unidadeAdRem: '',
      condicao: 'Imunidade condicionada à caracterização como livro/publicação protegida pela imunidade editorial.',
      notaOperacional: 'Enquadramento no CST 410 — código 410008.',
      codigos: ['410008'],
      suprimirCstNosGerais: null,
      papeis: {
        '410008': 'Imunidade aplicável a álbuns e livros de ilustrações infantis'
      },
      priorizarNoLote: true
    },
    {
      id: 'imun-4904',
      ncm: '4904',
      matchType: 'prefix',
      categoria: 'IMUNIDADE_LIVROS',
      badge: 'Imunidade Art. 9º',
      tituloGrupo: 'CST 410 — Imunidade de Livros, Jornais e Periódicos',
      produto: 'Música manuscrita ou impressa (Posição 49.04)',
      fundamento: 'CF/88 Art. 150, VI, "d" e Art. 9º, IV da LC nº 214/2025',
      origem: 'Imunidade constitucional / LC 214/2025',
      unidadeAdRem: '',
      condicao: 'Imunidade condicionada à caracterização como publicação musical/editorial nos termos da CF/88 e Art. 9º.',
      notaOperacional: 'Enquadramento no CST 410 — código 410008.',
      codigos: ['410008'],
      suprimirCstNosGerais: null,
      papeis: {
        '410008': 'Imunidade aplicável a partituras e obras musicais impressas'
      },
      priorizarNoLote: true
    },
    {
      id: 'imun-4801',
      ncm: '4801',
      matchType: 'prefix',
      categoria: 'IMUNIDADE_LIVROS',
      badge: 'Imunidade Papel (Cond.)',
      tituloGrupo: 'CST 410 — Papel Destinado à Impressão de Livros/Jornais',
      produto: 'Papel-jornal em rolos ou em folhas (Posição 48.01)',
      fundamento: 'CF/88 Art. 150, VI, "d" e Art. 9º, IV da LC nº 214/2025',
      origem: 'Imunidade condicional (destinação editorial)',
      unidadeAdRem: '',
      condicao: 'Imunidade condicionada exclusivamente à destinação comprovada à impressão de livros, jornais e periódicos (controle fiscal / RecoPI). Sem essa destinação, tributa-se normalmente.',
      notaOperacional: 'Utilizar 410008 somente quando atendidos os requisitos de destinação editorial; caso contrário, seguir regra geral.',
      codigos: ['410008'],
      suprimirCstNosGerais: null,
      papeis: {
        '410008': 'Imunidade condicional ao papel destinado à impressão de livros, jornais e periódicos'
      },
      priorizarNoLote: false
    },
    {
      id: 'imun-4802',
      ncm: '4802',
      matchType: 'prefix',
      categoria: 'IMUNIDADE_LIVROS',
      badge: 'Imunidade Papel (Cond.)',
      tituloGrupo: 'CST 410 — Papel Destinado à Impressão de Livros/Jornais',
      produto: 'Papel e cartão não revestidos para escrita/impressão (Posição 48.02)',
      fundamento: 'CF/88 Art. 150, VI, "d" e Art. 9º, IV da LC nº 214/2025',
      origem: 'Imunidade condicional (destinação editorial)',
      unidadeAdRem: '',
      condicao: 'Imunidade condicionada exclusivamente à destinação comprovada à impressão de livros, jornais e periódicos (controle fiscal / RecoPI). Sem essa destinação, tributa-se normalmente.',
      notaOperacional: 'Utilizar 410008 somente quando destinado à impressão editorial; demais usos seguem tributação integral.',
      codigos: ['410008'],
      suprimirCstNosGerais: null,
      papeis: {
        '410008': 'Imunidade condicional ao papel destinado à impressão de livros, jornais e periódicos'
      },
      priorizarNoLote: false
    },

    // --- Grupo 5: Automóveis para Taxistas e PCD (Art. 149 LC 214/2025) ---
    {
      id: 'pcd-8703',
      ncm: '8703',
      matchType: 'prefix',
      categoria: 'AUTOMOVEL_PCD_TAXI',
      badge: 'PCD / Taxista (Cond.)',
      tituloGrupo: 'Benefício Condicional — Automóveis PCD ou Taxista (CST 200)',
      produto: 'Automóveis de passageiros (Posição 87.03)',
      fundamento: 'Art. 149 da LC nº 214/2025',
      origem: 'Benefício condicional por adquirente (sem NCM fixo em NCM_APLICAVEL)',
      unidadeAdRem: '',
      condicao: 'Alíquota zero (Red. 100%) aplicável exclusivamente na venda direta de automóvel de fabricação nacional a motoristas profissionais (taxistas) ou pessoas com deficiência (PCD) habilitadas nos termos do Art. 149.',
      notaOperacional: 'Para compradores comuns, aplica-se a tributação integral (CST 000 / 000001).',
      codigos: ['200015'],
      suprimirCstNosGerais: null,
      papeis: {
        '200015': 'Redução de 100% na venda de automóvel nacional a taxista ou pessoa com deficiência (Art. 149)'
      },
      priorizarNoLote: false
    }
  ];

  var _db = null;
  var _storageMode = 'indexeddb';
  var _memoryBase = null;

  function safeLocalGet(key, fallback) {
    try {
      var raw = global.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function safeLocalSet(key, val) {
    try {
      global.localStorage.setItem(key, JSON.stringify(val));
      return true;
    } catch (_) {
      return false;
    }
  }

  function loadPrefs() {
    var saved = safeLocalGet(PREFS_KEY, {});
    var merged = Object.assign({}, DEFAULT_PREFS, saved || {});
    if (saved && saved.regrasComplementaresAtivas === undefined && saved.destaqueMonofasico !== undefined) {
      merged.regrasComplementaresAtivas = !!saved.destaqueMonofasico;
    }
    return merged;
  }

  function savePrefs(partial) {
    var next = Object.assign({}, loadPrefs(), partial || {});
    safeLocalSet(PREFS_KEY, next);
    return next;
  }

  function openDb() {
    return new Promise(function (resolve, reject) {
      if (!global.indexedDB) {
        reject(new Error('IndexedDB indisponível neste navegador.'));
        return;
      }
      var req = global.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = function (ev) {
        var db = ev.target.result;
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('ncms')) {
          var sNcm = db.createObjectStore('ncms', { keyPath: 'cd' });
          sNcm.createIndex('len', 'len', { unique: false });
        }
        if (!db.objectStoreNames.contains('csts')) {
          var sCst = db.createObjectStore('csts', { keyPath: 'id' });
          sCst.createIndex('cd', 'cd', { unique: false });
          sCst.createIndex('tributo', 'tributo', { unique: false });
        }
        if (!db.objectStoreNames.contains('classificacoes')) {
          var sCls = db.createObjectStore('classificacoes', { keyPath: 'id' });
          sCls.createIndex('cd', 'cd', { unique: false });
          sCls.createIndex('cstCd', 'cstCd', { unique: false });
          sCls.createIndex('tributo', 'tributo', { unique: false });
        }
        if (!db.objectStoreNames.contains('anexos')) {
          var sAnx = db.createObjectStore('anexos', { keyPath: 'id' });
          sAnx.createIndex('num', 'num', { unique: false });
        }
        if (!db.objectStoreNames.contains('ncmAplicavel')) {
          var sNa = db.createObjectStore('ncmAplicavel', { keyPath: 'id' });
          sNa.createIndex('ncm', 'ncm', { unique: false });
          sNa.createIndex('cltrId', 'cltrId', { unique: false });
        }
        if (!db.objectStoreNames.contains('excecaoNcmAplicavel')) {
          var sEx = db.createObjectStore('excecaoNcmAplicavel', { keyPath: 'id' });
          sEx.createIndex('ncmaId', 'ncmaId', { unique: false });
          sEx.createIndex('ncm', 'ncm', { unique: false });
        }
        if (!db.objectStoreNames.contains('auxiliares')) {
          db.createObjectStore('auxiliares', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('favoritos')) {
          db.createObjectStore('favoritos', { keyPath: 'ncm' });
        }
        if (!db.objectStoreNames.contains('historico')) {
          db.createObjectStore('historico', { keyPath: 'id', autoIncrement: true });
        }
        if (!db.objectStoreNames.contains('regrasEmpresa')) {
          db.createObjectStore('regrasEmpresa', { keyPath: 'id' });
        }
      };
      req.onsuccess = function (ev) {
        resolve(ev.target.result);
      };
      req.onerror = function () {
        reject(req.error || new Error('Erro ao abrir IndexedDB.'));
      };
    });
  }

  function idbGet(storeName, key) {
    return new Promise(function (resolve, reject) {
      var tx = _db.transaction(storeName, 'readonly');
      var req = tx.objectStore(storeName).get(key);
      req.onsuccess = function () { resolve(req.result || null); };
      req.onerror = function () { reject(req.error); };
    });
  }

  function idbGetAll(storeName) {
    return new Promise(function (resolve, reject) {
      var tx = _db.transaction(storeName, 'readonly');
      var req = tx.objectStore(storeName).getAll();
      req.onsuccess = function () { resolve(req.result || []); };
      req.onerror = function () { reject(req.error); };
    });
  }

  function idbCount(storeName) {
    return new Promise(function (resolve, reject) {
      var tx = _db.transaction(storeName, 'readonly');
      var req = tx.objectStore(storeName).count();
      req.onsuccess = function () { resolve(req.result || 0); };
      req.onerror = function () { reject(req.error); };
    });
  }

  function idbPutOne(storeName, value) {
    return new Promise(function (resolve, reject) {
      var tx = _db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(value);
      tx.oncomplete = function () { resolve(); };
      tx.onerror = function () { reject(tx.error); };
    });
  }

  function idbDeleteOne(storeName, key) {
    return new Promise(function (resolve, reject) {
      var tx = _db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).delete(key);
      tx.oncomplete = function () { resolve(); };
      tx.onerror = function () { reject(tx.error); };
    });
  }

  function idbClearStores(storeNames) {
    return new Promise(function (resolve, reject) {
      var tx = _db.transaction(storeNames, 'readwrite');
      storeNames.forEach(function (name) {
        tx.objectStore(name).clear();
      });
      tx.oncomplete = function () { resolve(); };
      tx.onerror = function () { reject(tx.error); };
    });
  }

  function idbBulkReplace(storeName, items, mapper) {
    return new Promise(function (resolve, reject) {
      var tx = _db.transaction(storeName, 'readwrite');
      var store = tx.objectStore(storeName);
      store.clear();
      for (var i = 0; i < items.length; i++) {
        store.put(mapper ? mapper(items[i]) : items[i]);
      }
      tx.oncomplete = function () { resolve(); };
      tx.onerror = function () { reject(tx.error); };
    });
  }

  function normalizeDatasetShape(raw) {
    return {
      meta: raw.meta || {},
      tributos: raw.tributos || [],
      csts: raw.csts || [],
      ncms: (raw.ncms || []).map(function (n) {
        return {
          cd: n.cd,
          desc: n.desc,
          ini: n.ini || null,
          fim: n.fim || null,
          len: (n.cd || '').length
        };
      }),
      anexos: raw.anexos || [],
      ncmAplicavel: raw.ncmAplicavel || [],
      excecaoNcmAplicavel: raw.excecaoNcmAplicavel || [],
      classificacoes: raw.classificacoes || [],
      impostoSeletivo: raw.impostoSeletivo || { adValorem: [], excecaoAdValorem: [], adRem: [], excecaoAdRem: [] },
      aliquotasReferencia: raw.aliquotasReferencia || [],
      gruposDfe: raw.gruposDfe || [],
      tiposDfe: raw.tiposDfe || [],
      gruposAtor: raw.gruposAtor || [],
      atores: raw.atores || [],
      nbs: raw.nbs || [],
      nbsAplicavel: raw.nbsAplicavel || [],
      lc116: raw.lc116 || [],
      indOp: raw.indOp || [],
      classifNbsIndopLc: raw.classifNbsIndopLc || [],
      ufs: raw.ufs || [],
      municipios: raw.municipios || [],
      tipoRbSn: raw.tipoRbSn || [],
      atividadesSn: raw.atividadesSn || [],
      regimesSn: raw.regimesSn || [],
      redutorCompraGov: raw.redutorCompraGov || [],
      transferenciasCbsGov: raw.transferenciasCbsGov || [],
      regrasComplementares: raw.regrasComplementares || DEFAULT_REGRAS_COMPLEMENTARES.slice()
    };
  }

  async function writeBaseToIndexedDb(dataset, onProgress) {
    var report = typeof onProgress === 'function' ? onProgress : function () {};
    var norm = normalizeDatasetShape(dataset);

    report(10, 'Gravando tabela de CSTs...');
    await idbBulkReplace('csts', norm.csts);

    report(25, 'Gravando classificações tributárias (cClassTrib)...');
    await idbBulkReplace('classificacoes', norm.classificacoes);

    report(40, 'Gravando anexos da LC 214/2025...');
    await idbBulkReplace('anexos', norm.anexos);

    report(52, 'Gravando vínculos e exceções NCM x Anexo...');
    await idbBulkReplace('ncmAplicavel', norm.ncmAplicavel);
    await idbBulkReplace('excecaoNcmAplicavel', norm.excecaoNcmAplicavel);

    report(68, 'Indexando 15.162 códigos NCM no IndexedDB...');
    await idbBulkReplace('ncms', norm.ncms);

    report(85, 'Gravando tabelas auxiliares (DF-e, Atores, NBS, UF/Municípios, SN)...');
    await idbBulkReplace('auxiliares', [
      { key: 'tributos', value: norm.tributos },
      { key: 'impostoSeletivo', value: norm.impostoSeletivo },
      { key: 'aliquotasReferencia', value: norm.aliquotasReferencia },
      { key: 'gruposDfe', value: norm.gruposDfe },
      { key: 'tiposDfe', value: norm.tiposDfe },
      { key: 'gruposAtor', value: norm.gruposAtor },
      { key: 'atores', value: norm.atores },
      { key: 'nbs', value: norm.nbs },
      { key: 'nbsAplicavel', value: norm.nbsAplicavel },
      { key: 'lc116', value: norm.lc116 },
      { key: 'indOp', value: norm.indOp },
      { key: 'classifNbsIndopLc', value: norm.classifNbsIndopLc },
      { key: 'ufs', value: norm.ufs },
      { key: 'municipios', value: norm.municipios },
      { key: 'tipoRbSn', value: norm.tipoRbSn },
      { key: 'atividadesSn', value: norm.atividadesSn },
      { key: 'regimesSn', value: norm.regimesSn },
      { key: 'redutorCompraGov', value: norm.redutorCompraGov },
      { key: 'transferenciasCbsGov', value: norm.transferenciasCbsGov },
      { key: 'regrasComplementares', version: REGRAS_COMPLEMENTARES_VERSION, value: norm.regrasComplementares }
    ]);

    await idbBulkReplace('meta', [
      {
        key: 'seedInfo',
        versaoDb: norm.meta.versaoDb || 'CUSTOM',
        dataVersaoDb: norm.meta.dataVersaoDb || '',
        descricaoVersao: norm.meta.descricaoVersao || '',
        geradoEm: norm.meta.geradoEm || new Date().toISOString(),
        fontes: norm.meta.fontes || [],
        totais: norm.meta.totais || {},
        importadoEm: new Date().toISOString()
      }
    ]);

    report(100, 'Base local pronta no navegador.');
    return norm;
  }

  async function readBaseFromIndexedDb(onProgress) {
    var report = typeof onProgress === 'function' ? onProgress : function () {};
    report(20, 'Lendo base tributária do IndexedDB...');
    var results = await Promise.all([
      idbGet('meta', 'seedInfo'),
      idbGetAll('ncms'),
      idbGetAll('csts'),
      idbGetAll('classificacoes'),
      idbGetAll('anexos'),
      idbGetAll('ncmAplicavel'),
      idbGetAll('excecaoNcmAplicavel'),
      idbGetAll('auxiliares')
    ]);
    report(90, 'Montando índices em memória...');

    var auxMap = {};
    var auxVersions = {};
    results[7].forEach(function (entry) {
      auxMap[entry.key] = entry.value;
      if (entry.version != null) auxVersions[entry.key] = entry.version;
    });

    if (!auxMap.regrasComplementares || (auxVersions.regrasComplementares || 0) < REGRAS_COMPLEMENTARES_VERSION) {
      auxMap.regrasComplementares = DEFAULT_REGRAS_COMPLEMENTARES.slice();
      try {
        await idbPutOne('auxiliares', {
          key: 'regrasComplementares',
          version: REGRAS_COMPLEMENTARES_VERSION,
          value: auxMap.regrasComplementares
        });
      } catch (_) {}
    }

    report(100, 'Base carregada do armazenamento local.');
    return {
      meta: results[0] || {},
      ncms: results[1],
      csts: results[2],
      classificacoes: results[3],
      anexos: results[4],
      ncmAplicavel: results[5],
      excecaoNcmAplicavel: results[6],
      tributos: auxMap.tributos || [],
      impostoSeletivo: auxMap.impostoSeletivo || { adValorem: [], excecaoAdValorem: [], adRem: [], excecaoAdRem: [] },
      aliquotasReferencia: auxMap.aliquotasReferencia || [],
      gruposDfe: auxMap.gruposDfe || [],
      tiposDfe: auxMap.tiposDfe || [],
      gruposAtor: auxMap.gruposAtor || [],
      atores: auxMap.atores || [],
      nbs: auxMap.nbs || [],
      nbsAplicavel: auxMap.nbsAplicavel || [],
      lc116: auxMap.lc116 || [],
      indOp: auxMap.indOp || [],
      classifNbsIndopLc: auxMap.classifNbsIndopLc || [],
      ufs: auxMap.ufs || [],
      municipios: auxMap.municipios || [],
      tipoRbSn: auxMap.tipoRbSn || [],
      atividadesSn: auxMap.atividadesSn || [],
      regimesSn: auxMap.regimesSn || [],
      redutorCompraGov: auxMap.redutorCompraGov || [],
      transferenciasCbsGov: auxMap.transferenciasCbsGov || [],
      regrasComplementares: auxMap.regrasComplementares || []
    };
  }

  async function init(onProgress) {
    var report = typeof onProgress === 'function' ? onProgress : function () {};
    var seed = global.__RTC_SEED_DATA__;

    try {
      _db = await openDb();
      _storageMode = 'indexeddb';
      var existingMeta = await idbGet('meta', 'seedInfo');
      var ncmCount = await idbCount('ncms');
      var clsCount = await idbCount('classificacoes');
      var nbsEntry = await idbGet('auxiliares', 'nbs');

      var needsSeed = !existingMeta || ncmCount === 0 || clsCount === 0 || !nbsEntry;
      if (!needsSeed && seed && seed.meta) {
        if (existingMeta.versaoDb !== seed.meta.versaoDb || existingMeta.geradoEm !== seed.meta.geradoEm) {
          if (!existingMeta.isCustomImport) {
            needsSeed = true;
          }
        }
      }

      if (needsSeed) {
        if (!seed) {
          throw new Error('Base inicial (data/rtc-dataset.js) não encontrada.');
        }
        var written = await writeBaseToIndexedDb(seed, report);
        var savedMeta = await idbGet('meta', 'seedInfo');
        written.meta = savedMeta || written.meta;
        written.storageMode = _storageMode;
        return written;
      }

      var loaded = await readBaseFromIndexedDb(report);
      loaded.storageMode = _storageMode;
      return loaded;
    } catch (err) {
      console.warn('IndexedDB indisponível; usando fallback em memória:', err);
      _storageMode = 'memory';
      if (!seed) {
        throw err;
      }
      _memoryBase = normalizeDatasetShape(seed);
      _memoryBase.storageMode = 'memory';
      report(100, 'Carregado em memória (IndexedDB bloqueado neste contexto).');
      return _memoryBase;
    }
  }

  async function resetToOfficialSeed(onProgress) {
    var seed = global.__RTC_SEED_DATA__;
    if (!seed) {
      throw new Error('Arquivo data/rtc-dataset.js não disponível para restauração.');
    }
    if (_storageMode === 'indexeddb' && _db) {
      var written = await writeBaseToIndexedDb(seed, onProgress);
      written.meta = (await idbGet('meta', 'seedInfo')) || written.meta;
      written.storageMode = 'indexeddb';
      return written;
    }
    _memoryBase = normalizeDatasetShape(seed);
    _memoryBase.storageMode = 'memory';
    return _memoryBase;
  }

  function computeDatasetDiff(oldDs, newDs) {
    if (!oldDs || !newDs) return null;
    var oldNcms = new Set((oldDs.ncms || []).map(function (n) { return n.cd; }));
    var newNcms = new Set((newDs.ncms || []).map(function (n) { return n.cd; }));
    var ncmsAdicionados = [];
    var ncmsRemovidos = [];
    newNcms.forEach(function (cd) { if (!oldNcms.has(cd)) ncmsAdicionados.push(cd); });
    oldNcms.forEach(function (cd) { if (!newNcms.has(cd)) ncmsRemovidos.push(cd); });

    var keyOf = function (c) { return c.tributo + ':' + c.cd; };
    var oldClsMap = new Map();
    (oldDs.classificacoes || []).forEach(function (c) { oldClsMap.set(keyOf(c), c); });
    var newClsMap = new Map();
    (newDs.classificacoes || []).forEach(function (c) { newClsMap.set(keyOf(c), c); });

    var cClassAdicionados = [];
    var cClassRemovidos = [];
    var cClassAlterados = [];

    newClsMap.forEach(function (nc, k) {
      var oc = oldClsMap.get(k);
      if (!oc) {
        cClassAdicionados.push(nc.cd + ' (' + nc.cstCd + ')');
      } else if (oc.desc !== nc.desc || oc.cstCd !== nc.cstCd || oc.fim !== nc.fim) {
        cClassAlterados.push(nc.cd + ' (' + nc.cstCd + ')');
      }
    });
    oldClsMap.forEach(function (oc, k) {
      if (!newClsMap.has(k)) cClassRemovidos.push(oc.cd + ' (' + oc.cstCd + ')');
    });

    return {
      oldVersao: (oldDs.meta && oldDs.meta.versaoDb) || 'Anterior',
      newVersao: (newDs.meta && newDs.meta.versaoDb) || 'Importada',
      ncmsAdicionados: ncmsAdicionados.length,
      ncmsRemovidos: ncmsRemovidos.length,
      cClassAdicionados: cClassAdicionados.length,
      cClassRemovidos: cClassRemovidos.length,
      cClassAlterados: cClassAlterados.length,
      amostraAlteracoes: cClassAdicionados.slice(0, 5).concat(cClassAlterados.slice(0, 5)).concat(ncmsAdicionados.slice(0, 5))
    };
  }

  async function importDatasetJson(parsed, onProgress) {
    if (!parsed) {
      throw new Error('JSON inválido ou vazio.');
    }

    var previous = (_storageMode === 'indexeddb' && _db) ? await readBaseFromIndexedDb() : _memoryBase;

    // Case 1: Full backup exported by this app
    if (parsed.dataset && parsed.dataset.ncms && parsed.dataset.classificacoes) {
      var diffBackup = computeDatasetDiff(previous, parsed.dataset);
      var restored = _storageMode === 'indexeddb' && _db
        ? await writeBaseToIndexedDb(parsed.dataset, onProgress)
        : normalizeDatasetShape(parsed.dataset);

      if (_storageMode === 'indexeddb' && _db) {
        if (Array.isArray(parsed.favoritos)) {
          await idbBulkReplace('favoritos', parsed.favoritos);
        }
        if (Array.isArray(parsed.historico)) {
          await idbBulkReplace('historico', parsed.historico);
        }
        if (Array.isArray(parsed.regrasEmpresa)) {
          await idbBulkReplace('regrasEmpresa', parsed.regrasEmpresa);
        }
        restored.meta = (await idbGet('meta', 'seedInfo')) || restored.meta;
      }
      restored.storageMode = _storageMode;
      return { kind: 'backup', dataset: restored, diff: diffBackup, message: 'Backup completo restaurado no IndexedDB.' };
    }

    // Case 2: Full rtc-dataset.json
    if (Array.isArray(parsed.ncms) && Array.isArray(parsed.classificacoes)) {
      var diffFull = computeDatasetDiff(previous, parsed);
      var ds = _storageMode === 'indexeddb' && _db
        ? await writeBaseToIndexedDb(parsed, onProgress)
        : normalizeDatasetShape(parsed);
      if (_storageMode === 'indexeddb' && _db) {
        var metaNow = (await idbGet('meta', 'seedInfo')) || ds.meta;
        metaNow.isCustomImport = true;
        await idbPutOne('meta', metaNow);
        ds.meta = metaNow;
      }
      ds.storageMode = _storageMode;
      return { kind: 'dataset', dataset: ds, diff: diffFull, message: 'Base completa RTC importada no IndexedDB.' };
    }

    // Case 3: Portal SVRS classificacao_tributaria.json (array of CST groups or cClassTrib rows)
    var rows = Array.isArray(parsed)
      ? parsed
      : (Array.isArray(parsed.classificacoes) ? parsed.classificacoes : (Array.isArray(parsed.data) ? parsed.data : null));

    if (rows && rows.length > 0) {
      var current = (_storageMode === 'indexeddb' && _db) ? await readBaseFromIndexedDb() : _memoryBase;
      if (!current) throw new Error('Base atual não carregada.');

      var byCd = {};
      current.classificacoes.forEach(function (c) {
        if (c.tributo === 'IBS_CBS') byCd[c.cd] = c;
      });

      var updatedCount = 0;
      rows.forEach(function (item) {
        // Support flat or grouped SVRS structures
        var nested = item.classificacoes || item.Classificacoes || item.cClassTribList;
        var flatList = Array.isArray(nested) ? nested : [item];
        flatList.forEach(function (entry) {
          var cd = entry.codigo || entry.cClassTrib || entry.cd || entry.CodigoClassificacaoTributaria || entry.CLTR_CD;
          if (!cd) return;
          var key = String(cd).trim();
          var target = byCd[key];
          if (target) {
            var desc = entry.descricao || entry.Descricao || entry.descricaoReduzida || entry.desc;
            if (desc) target.desc = String(desc);
            updatedCount++;
          }
        });
      });

      if (updatedCount === 0) {
        throw new Error('Nenhum código cClassTrib compatível encontrado no JSON informado.');
      }

      if (_storageMode === 'indexeddb' && _db) {
        await idbBulkReplace('classificacoes', current.classificacoes);
        var m = (await idbGet('meta', 'seedInfo')) || current.meta;
        m.svrsMergeEm = new Date().toISOString();
        m.svrsUpdatedCount = updatedCount;
        await idbPutOne('meta', m);
        current.meta = m;
      }
      current.storageMode = _storageMode;
      return {
        kind: 'svrs',
        dataset: current,
        message: 'Importação SVRS concluída: ' + updatedCount + ' classificações atualizadas.'
      };
    }

    throw new Error('Formato JSON não reconhecido. Use rtc-dataset.json, backup do app ou classificacao_tributaria.json (SVRS).');
  }

  async function listFavorites() {
    if (_storageMode === 'indexeddb' && _db) {
      var items = await idbGetAll('favoritos');
      return items.sort(function (a, b) {
        return (b.criadoEm || '').localeCompare(a.criadoEm || '');
      });
    }
    return safeLocalGet(FALLBACK_FAVS_KEY, []);
  }

  async function saveFavorite(fav) {
    var record = {
      ncm: fav.ncm,
      descricao: fav.descricao || '',
      nota: fav.nota || '',
      criadoEm: fav.criadoEm || new Date().toISOString()
    };
    if (_storageMode === 'indexeddb' && _db) {
      await idbPutOne('favoritos', record);
      return listFavorites();
    }
    var list = safeLocalGet(FALLBACK_FAVS_KEY, []).filter(function (f) { return f.ncm !== record.ncm; });
    list.unshift(record);
    safeLocalSet(FALLBACK_FAVS_KEY, list);
    return list;
  }

  async function removeFavorite(ncm) {
    if (_storageMode === 'indexeddb' && _db) {
      await idbDeleteOne('favoritos', ncm);
      return listFavorites();
    }
    var list = safeLocalGet(FALLBACK_FAVS_KEY, []).filter(function (f) { return f.ncm !== ncm; });
    safeLocalSet(FALLBACK_FAVS_KEY, list);
    return list;
  }

  async function listHistory() {
    if (_storageMode === 'indexeddb' && _db) {
      var items = await idbGetAll('historico');
      return items.sort(function (a, b) { return (b.id || 0) - (a.id || 0); });
    }
    return safeLocalGet(FALLBACK_HIST_KEY, []);
  }

  async function addHistory(entry) {
    var item = {
      ncm: entry.ncm,
      descricao: entry.descricao || '',
      dfe: entry.dfe || 'NF-e',
      data: entry.data || '',
      totalAnexos: entry.totalAnexos || 0,
      totalGerais: entry.totalGerais || 0,
      temIs: !!entry.temIs,
      consultadoEm: new Date().toISOString()
    };
    if (_storageMode === 'indexeddb' && _db) {
      var existing = await idbGetAll('historico');
      // Avoid immediate duplicate back-to-back entry
      if (existing.length > 0) {
        var last = existing[existing.length - 1];
        if (last.ncm === item.ncm && last.dfe === item.dfe && last.data === item.data) {
          item.id = last.id;
          await idbPutOne('historico', item);
          return listHistory();
        }
      }
      await idbPutOne('historico', item);
      var all = await idbGetAll('historico');
      if (all.length > 50) {
        var excess = all.slice(0, all.length - 50);
        for (var i = 0; i < excess.length; i++) {
          await idbDeleteOne('historico', excess[i].id);
        }
      }
      return listHistory();
    }
    var list = safeLocalGet(FALLBACK_HIST_KEY, []);
    list.unshift(Object.assign({ id: Date.now() }, item));
    if (list.length > 50) list = list.slice(0, 50);
    safeLocalSet(FALLBACK_HIST_KEY, list);
    return list;
  }

  async function clearHistory() {
    if (_storageMode === 'indexeddb' && _db) {
      await idbClearStores(['historico']);
      return [];
    }
    safeLocalSet(FALLBACK_HIST_KEY, []);
    return [];
  }

  async function listCompanyRules() {
    if (_storageMode === 'indexeddb' && _db) {
      var items = await idbGetAll('regrasEmpresa');
      return items.sort(function (a, b) {
        return (b.atualizadoEm || '').localeCompare(a.atualizadoEm || '');
      });
    }
    return safeLocalGet(FALLBACK_COMPANY_KEY, []);
  }

  async function saveCompanyRule(rule) {
    var record = {
      id: rule.id || ('emp-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6)),
      ncm: String(rule.ncm || '').replace(/\D+/g, ''),
      sku: String(rule.sku || '').trim(),
      cstCd: String(rule.cstCd || '').trim(),
      cClassTrib: String(rule.cClassTrib || '').trim(),
      parecer: String(rule.parecer || '').trim(),
      aprovadoPor: String(rule.aprovadoPor || '').trim(),
      atualizadoEm: new Date().toISOString()
    };
    if (_storageMode === 'indexeddb' && _db) {
      await idbPutOne('regrasEmpresa', record);
      return listCompanyRules();
    }
    var list = safeLocalGet(FALLBACK_COMPANY_KEY, []).filter(function (r) { return r.id !== record.id; });
    list.unshift(record);
    safeLocalSet(FALLBACK_COMPANY_KEY, list);
    return list;
  }

  async function deleteCompanyRule(id) {
    if (_storageMode === 'indexeddb' && _db) {
      await idbDeleteOne('regrasEmpresa', id);
      return listCompanyRules();
    }
    var list = safeLocalGet(FALLBACK_COMPANY_KEY, []).filter(function (r) { return r.id !== id; });
    safeLocalSet(FALLBACK_COMPANY_KEY, list);
    return list;
  }

  async function getStorageStats() {
    var counts = {};
    if (_storageMode === 'indexeddb' && _db) {
      var stores = BASE_STORES.concat(['favoritos', 'historico', 'regrasEmpresa']);
      var vals = await Promise.all(stores.map(function (s) { return idbCount(s); }));
      stores.forEach(function (s, idx) { counts[s] = vals[idx]; });
      var regComp = await idbGet('auxiliares', 'regrasComplementares');
      var regList = (regComp && Array.isArray(regComp.value)) ? regComp.value : [];
      counts.regrasComplementares = regList.length;
      counts.regrasComplementaresPorCategoria = {};
      regList.forEach(function (r) {
        counts.regrasComplementaresPorCategoria[r.categoria] = (counts.regrasComplementaresPorCategoria[r.categoria] || 0) + 1;
      });
      var nbsEntry = await idbGet('auxiliares', 'nbs');
      var lcEntry = await idbGet('auxiliares', 'lc116');
      var munEntry = await idbGet('auxiliares', 'municipios');
      counts.nbs = (nbsEntry && Array.isArray(nbsEntry.value)) ? nbsEntry.value.length : 0;
      counts.lc116 = (lcEntry && Array.isArray(lcEntry.value)) ? lcEntry.value.length : 0;
      counts.municipios = (munEntry && Array.isArray(munEntry.value)) ? munEntry.value.length : 0;
    } else if (_memoryBase) {
      var memList = _memoryBase.regrasComplementares || [];
      counts = {
        meta: 1,
        ncms: _memoryBase.ncms.length,
        csts: _memoryBase.csts.length,
        classificacoes: _memoryBase.classificacoes.length,
        anexos: _memoryBase.anexos.length,
        ncmAplicavel: _memoryBase.ncmAplicavel.length,
        excecaoNcmAplicavel: _memoryBase.excecaoNcmAplicavel.length,
        auxiliares: 20,
        nbs: (_memoryBase.nbs || []).length,
        lc116: (_memoryBase.lc116 || []).length,
        municipios: (_memoryBase.municipios || []).length,
        regrasEmpresa: safeLocalGet(FALLBACK_COMPANY_KEY, []).length,
        regrasComplementares: memList.length,
        regrasComplementaresPorCategoria: {},
        favoritos: safeLocalGet(FALLBACK_FAVS_KEY, []).length,
        historico: safeLocalGet(FALLBACK_HIST_KEY, []).length
      };
      memList.forEach(function (r) {
        counts.regrasComplementaresPorCategoria[r.categoria] = (counts.regrasComplementaresPorCategoria[r.categoria] || 0) + 1;
      });
    }

    var estimate = null;
    if (global.navigator && global.navigator.storage && typeof global.navigator.storage.estimate === 'function') {
      try {
        estimate = await global.navigator.storage.estimate();
      } catch (_) {}
    }

    return {
      mode: _storageMode,
      dbName: DB_NAME,
      counts: counts,
      estimate: estimate
    };
  }

  async function exportFullBackup() {
    var base = (_storageMode === 'indexeddb' && _db) ? await readBaseFromIndexedDb() : _memoryBase;
    var favs = await listFavorites();
    var hist = await listHistory();
    var company = await listCompanyRules();
    return {
      exportedAt: new Date().toISOString(),
      app: 'RTC Classifica NCM',
      prefs: loadPrefs(),
      favoritos: favs,
      historico: hist,
      regrasEmpresa: company,
      dataset: base
    };
  }

  global.RTCStorage = {
    init: init,
    resetToOfficialSeed: resetToOfficialSeed,
    importDatasetJson: importDatasetJson,
    loadPrefs: loadPrefs,
    savePrefs: savePrefs,
    listFavorites: listFavorites,
    saveFavorite: saveFavorite,
    removeFavorite: removeFavorite,
    listHistory: listHistory,
    addHistory: addHistory,
    clearHistory: clearHistory,
    listCompanyRules: listCompanyRules,
    saveCompanyRule: saveCompanyRule,
    deleteCompanyRule: deleteCompanyRule,
    getStorageStats: getStorageStats,
    exportFullBackup: exportFullBackup
  };
})(window);
