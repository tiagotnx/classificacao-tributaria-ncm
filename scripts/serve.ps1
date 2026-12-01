param(
    [int]$Port = 8765,
    [string]$Root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
)

$ErrorActionPreference = "Stop"

$listener = New-Object System.Net.HttpListener
$prefix = "http://localhost:$Port/"
$listener.Prefixes.Add($prefix)
$listener.Start()

Write-Host "Servidor iniciado em $prefix (pasta: $Root)"

$mimeTypes = @{
    ".html" = "text/html; charset=utf-8"
    ".css"  = "text/css; charset=utf-8"
    ".js"   = "application/javascript; charset=utf-8"
    ".json" = "application/json; charset=utf-8"
    ".svg"  = "image/svg+xml"
    ".png"  = "image/png"
    ".ico"         = "image/x-icon"
    ".csv"         = "text/csv; charset=utf-8"
    ".webmanifest" = "application/manifest+json; charset=utf-8"
}

try {
    while ($listener.IsListening) {
        $ctx = $listener.GetContext()
        try {
            $reqPath = $ctx.Request.Url.AbsolutePath
            if ($reqPath -eq "/") { $reqPath = "/index.html" }
            $rel = $reqPath.TrimStart('/').Replace('/', '\')
            $candidate = [System.IO.Path]::GetFullPath((Join-Path $Root $rel))

            if (-not $candidate.StartsWith($Root, [System.StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path $candidate -PathType Leaf)) {
                $ctx.Response.StatusCode = 404
                $notFoundBytes = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found")
                $ctx.Response.OutputStream.Write($notFoundBytes, 0, $notFoundBytes.Length)
                $ctx.Response.Close()
                continue
            }

            $ext = [System.IO.Path]::GetExtension($candidate).ToLowerInvariant()
            $contentType = if ($mimeTypes.ContainsKey($ext)) { $mimeTypes[$ext] } else { "application/octet-stream" }
            $bytes = [System.IO.File]::ReadAllBytes($candidate)

            $ctx.Response.StatusCode = 200
            $ctx.Response.ContentType = $contentType
            $ctx.Response.Headers.Add("Cache-Control", "no-cache")
            $ctx.Response.ContentLength64 = $bytes.Length
            $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
            $ctx.Response.Close()
        } catch {
            try {
                $ctx.Response.StatusCode = 500
                $ctx.Response.Close()
            } catch {}
        }
    }
} finally {
    $listener.Stop()
    $listener.Close()
}
