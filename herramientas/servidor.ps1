# Sirve la app en este ordenador para probarla: http://localhost:8080
# Uso: powershell -ExecutionPolicy Bypass -File herramientas\servidor.ps1
param([string]$Root=(Split-Path $PSScriptRoot),[int]$Port=8080)
$l=New-Object Net.HttpListener; $l.Prefixes.Add("http://localhost:$Port/"); $l.Start(); Write-Host "ComprApp en http://localhost:$Port  (Ctrl+C para parar)"
$m=@{'.html'='text/html; charset=utf-8';'.js'='text/javascript; charset=utf-8';'.css'='text/css; charset=utf-8';'.svg'='image/svg+xml';'.png'='image/png';'.wasm'='application/wasm';'.webmanifest'='application/manifest+json';'.json'='application/json'}
$Root=(Resolve-Path $Root).Path.TrimEnd('\')
while($l.IsListening){ $c=$l.GetContext(); try{
 $p=[Uri]::UnescapeDataString($c.Request.Url.AbsolutePath); if($p.EndsWith('/')){$p+='index.html'}
 $f=[IO.Path]::GetFullPath($Root+$p.Replace('/','\'))
 if($f.StartsWith($Root+'\') -and (Test-Path -LiteralPath $f -PathType Leaf)){ $b=[IO.File]::ReadAllBytes($f); $x=$m[[IO.Path]::GetExtension($f)]; if(!$x){$x='application/octet-stream'}; $c.Response.ContentType=$x; $c.Response.Headers.Add('Cache-Control','no-cache'); $c.Response.OutputStream.Write($b,0,$b.Length)} else {$c.Response.StatusCode=404}
 }catch{}finally{ try{$c.Response.Close()}catch{} } }
