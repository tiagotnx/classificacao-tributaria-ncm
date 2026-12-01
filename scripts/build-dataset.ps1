param(
    [string]$RepoDir = "C:\Users\tiago\.gemini\antigravity\brain\0729c8d4-6d2d-478a-b160-d686ed1590ae\scratch\rtc-repo\calculadora-rtc-regime-regular-main",
    [string]$OutputDir = "C:\Users\tiago\.gemini\antigravity\scratch\classificacao-tributaria-ncm\data",
    [string]$DbPath = "C:\Users\tiago\.gemini\antigravity\brain\0729c8d4-6d2d-478a-b160-d686ed1590ae\scratch\rtc-local.db"
)

$ErrorActionPreference = "Stop"

$csharp = @"
using System;
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
using System.Runtime.InteropServices;
using System.Text;

public class SqliteUtf8 : IDisposable
{
    public static string ToJson(object data)
    {
        var sb = new StringBuilder(1024 * 1024);
        WriteJson(sb, data);
        return sb.ToString();
    }

    private static void WriteJson(StringBuilder sb, object val)
    {
        if (val != null && val.GetType().FullName == "System.Management.Automation.PSObject")
        {
            val = val.GetType().GetProperty("BaseObject").GetValue(val, null);
        }
        if (val == null || val is DBNull)
        {
            sb.Append("null");
            return;
        }
        if (val is bool)
        {
            sb.Append(((bool)val) ? "true" : "false");
            return;
        }
        if (val is int || val is long || val is short || val is byte)
        {
            sb.Append(Convert.ToString(val, CultureInfo.InvariantCulture));
            return;
        }
        if (val is double || val is float || val is decimal)
        {
            sb.Append(Convert.ToString(val, CultureInfo.InvariantCulture));
            return;
        }
        if (val is string)
        {
            WriteString(sb, (string)val);
            return;
        }
        if (val is IDictionary)
        {
            sb.Append('{');
            bool first = true;
            foreach (DictionaryEntry de in (IDictionary)val)
            {
                if (!first) sb.Append(',');
                first = false;
                WriteString(sb, Convert.ToString(de.Key, CultureInfo.InvariantCulture));
                sb.Append(':');
                WriteJson(sb, de.Value);
            }
            sb.Append('}');
            return;
        }
        if (val is IEnumerable)
        {
            sb.Append('[');
            bool first = true;
            foreach (var item in (IEnumerable)val)
            {
                if (!first) sb.Append(',');
                first = false;
                WriteJson(sb, item);
            }
            sb.Append(']');
            return;
        }
        WriteString(sb, Convert.ToString(val, CultureInfo.InvariantCulture));
    }

    private static void WriteString(StringBuilder sb, string s)
    {
        sb.Append('"');
        for (int i = 0; i < s.Length; i++)
        {
            char c = s[i];
            switch (c)
            {
                case '"': sb.Append("\\\""); break;
                case '\\': sb.Append("\\\\"); break;
                case '\b': sb.Append("\\b"); break;
                case '\f': sb.Append("\\f"); break;
                case '\n': sb.Append("\\n"); break;
                case '\r': sb.Append("\\r"); break;
                case '\t': sb.Append("\\t"); break;
                default:
                    if (c < ' ')
                    {
                        sb.Append("\\u");
                        sb.Append(((int)c).ToString("x4"));
                    }
                    else
                    {
                        sb.Append(c);
                    }
                    break;
            }
        }
        sb.Append('"');
    }
    private IntPtr _db = IntPtr.Zero;

    [DllImport("winsqlite3.dll", CallingConvention = CallingConvention.Cdecl)]
    private static extern int sqlite3_open_v2(byte[] filename, out IntPtr ppDb, int flags, IntPtr zVfs);

    [DllImport("winsqlite3.dll", CallingConvention = CallingConvention.Cdecl)]
    private static extern int sqlite3_close_v2(IntPtr db);

    [DllImport("winsqlite3.dll", CallingConvention = CallingConvention.Cdecl)]
    private static extern int sqlite3_exec(IntPtr db, byte[] sql, IntPtr callback, IntPtr arg, out IntPtr errmsg);

    [DllImport("winsqlite3.dll", CallingConvention = CallingConvention.Cdecl)]
    private static extern void sqlite3_free(IntPtr ptr);

    [DllImport("winsqlite3.dll", CallingConvention = CallingConvention.Cdecl)]
    private static extern IntPtr sqlite3_errmsg(IntPtr db);

    [DllImport("winsqlite3.dll", CallingConvention = CallingConvention.Cdecl)]
    private static extern int sqlite3_prepare_v2(IntPtr db, byte[] zSql, int nByte, out IntPtr ppStmt, out IntPtr pzTail);

    [DllImport("winsqlite3.dll", CallingConvention = CallingConvention.Cdecl)]
    private static extern int sqlite3_step(IntPtr pStmt);

    [DllImport("winsqlite3.dll", CallingConvention = CallingConvention.Cdecl)]
    private static extern int sqlite3_finalize(IntPtr pStmt);

    [DllImport("winsqlite3.dll", CallingConvention = CallingConvention.Cdecl)]
    private static extern int sqlite3_column_count(IntPtr pStmt);

    [DllImport("winsqlite3.dll", CallingConvention = CallingConvention.Cdecl)]
    private static extern IntPtr sqlite3_column_name(IntPtr pStmt, int N);

    [DllImport("winsqlite3.dll", CallingConvention = CallingConvention.Cdecl)]
    private static extern int sqlite3_column_type(IntPtr pStmt, int iCol);

