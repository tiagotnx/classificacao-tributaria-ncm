# RTC Classifica NCM — Classificação Tributária (IBS / CBS / IS)

Aplicação **100% front-end** com armazenamento local no navegador (**IndexedDB v2 + localStorage**) e suporte **PWA offline**, construída com base nos dados oficiais do repositório [ReceitaFederal/calculadora-rtc-regime-regular](https://github.com/ReceitaFederal/calculadora-rtc-regime-regular) (versão **V0074**) e nas regras do [Portal da Conformidade Fácil — SVRS](https://dfe-portal.svrs.rs.gov.br/CFF/ClassificacaoTributariaNCM).

## Acesso Online (GitHub Pages)

- **Aplicação publicada:** https://tiagotnx.github.io/classificacao-tributaria-ncm/
- **Repositório:** https://github.com/tiagotnx/classificacao-tributaria-ncm

## Funcionalidades

1. **Consulta NCM**:
   - Busca instantânea com autocomplete nos **15.162 códigos NCM** oficiais e **821 itens de Anexos LC 214/2025**.
   - **Filtros por Operação** (DF-e `NF-e`/`NFC-e`, Atuação Econômica, Data de Vigência e Regime Simples Nacional `tpRBSN`).
   - **Comparador de Vigência (2026 vs 2027)** para identificar mudanças de enquadramento (ex.: entrada do Imposto Seletivo em 2027).
   - **Wizard Guiado de Decisão (`js/wizard.js`)** para desempate operacional quando há múltiplas classificações possíveis.
   - **Camada Complementar Curada (28 regras)**: regras SVRS (`9xxxx`), filtro específico do Monofásico Art. 172 (ex.: GLP `2711.19.10` restrito a `620001`, `620006` e `620007`), Anvisa, Livros/Papel e PCD/Táxi.
   - **Compartilhamento por URL Hash** (`#ncm=...&dfe=...`) e atalhos de teclado (`/` ou `Ctrl+K` para focar a busca).

2. **Modal de Detalhes, Simulador e XML**:
   - **Simulador de Transição (2026–2033)** com seleção de UF (**28 UFs**) e Município (**5.572 municípios IBGE**), Redutor de Compras Governamentais e cálculo de crédito ao adquirente.
   - Enquadramento no **Simples Nacional (`tpRBSN`)** e orientações por tipo de recolhimento.
   - **Gerador de trecho XML `<IBSCBS>`** pronto para NF-e / NFC-e com botão de cópia.

3. **Serviços (NBS / LC 116 / `cIndOp`)**:
   - Pesquisa em **1.237 códigos NBS**, **255 itens LC 116** e **66 indicadores `cIndOp`** (3.280 vínculos oficiais), exibindo local de incidência e `cClassTrib` aplicável.

4. **Auditor de XML NF-e (`js/xml-tools.js`)**:
   - Validação local e offline de arquivos `.xml` de NF-e/NFC-e (inclui NF-e de exemplo embutida), detectando divergências entre NCM/cClassTrib (como `ERRO_REG011` ou ausência de grupo `<IBSCBS>`).

5. **Lote ERP (CSV)**:
   - Importação e classificação em massa de planilhas CSV preservando **SKU e Descrição**, priorizando **Regras Aprovadas da Empresa**, permitindo seleção manual em casos ambíguos e exportando em CSV ou JSON.

6. **Catálogo `cClassTrib`**:
   - Navegação completa por todas as **202 classificações tributárias** e **25 CSTs** oficiais com seus respectivos Anexos e NCMs vinculados.

7. **Minha Empresa & Favoritos**:
   - Cadastro de **Regras Aprovadas da Empresa** (por NCM e/ou SKU com parecer interno) armazenadas na object store `regrasEmpresa` do **IndexedDB v2**, além de favoritos e histórico recente.

8. **Base Local (IndexedDB)**:
   - Estatísticas em tempo real da base persistida no navegador, importação de atualizações JSON com **relatório de Diff** (`computeDatasetDiff`), backup completo, restauração para a semente oficial V0074 e status do Service Worker PWA (`sw.js`).

## Estrutura do Projeto

- `index.html` — Interface principal (7 abas + modal de detalhes/simulador).
- `css/styles.css` — Estilização responsiva e temas visuais.
- `js/storage.js` — Camada `RTCStorage` (IndexedDB v2 + `localStorage`, backup e diff).
- `js/engine.js` — Motor `RTCEngine` (classificação NCM/NBS/LC 116, simulador 2026–2033, comparação de datas e lote ERP).
- `js/xml-tools.js` — Módulo `RTCXmlTools` (geração de snippet `<IBSCBS>` e auditoria offline de NF-e XML).
- `js/wizard.js` — Módulo `RTCWizard` (wizard guiado de decisão tributária).
- `js/app.js` — Orquestração da UI, roteamento por hash, atalhos de teclado e registro do PWA.
- `data/rtc-dataset.json` e `data/rtc-dataset.js` — Base oficial compilada a partir da versão V0074.
- `manifest.json`, `sw.js`, `assets/icon.svg` — Suporte PWA offline.
- `scripts/build-dataset.ps1` — Script PowerShell que executa as migrações SQLite do repositório oficial e gera os arquivos em `data/`.
- `scripts/serve.ps1` — Servidor HTTP local para execução com suporte completo a Service Worker e PWA.

## Como Executar Localmente

Inicie o servidor HTTP local em PowerShell:

```powershell
powershell -ExecutionPolicy Bypass -File ".\scripts\serve.ps1" -Port 8765
```

Em seguida, acesse `http://localhost:8765/` no navegador. Também é possível abrir `index.html` diretamente via protocolo `file://` (nesse modo, o Service Worker PWA não é registrado, mas o banco IndexedDB e todas as funcionalidades permanecem operacionais).
