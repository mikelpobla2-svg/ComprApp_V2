# Ejecutar SIEMPRE antes de publicar cambios. Genera sw-archivos.js: la lista de
# archivos que se guardan para funcionar sin conexion y una huella de su contenido.
# Si la huella cambia, los moviles ofrecen "Actualizar". Sin esto, no se enteran.
# Uso: powershell -ExecutionPolicy Bypass -File herramientas\preparar.ps1
# web-de-prueba.ps1 lo usa con otra carpeta (-raiz) y un archivo mas (-mas).
param([string]$raiz = (Split-Path $PSScriptRoot), [string[]]$mas = @())
$carpetas = 'css', 'js', 'iconos', 'vendor'
$archivos = @('index.html', 'manifest.webmanifest', 'sw.js') + $mas
foreach ($c in $carpetas) {
  $archivos += Get-ChildItem (Join-Path $raiz $c) -Recurse -File |
    Where-Object { $_.Name -ne 'LICENSE' } |
    ForEach-Object { $_.FullName.Substring($raiz.Length + 1).Replace('\', '/') }
}
# Sin configuracion, la app no usa Firebase: que tampoco lo descargue para tenerlo sin conexion.
if ([IO.File]::ReadAllText((Join-Path $raiz 'js/config.js')) -match 'firebaseConfig = null') { $archivos = $archivos | Where-Object { $_ -notlike 'vendor/firebase/*' } }
$archivos = $archivos | Sort-Object
$sha = [Security.Cryptography.SHA256]::Create()
$todo = ($archivos | ForEach-Object {
  $bytes = [IO.File]::ReadAllBytes((Join-Path $raiz $_))
  # Los finales de linea de Windows no deben cambiar la huella.
  if ($_ -match '\.(html|js|css|svg|webmanifest)$') { $bytes = [Text.Encoding]::UTF8.GetBytes([Text.Encoding]::UTF8.GetString($bytes).Replace("`r`n", "`n")) }
  $_ + [BitConverter]::ToString($sha.ComputeHash($bytes))
}) -join "`n"
$huella = [BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($todo))).Replace('-', '').Substring(0, 12).ToLower()
$lista = ($archivos | Where-Object { $_ -notin 'index.html', 'sw.js' } | ForEach-Object { "  './$_'," }) -join "`n"
$texto = "// Generado por herramientas/preparar.ps1. No editar a mano.`nself.HUELLA = '$huella';`nself.ARCHIVOS = [`n  './',`n$lista`n];`n"
[IO.File]::WriteAllText((Join-Path $raiz 'sw-archivos.js'), $texto, (New-Object Text.UTF8Encoding $false))
Write-Host "Listo: $($archivos.Count) archivos, huella $huella"