    [DllImport("winsqlite3.dll", CallingConvention = CallingConvention.Cdecl)]
    private static extern long sqlite3_column_int64(IntPtr pStmt, int iCol);

    [DllImport("winsqlite3.dll", CallingConvention = CallingConvention.Cdecl)]
    private static extern double sqlite3_column_double(IntPtr pStmt, int iCol);

    [DllImport("winsqlite3.dll", CallingConvention = CallingConvention.Cdecl)]
    private static extern IntPtr sqlite3_column_text(IntPtr pStmt, int iCol);

    [DllImport("winsqlite3.dll", CallingConvention = CallingConvention.Cdecl)]
    private static extern int sqlite3_column_bytes(IntPtr pStmt, int iCol);

    private static byte[] ToUtf8Z(string s)
    {
        var bytes = Encoding.UTF8.GetBytes(s);
        var z = new byte[bytes.Length + 1];
        Buffer.BlockCopy(bytes, 0, z, 0, bytes.Length);
        return z;
    }

    private static string ReadUtf8Ptr(IntPtr ptr, int len)
    {
        if (ptr == IntPtr.Zero) return null;
        if (len <= 0) return "";
        var buf = new byte[len];
        Marshal.Copy(ptr, buf, 0, len);
        return Encoding.UTF8.GetString(buf);
    }

    private static string ReadUtf8ZPtr(IntPtr ptr)
    {
        if (ptr == IntPtr.Zero) return "";
        int len = 0;
        while (Marshal.ReadByte(ptr, len) != 0) len++;
        return ReadUtf8Ptr(ptr, len);
    }

    public SqliteUtf8(string path)
    {
        int rc = sqlite3_open_v2(ToUtf8Z(path), out _db, 2 | 4, IntPtr.Zero);
        if (rc != 0)
            throw new Exception("sqlite3_open_v2 failed: rc=" + rc + " " + ReadUtf8ZPtr(sqlite3_errmsg(_db)));
    }

    public void Exec(string sql)
    {
        IntPtr errmsg;
        int rc = sqlite3_exec(_db, ToUtf8Z(sql), IntPtr.Zero, IntPtr.Zero, out errmsg);
        if (rc != 0)
        {
            string msg = errmsg != IntPtr.Zero ? ReadUtf8ZPtr(errmsg) : ReadUtf8ZPtr(sqlite3_errmsg(_db));
            if (errmsg != IntPtr.Zero) sqlite3_free(errmsg);
            throw new Exception("SQLite Exec Error (rc=" + rc + "): " + msg);
        }
    }

    public List<Dictionary<string, object>> Query(string sql)
    {
        IntPtr stmt;
        IntPtr tail;
        var sqlBytes = Encoding.UTF8.GetBytes(sql);
        int rc = sqlite3_prepare_v2(_db, sqlBytes, sqlBytes.Length, out stmt, out tail);
        if (rc != 0)
            throw new Exception("SQLite Prepare Error (rc=" + rc + "): " + ReadUtf8ZPtr(sqlite3_errmsg(_db)));

        var rows = new List<Dictionary<string, object>>();
        try
        {
            int colCount = sqlite3_column_count(stmt);
            var colNames = new string[colCount];
            for (int i = 0; i < colCount; i++)
                colNames[i] = ReadUtf8ZPtr(sqlite3_column_name(stmt, i));

            while ((rc = sqlite3_step(stmt)) == 100)
            {
                var row = new Dictionary<string, object>(colCount);
                for (int i = 0; i < colCount; i++)
                {
                    int t = sqlite3_column_type(stmt, i);
                    if (t == 5) row[colNames[i]] = null;
                    else if (t == 1) row[colNames[i]] = sqlite3_column_int64(stmt, i);
                    else if (t == 2) row[colNames[i]] = sqlite3_column_double(stmt, i);
                    else
                    {
                        int bytes = sqlite3_column_bytes(stmt, i);
                        IntPtr ptr = sqlite3_column_text(stmt, i);
                        row[colNames[i]] = ReadUtf8Ptr(ptr, bytes);
                    }
                }
                rows.Add(row);
            }
            if (rc != 101)
                throw new Exception("SQLite Step Error (rc=" + rc + "): " + ReadUtf8ZPtr(sqlite3_errmsg(_db)));
        }
        finally
        {
            sqlite3_finalize(stmt);
        }
        return rows;
    }

    public void Dispose()
    {
        if (_db != IntPtr.Zero)
        {
            sqlite3_close_v2(_db);
            _db = IntPtr.Zero;
        }
    }
}
"@

Add-Type -TypeDefinition $csharp -Language CSharp

if (-not (Test-Path $OutputDir)) { New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null }
if (Test-Path $DbPath) { Remove-Item $DbPath -Force }

$utf8NoBom = New-Object System.Text.UTF8Encoding $false
$db = New-Object SqliteUtf8($DbPath)

try {
    Write-Host "[1/3] Aplicando migracoes Flyway no SQLite..."
    $beforeSql = [System.IO.File]::ReadAllText("$RepoDir\flyway\sql\criacao\beforeMigrate.sql", [System.Text.Encoding]::UTF8)
    $db.Exec($beforeSql)

    $b0001 = [System.IO.File]::ReadAllText("$RepoDir\flyway\sql\criacao\B0001__sistema_tributario_completo.sql", [System.Text.Encoding]::UTF8)
    $db.Exec($b0001)

    $migrations = Get-ChildItem "$RepoDir\flyway\sql\manutencao\V*.sql" | Sort-Object {
        [int]([regex]::Match($_.Name, '^V(\d+)').Groups[1].Value)
    }
    foreach ($m in $migrations) {
        $sql = [System.IO.File]::ReadAllText($m.FullName, [System.Text.Encoding]::UTF8)
        if ($sql -match '(?i)PRAGMA\s+foreign_keys') {
            $db.Exec($sql)
        } else {
            $db.Exec("BEGIN TRANSACTION;")
            try {
                $db.Exec($sql)
                $db.Exec("COMMIT;")
            } catch {
                $db.Exec("ROLLBACK;")
                throw "Falha na migracao $($m.Name): $_"
            }
        }
    }

    $afterSql = [System.IO.File]::ReadAllText("$RepoDir\flyway\sql\criacao\afterMigrate.sql", [System.Text.Encoding]::UTF8)
    $db.Exec($afterSql)
    Write-Host "Migracoes aplicadas com sucesso ($($migrations.Count) scripts V*)."

    Write-Host "[2/3] Extraindo tabelas tributarias..."

    $versaoRow = ($db.Query("SELECT VRBD_VERSAO_BASE_DADO, VRBD_DATA, VRBD_DESCRICAO FROM VERSAO_BASE_DADO ORDER BY VRBD_ID DESC LIMIT 1"))[0]

    $tributos = $db.Query("SELECT TBTO_ID AS id, TBTO_SIGLA AS sigla, TBTO_NOME AS nome, TBTO_ENTE_FEDERATIVO AS ente, TBTO_INICIO_VIGENCIA AS ini, TBTO_FIM_VIGENCIA AS fim FROM TRIBUTO ORDER BY TBTO_ID")

    $cstsRaw = $db.Query(@"
SELECT
    st.SITR_ID AS id,
    st.SITR_CD AS cd,
    st.SITR_DESCRICAO AS desc,
    st.SITR_INICIO_VIGENCIA AS ini,
    st.SITR_FIM_VIGENCIA AS fim,
    st.SITR_IND_GIBSCBS AS indGibscbs,
    st.SITR_IND_GIBSCBSMONO AS indGibscbsMono,
    st.SITR_IND_GRED AS indGred,
    st.SITR_IND_GDIF AS indGdif,
    st.SITR_IND_GTRANSFCRED AS indGtransfCred,
    st.SITR_IND_GCREDPRESIBSZFM AS indGcredPresIbsZfm,
    st.SITR_IND_GAJUSTECOMPET AS indGajusteCompet,
    CASE
        WHEN EXISTS (SELECT 1 FROM TRIBUTO_SITUACAO_TRIBUTARIA tst WHERE tst.TRST_SITR_ID = st.SITR_ID AND tst.TRST_TBTO_ID IN (2,3,4)) THEN 'IBS_CBS'
        ELSE 'IS'
    END AS tributo
FROM SITUACAO_TRIBUTARIA st
ORDER BY tributo, st.SITR_CD
"@)

    $ncms = $db.Query(@"
SELECT
    NCM_CD AS cd,
    NCM_DESCRICAO AS desc,
    NCM_INICIO_VIGENCIA AS ini,
    NCM_FIM_VIGENCIA AS fim
FROM NCM
ORDER BY NCM_CD
"@)

    $anexos = $db.Query(@"
SELECT
    ANXO_ID AS id,
    ANXO_NUMERO AS num,
    ANXO_DESCRICAO AS desc,
    ANXO_NUMERO_ITEM AS item,
    ANXO_TEXTO_ITEM AS textoItem,
    ANXO_INICIO_VIGENCIA AS ini,
    ANXO_FIM_VIGENCIA AS fim
FROM ANEXO
ORDER BY ANXO_ID
"@)

    $ncmAplicavel = $db.Query(@"
SELECT
    NCMA_ID AS id,
    NCMA_NCM_CD AS ncm,
    NCMA_CLTR_ID AS cltrId,
    NCMA_ANXO_ID AS anxoId,
    NCMA_INICIO_VIGENCIA AS ini,
    NCMA_FIM_VIGENCIA AS fim
FROM NCM_APLICAVEL
ORDER BY NCMA_ID
"@)

    $excecaoNcmAplicavel = $db.Query(@"
SELECT
    ENCM_ID AS id,
    ENCM_NCM_CD AS ncm,
    ENCM_NCMA_ID AS ncmaId,
    ENCM_INICIO_VIGENCIA AS ini,
    ENCM_FIM_VIGENCIA AS fim
FROM EXCECAO_NCM_APLICAVEL
ORDER BY ENCM_ID
"@)

    # Mapas auxiliares por CLTR_ID
    $reducoesByCltr = @{}
    foreach ($r in $db.Query("SELECT PERE_CLTR_ID AS cltrId, PERE_TBTO_ID AS tbtoId, PERE_VALOR AS valor, PERE_INICIO_VIGENCIA AS ini, PERE_FIM_VIGENCIA AS fim FROM PERCENTUAL_REDUCAO ORDER BY PERE_ID")) {
        $cid = [string]$r["cltrId"]
        if (-not $reducoesByCltr.ContainsKey($cid)) { $reducoesByCltr[$cid] = New-Object 'System.Collections.Generic.List[object]' }
        $d = New-Object 'System.Collections.Generic.Dictionary[string,object]'
        $d["tbtoId"] = [int]$r["tbtoId"]
        $d["valor"]  = [double]$r["valor"]
        $d["ini"]    = $r["ini"]
        $d["fim"]    = $r["fim"]
        $reducoesByCltr[$cid].Add($d)
    }

    $dfesByCltr = @{}
    foreach ($row in $db.Query("SELECT TDCL_CLTR_ID AS cltrId, TDCL_TPDF_ID AS tpdfId, TDCL_INICIO_VIGENCIA AS ini, TDCL_FIM_VIGENCIA AS fim FROM TIPO_DFE_CLASSIFICACAO ORDER BY TDCL_ID")) {
        $cid = [string]$row["cltrId"]
        if (-not $dfesByCltr.ContainsKey($cid)) { $dfesByCltr[$cid] = New-Object 'System.Collections.Generic.List[object]' }
        $d = New-Object 'System.Collections.Generic.Dictionary[string,object]'
        $d["tpdfId"] = [int]$row["tpdfId"]
        $d["ini"]    = $row["ini"]
        $d["fim"]    = $row["fim"]
        $dfesByCltr[$cid].Add($d)
    }

    $atoresByCltr = @{}
    foreach ($row in $db.Query("SELECT ATCL_CLTR_ID AS cltrId, ATCL_ATOR_ID AS atorId, ATCL_IN_PAPEL AS papel, ATCL_INICIO_VIGENCIA AS ini, ATCL_FIM_VIGENCIA AS fim FROM ATOR_CLASSIFICACAO ORDER BY ATCL_ID")) {
        $cid = [string]$row["cltrId"]
        if (-not $atoresByCltr.ContainsKey($cid)) { $atoresByCltr[$cid] = New-Object 'System.Collections.Generic.List[object]' }
        $d = New-Object 'System.Collections.Generic.Dictionary[string,object]'
        $d["atorId"] = [int]$row["atorId"]
        $d["papel"]  = $row["papel"]
        $d["ini"]    = $row["ini"]
        $d["fim"]    = $row["fim"]
        $atoresByCltr[$cid].Add($d)
    }

    $fundByCltr = @{}
    foreach ($row in $db.Query(@"
SELECT
    fc.FDCL_CLTR_ID AS cltrId,
    fl.FDLG_REFERENCIA_NORMATIVA AS ref,
    fl.FDLG_TEXTO_CURTO AS textoCurto,
    fl.FDLG_TEXTO AS texto,
    fc.FDCL_INICIO_VIGENCIA AS ini,
    fc.FDCL_FIM_VIGENCIA AS fim
FROM FUNDAMENTACAO_CLASSIFICACAO fc
JOIN FUNDAMENTACAO_LEGAL fl ON fl.FDLG_ID = fc.FDCL_FDLG_ID
ORDER BY fc.FDCL_ID
"@)) {
        $cid = [string]$row["cltrId"]
        if (-not $fundByCltr.ContainsKey($cid)) { $fundByCltr[$cid] = New-Object 'System.Collections.Generic.List[object]' }
        $d = New-Object 'System.Collections.Generic.Dictionary[string,object]'
        $d["ref"]        = $row["ref"]
        $d["textoCurto"] = $row["textoCurto"]
        $d["texto"]      = $row["texto"]
        $d["ini"]        = $row["ini"]
        $d["fim"]        = $row["fim"]
        $fundByCltr[$cid].Add($d)
    }

    $tratByCltr = @{}
    foreach ($row in $db.Query(@"
SELECT
    tc.TRCL_CLTR_ID AS cltrId,
    tt.TRTR_DESCRICAO AS desc,
    tt.TRTR_EXPRESSAO_ALIQUOTA AS expAliq,
    tt.TRTR_EXPRESSAO_ALIQUOTA_EFETIVA AS expAliqEfetiva,
    tt.TRTR_EXPRESSAO_BASE_CALCULO AS expBc,
    tt.TRTR_EXPRESSAO_TRIBUTO_CALCULADO AS expTribCalc,
    tt.TRTR_EXPRESSAO_TRIBUTO_DEVIDO AS expTribDev,
    tt.TRTR_IN_INCOMPATIVEL_COM_SUSPENSAO AS incompSusp,
    tt.TRTR_IN_EXIGE_GRUPO_DESONERACAO AS exigeDeson,
    tt.TRTR_IN_POSSUI_PERCENTUAL_REDUCAO AS possuiRed,
    tt.TRTR_IN_POSSUI_AJUSTE AS possuiAjuste,
    tt.TRTR_IN_POSSUI_REDUTOR AS possuiRedutor,
    tt.TRTR_IN_POSSUI_MONOFASIA AS possuiMono,
    tc.TRCL_INICIO_VIGENCIA AS ini,
    tc.TRCL_FIM_VIGENCIA AS fim
FROM TRATAMENTO_CLASSIFICACAO tc
JOIN TRATAMENTO_TRIBUTARIO tt ON tt.TRTR_ID = tc.TRCL_TRTR_ID
ORDER BY tc.TRCL_ID
"@)) {
        $cid = [string]$row["cltrId"]
        if (-not $tratByCltr.ContainsKey($cid)) { $tratByCltr[$cid] = New-Object 'System.Collections.Generic.List[object]' }
        $d = New-Object 'System.Collections.Generic.Dictionary[string,object]'
        $d["desc"]           = $row["desc"]
        $d["expAliq"]        = $row["expAliq"]
        $d["expAliqEfetiva"] = $row["expAliqEfetiva"]
        $d["expBc"]          = $row["expBc"]
        $d["expTribCalc"]    = $row["expTribCalc"]
        $d["expTribDev"]     = $row["expTribDev"]
        $d["incompSusp"]     = [int]$row["incompSusp"]
        $d["exigeDeson"]     = [int]$row["exigeDeson"]
        $d["possuiRed"]      = [int]$row["possuiRed"]
        $d["possuiAjuste"]   = [int]$row["possuiAjuste"]
        $d["possuiRedutor"]  = [int]$row["possuiRedutor"]
        $d["possuiMono"]     = [int]$row["possuiMono"]
        $d["ini"]            = $row["ini"]
        $d["fim"]            = $row["fim"]
        $tratByCltr[$cid].Add($d)
    }

    $cltrComAnexo = @{}
    foreach ($na in $ncmAplicavel) {
        $cltrComAnexo[[string]$na["cltrId"]] = $true
    }

    $cltrRows = $db.Query(@"
SELECT
    ct.CLTR_ID AS id,
    ct.CLTR_CD AS cd,
    ct.CLTR_DESCRICAO AS desc,
    ct.CLTR_MEMORIA_CALCULO AS memoriaCalculo,
    ct.CLTR_IN_APROPRIACAO_CREDITOS_ADQUIRENTES_CBS AS indApropCredCbs,
    ct.CLTR_IN_APROPRIACAO_CREDITOS_ADQUIRENTES_IBS AS indApropCredIbs,
    ct.CLTR_IN_CREDITO_PRESUMIDO_FORNECEDOR AS indCredPresForn,
    ct.CLTR_IN_CREDITO_PRESUMIDO_ADQUIRENTE AS indCredPresAdq,
    ct.CLTR_SITR_ID AS sitrId,
    st.SITR_CD AS cstCd,
    ct.CLTR_TMES_ID AS tmesId,
    tm.TMES_NOME AS tomadorEspecifico,
    ct.CLTR_TIPO_ALIQUOTA AS tipoAliquota,
    ct.CLTR_CREDITO_OPERACAO_ANTECEDENTE AS credOpAntecedente,
    ct.CLTR_NOMENCLATURA AS nomenclatura,
    ct.CLTR_INICIO_VIGENCIA AS ini,
    ct.CLTR_FIM_VIGENCIA AS fim,
    ct.CLTR_IND_GCREDPRESOPER AS indGCredPresOper,
    ct.CLTR_IND_GMONOPADRAO AS indGMonoPadrao,
    ct.CLTR_IND_GMONORETEN AS indGMonoReten,
    ct.CLTR_IND_GMONORET AS indGMonoRet,
    ct.CLTR_IND_GMONODIF AS indGMonoDif,
    ct.CLTR_IND_GESTORNOCRED AS indGEstornoCred,
    ct.CLTR_ANEXO AS anexoNum,
    ct.CLTR_DATA_ATUALIZACAO AS dataAtualizacao,
    ct.CLTR_TPRBSN AS tpRbSn,
    ct.CLTR_IND_GPBIODIFERENCA AS indGpBioDiferenca,
    ct.CLTR_TPDOACAO AS tpDoacao,
    CASE
        WHEN EXISTS (SELECT 1 FROM TRIBUTO_SITUACAO_TRIBUTARIA tst WHERE tst.TRST_SITR_ID = st.SITR_ID AND tst.TRST_TBTO_ID IN (2,3,4)) THEN 'IBS_CBS'
        ELSE 'IS'
    END AS tributo
FROM CLASSIFICACAO_TRIBUTARIA ct
JOIN SITUACAO_TRIBUTARIA st ON st.SITR_ID = ct.CLTR_SITR_ID
LEFT JOIN TOMADOR_ESPECIFICO tm ON tm.TMES_ID = ct.CLTR_TMES_ID
ORDER BY tributo, st.SITR_CD, ct.CLTR_CD, ct.CLTR_ID
"@)

    $emptyList = New-Object 'System.Collections.Generic.List[object]'
    $classificacoes = New-Object 'System.Collections.Generic.List[object]'
    foreach ($c in $cltrRows) {
        $cid = [string]$c["id"]
        $item = New-Object 'System.Collections.Generic.Dictionary[string,object]'
        $item["id"]                = [int]$c["id"]
        $item["cd"]                = $c["cd"]
        $item["desc"]              = $c["desc"]
        $item["sitrId"]            = [int]$c["sitrId"]
        $item["cstCd"]             = $c["cstCd"]
        $item["tributo"]           = $c["tributo"]
        $item["anexoNum"]          = $c["anexoNum"]
        $item["tipoAliquota"]      = $c["tipoAliquota"]
        $item["nomenclatura"]      = $c["nomenclatura"]
        $item["memoriaCalculo"]    = $c["memoriaCalculo"]
        $item["credOpAntecedente"] = $c["credOpAntecedente"]
        $item["tomadorEspecifico"] = $c["tomadorEspecifico"]
        $item["ini"]               = $c["ini"]
        $item["fim"]               = $c["fim"]
        $item["dataAtualizacao"]   = $c["dataAtualizacao"]
        $item["indApropCredCbs"]   = [int]$c["indApropCredCbs"]
        $item["indApropCredIbs"]   = [int]$c["indApropCredIbs"]
        $item["indCredPresForn"]   = [int]$c["indCredPresForn"]
        $item["indCredPresAdq"]    = [int]$c["indCredPresAdq"]
        $item["indGCredPresOper"]  = [int]$c["indGCredPresOper"]
        $item["indGMonoPadrao"]    = [int]$c["indGMonoPadrao"]
        $item["indGMonoReten"]     = [int]$c["indGMonoReten"]
        $item["indGMonoRet"]       = [int]$c["indGMonoRet"]
        $item["indGMonoDif"]       = [int]$c["indGMonoDif"]
        $item["indGEstornoCred"]   = [int]$c["indGEstornoCred"]
        $item["indGpBioDiferenca"] = [int]$c["indGpBioDiferenca"]
        $item["tpDoacao"]          = [int]$c["tpDoacao"]
        $item["tpRbSn"]            = if ($null -ne $c["tpRbSn"]) { [int]$c["tpRbSn"] } else { $null }
        $item.Add("temAnexoNcm", $cltrComAnexo.ContainsKey($cid))
        if ($reducoesByCltr.ContainsKey($cid)) { $item.Add("reducoes", $reducoesByCltr[$cid]) } else { $item.Add("reducoes", $emptyList) }
        if ($dfesByCltr.ContainsKey($cid)) { $item.Add("dfes", $dfesByCltr[$cid]) } else { $item.Add("dfes", $emptyList) }
        if ($atoresByCltr.ContainsKey($cid)) { $item.Add("atores", $atoresByCltr[$cid]) } else { $item.Add("atores", $emptyList) }
        if ($fundByCltr.ContainsKey($cid)) { $item.Add("fundamentacoes", $fundByCltr[$cid]) } else { $item.Add("fundamentacoes", $emptyList) }
        if ($tratByCltr.ContainsKey($cid)) { $item.Add("tratamentos", $tratByCltr[$cid]) } else { $item.Add("tratamentos", $emptyList) }
        $classificacoes.Add($item)
    }

    $isAdValorem = $db.Query(@"
SELECT
    p.AAVP_ID AS id,
    p.AAVP_NCM_CD AS ncm,
    a.AADV_TBTO_ID AS tbtoId,
    a.AADV_VALOR AS valor,
    a.AADV_CLTR_ID AS cltrId,
    p.AAVP_INICIO_VIGENCIA AS ini,
    p.AAVP_FIM_VIGENCIA AS fim
FROM ALIQUOTA_AD_VALOREM_PRODUTO p
JOIN ALIQUOTA_AD_VALOREM a ON a.AADV_ID = p.AAVP_AADV_ID
ORDER BY p.AAVP_ID
"@)

    $isExcAdValorem = $db.Query(@"
SELECT
    EAVP_ID AS id,
    EAVP_NCM_CD AS ncm,
    EAVP_AAVP_ID AS aavpId,
    EAVP_INICIO_VIGENCIA AS ini,
    EAVP_FIM_VIGENCIA AS fim
FROM EXCECAO_AD_VALOREM_PRODUTO
ORDER BY EAVP_ID
"@)

    $isAdRem = $db.Query(@"
SELECT
    p.AARP_ID AS id,
    p.AARP_NCM_CD AS ncm,
    a.AARE_TBTO_ID AS tbtoId,
    a.AARE_VALOR AS valor,
    u.UNMD_SIGLA AS unidade,
    u.UNMD_NOME AS unidadeNome,
    p.AARP_INICIO_VIGENCIA AS ini,
    p.AARP_FIM_VIGENCIA AS fim
FROM ALIQUOTA_AD_REM_PRODUTO p
JOIN ALIQUOTA_AD_REM a ON a.AARE_ID = p.AARP_AARE_ID
JOIN UNIDADE_MEDIDA u ON u.UNMD_ID = a.AARE_UNMD_ID
ORDER BY p.AARP_ID
"@)

    $isExcAdRem = $db.Query(@"
SELECT
    EARP_ID AS id,
    EARP_NCM_CD AS ncm,
    EARP_AARP_ID AS aarpId,
    EARP_INICIO_VIGENCIA AS ini,
    EARP_FIM_VIGENCIA AS fim
FROM EXCECAO_AD_REM_PRODUTO
ORDER BY EARP_ID
"@)

    $aliquotasReferencia = $db.Query("SELECT ALRE_ID AS id, ALRE_TBTO_ID AS tbtoId, ALRE_VALOR AS valor, ALRE_INICIO_VIGENCIA AS ini, ALRE_FIM_VIGENCIA AS fim FROM ALIQUOTA_REFERENCIA ORDER BY ALRE_ID")

    $gruposDfe = $db.Query("SELECT GRDF_ID AS id, GRDF_DESCRICAO AS desc, GRDF_INICIO_VIGENCIA AS ini, GRDF_FIM_VIGENCIA AS fim FROM GRUPO_DFE ORDER BY GRDF_ID")
    $tiposDfe = $db.Query("SELECT TPDF_ID AS id, TPDF_TIPO AS tipo, TPDF_SIGLA AS sigla, TPDF_DESCRICAO AS desc, TPDF_GRDF_ID AS grupoId, TPDF_B_PERMITE_NCM_ZERO AS permiteNcmZero, TPDF_B_POSSUI_TRATAMENTO_CALCULADORA AS possuiTratamento, TPDF_INICIO_VIGENCIA AS ini, TPDF_FIM_VIGENCIA AS fim FROM TIPO_DFE ORDER BY TPDF_ID")
    $gruposAtor = $db.Query("SELECT GRAT_ID AS id, GRAT_DESCRICAO AS desc, GRAT_ORDEM AS ordem, GRAT_INICIO_VIGENCIA AS ini, GRAT_FIM_VIGENCIA AS fim FROM GRUPO_ATOR ORDER BY GRAT_ORDEM, GRAT_ID")
    $atores = $db.Query(@"
SELECT
    a.ATOR_ID AS id,
    a.ATOR_DESCRICAO AS desc,
    a.ATOR_GRAT_ID AS grupoId,
    a.ATOR_ORDEM AS ordem,
    a.ATOR_INICIO_VIGENCIA AS ini,
    a.ATOR_FIM_VIGENCIA AS fim,
    CASE WHEN EXISTS (SELECT 1 FROM ATOR_CLASSIFICACAO ac WHERE ac.ATCL_ATOR_ID = a.ATOR_ID AND ac.ATCL_IN_PAPEL = 'Fornecedor') THEN 1 ELSE 0 END AS ehFornecedor,
    CASE WHEN EXISTS (SELECT 1 FROM ATOR_CLASSIFICACAO ac WHERE ac.ATCL_ATOR_ID = a.ATOR_ID AND ac.ATCL_IN_PAPEL = 'Adquirente') THEN 1 ELSE 0 END AS ehAdquirente
FROM ATOR a
ORDER BY a.ATOR_ORDEM, a.ATOR_ID
"@)

    $nbs = $db.Query("SELECT NBS_CD AS cd, NBS_DESCRICAO AS desc, NBS_LC_116 AS lc116, NBS_INICIO_VIGENCIA AS ini, NBS_FIM_VIGENCIA AS fim FROM NBS ORDER BY NBS_CD")
    $nbsAplicavel = $db.Query("SELECT NBSA_ID AS id, NBSA_NBS_CD AS nbs, NBSA_CLTR_ID AS cltrId, NBSA_ANXO_ID AS anxoId, NBSA_INICIO_VIGENCIA AS ini, NBSA_FIM_VIGENCIA AS fim FROM NBS_APLICAVEL ORDER BY NBSA_ID")
    $lc116 = $db.Query("SELECT LSLC_CD AS cd, LSLC_DESCRICAO AS desc, LSLC_INICIO_VIGENCIA AS ini, LSLC_FIM_VIGENCIA AS fim FROM LISTA_SERVICOS_LC_116 ORDER BY LSLC_CD")
    $indOp = $db.Query("SELECT IOIC_ID AS id, IOIC_CD AS cd, IOIC_LOCAL_INCIDENCIA AS local, IOIC_TIPO_OPERACAO AS tipoOp, IOIC_CD_LOCAL_INCIDENCIA AS cdLocal, IOIC_INICIO_VIGENCIA AS ini, IOIC_FIM_VIGENCIA AS fim FROM INDICADOR_OPERACAO_IBS_CBS ORDER BY IOIC_ID")
    $classifNbsIndopLc = $db.Query("SELECT CNIL_ID AS id, CNIL_LSLC_CD AS lc, CNIL_NBS_CD AS nbs, CNIL_IOIC_ID AS ioId, CNIL_CLTR_ID AS cltrId, CNIL_IN_PS_ONEROSA AS onerosa, CNIL_IN_ADQ_EXTERIOR AS adqExt, CNIL_INICIO_VIGENCIA AS ini, CNIL_FIM_VIGENCIA AS fim FROM CLASSIF_NBS_INDOP_LC ORDER BY CNIL_ID")
    $ufs = $db.Query("SELECT UF_CD AS cd, UF_SIGLA AS sigla, UF_NOME AS nome FROM UF ORDER BY UF_SIGLA")

    $municipiosRaw = $db.Query("SELECT MUNI_CD AS cd, MUNI_UF_CD AS ufCd, MUNI_NOME AS nome FROM MUNICIPIO WHERE MUNI_FIM_VIGENCIA IS NULL ORDER BY MUNI_NOME")
    $municipios = New-Object 'System.Collections.Generic.List[object]'
    foreach ($mRow in $municipiosRaw) {
        $arr = New-Object 'System.Collections.Generic.List[object]'
        $arr.Add([int]$mRow["cd"])
        $arr.Add([int]$mRow["ufCd"])
        $arr.Add([string]$mRow["nome"])
        $municipios.Add($arr)
    }

    $tipoRbSn = $db.Query("SELECT TRBS_CD AS cd, TRBS_DESCRICAO AS desc, TRBS_IN_COMPOE_RECEITA AS compoeRec, TRBS_FATOR_RECEITA AS fator, TRBS_IN_EXIGE_ALIQUOTA AS exigeAliq, TRBS_IN_VEDADO_NAO_TRIBUTAVEL AS vedadoNt FROM TIPO_RECEITA_BRUTA_SIMPLES_NACIONAL ORDER BY TRBS_CD")
    $atividadesSn = $db.Query("SELECT ATSN_ID AS id, ATSN_ORDEM AS ordem, ATSN_ROTULO_CURTO AS rotulo, ATSN_DESCRICAO AS desc, ATSN_ANEXO_SEM_FATOR_R AS anexoSemFator, ATSN_ANEXO_COM_FATOR_R AS anexoComFator FROM ATIVIDADE_SIMPLES_NACIONAL ORDER BY ATSN_ORDEM")
    $regimesSn = $db.Query("SELECT RASN_CD AS cd, RASN_DESCRICAO AS desc, RASN_IN_CALCULA_TRIBUTOS AS calcula, RASN_IN_GERA_IBS AS geraIbs FROM REGIME_APURACAO_SIMPLES_NACIONAL ORDER BY RASN_ID")
    $redutorCompraGov = $db.Query("SELECT RCGO_VALOR AS valor, RCGO_INICIO_VIGENCIA AS ini, RCGO_FIM_VIGENCIA AS fim FROM REDUTOR_COMPRA_GOVERNAMENTAL")
    $transferenciasCbsGov = $db.Query("SELECT TCEG_VALOR AS valor, TCEG_INICIO_VIGENCIA AS ini, TCEG_FIM_VIGENCIA AS fim FROM TRANSFERENCIA_CBS_ENTE_GOV ORDER BY TCEG_INICIO_VIGENCIA")

    $totais = New-Object 'System.Collections.Generic.Dictionary[string,object]'
    $totais.Add("ncms", $ncms.Count)
    $totais.Add("csts", $cstsRaw.Count)
    $totais.Add("classificacoes", $classificacoes.Count)
    $totais.Add("anexos", $anexos.Count)
    $totais.Add("ncmAplicavel", $ncmAplicavel.Count)
    $totais.Add("excecaoNcmAplicavel", $excecaoNcmAplicavel.Count)
    $totais.Add("nbs", $nbs.Count)
    $totais.Add("nbsAplicavel", $nbsAplicavel.Count)
    $totais.Add("lc116", $lc116.Count)
    $totais.Add("indOp", $indOp.Count)
    $totais.Add("classifNbsIndopLc", $classifNbsIndopLc.Count)
    $totais.Add("municipios", $municipios.Count)

    $fontesList = New-Object 'System.Collections.Generic.List[string]'
    $fontesList.Add("https://github.com/ReceitaFederal/calculadora-rtc-regime-regular")
    $fontesList.Add("https://dfe-portal.svrs.rs.gov.br/CFF/ClassificacaoTributariaNCM")

    $meta = New-Object 'System.Collections.Generic.Dictionary[string,object]'
    $meta.Add("versaoDb", $versaoRow["VRBD_VERSAO_BASE_DADO"])
    $meta.Add("dataVersaoDb", $versaoRow["VRBD_DATA"])
    $meta.Add("descricaoVersao", $versaoRow["VRBD_DESCRICAO"])
    $meta.Add("geradoEm", (Get-Date).ToString("yyyy-MM-ddTHH:mm:ssK"))
    $meta.Add("fontes", $fontesList)
    $meta.Add("totais", $totais)

    $isObj = New-Object 'System.Collections.Generic.Dictionary[string,object]'
    $isObj.Add("adValorem", $isAdValorem)
    $isObj.Add("excecaoAdValorem", $isExcAdValorem)
    $isObj.Add("adRem", $isAdRem)
    $isObj.Add("excecaoAdRem", $isExcAdRem)

    $dataset = New-Object 'System.Collections.Generic.Dictionary[string,object]'
    $dataset.Add("meta", $meta)
    $dataset.Add("tributos", $tributos)
    $dataset.Add("csts", $cstsRaw)
    $dataset.Add("ncms", $ncms)
    $dataset.Add("anexos", $anexos)
    $dataset.Add("ncmAplicavel", $ncmAplicavel)
    $dataset.Add("excecaoNcmAplicavel", $excecaoNcmAplicavel)
    $dataset.Add("classificacoes", $classificacoes)
    $dataset.Add("impostoSeletivo", $isObj)
    $dataset.Add("aliquotasReferencia", $aliquotasReferencia)
    $dataset.Add("gruposDfe", $gruposDfe)
    $dataset.Add("tiposDfe", $tiposDfe)
    $dataset.Add("gruposAtor", $gruposAtor)
    $dataset.Add("atores", $atores)
    $dataset.Add("nbs", $nbs)
    $dataset.Add("nbsAplicavel", $nbsAplicavel)
    $dataset.Add("lc116", $lc116)
    $dataset.Add("indOp", $indOp)
    $dataset.Add("classifNbsIndopLc", $classifNbsIndopLc)
    $dataset.Add("ufs", $ufs)
    $dataset.Add("municipios", $municipios)
    $dataset.Add("tipoRbSn", $tipoRbSn)
    $dataset.Add("atividadesSn", $atividadesSn)
    $dataset.Add("regimesSn", $regimesSn)
    $dataset.Add("redutorCompraGov", $redutorCompraGov)
    $dataset.Add("transferenciasCbsGov", $transferenciasCbsGov)

    Write-Host "[3/3] Serializando JSON e JS (UTF-8 sem BOM)..."
    $json = [SqliteUtf8]::ToJson($dataset)

    $jsonPath = Join-Path $OutputDir "rtc-dataset.json"
    $jsPath = Join-Path $OutputDir "rtc-dataset.js"

    [System.IO.File]::WriteAllText($jsonPath, $json, $utf8NoBom)
    [System.IO.File]::WriteAllText($jsPath, "window.__RTC_SEED_DATA__ = " + $json + ";`n", $utf8NoBom)

    $jsonSizeMb = [Math]::Round((Get-Item $jsonPath).Length / 1MB, 2)
    $jsSizeMb = [Math]::Round((Get-Item $jsPath).Length / 1MB, 2)
    Write-Host "Concluido!"
    Write-Host "  Versao DB: $($dataset.meta.versaoDb) ($($dataset.meta.dataVersaoDb))"
    Write-Host "  NCMs: $($ncms.Count) | CSTs: $($cstsRaw.Count) | Classificacoes: $($classificacoes.Count) | Anexos: $($anexos.Count) | NCM_APLICAVEL: $($ncmAplicavel.Count) | EXCECAO: $($excecaoNcmAplicavel.Count)"
    Write-Host "  Arquivos: $jsonPath ($jsonSizeMb MB) | $jsPath ($jsSizeMb MB)"
}
finally {
    $db.Dispose()
}
