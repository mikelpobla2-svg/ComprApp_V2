# Copia la app a ..\comprapp-casa-prueba, que es la web de prueba, y hace alli un commit. No la sube.
# Solo la copia lleva la configuracion de Firebase de prueba. Copia unicamente la lista $app, y de ella
# solo lo que esta en Git: asi no pueden colarse copias de seguridad ni archivos sueltos.
# Uso: powershell -ExecutionPolicy Bypass -File herramientas\web-de-prueba.ps1
param(
  [string]$destino = (Join-Path (Split-Path (Split-Path $PSScriptRoot)) 'comprapp-casa-prueba'),
  [string]$configuracion = (Join-Path (Split-Path (Split-Path $PSScriptRoot)) 'comprapp-prueba\config.js')
)
$ErrorActionPreference = 'Stop'
$raiz = Split-Path $PSScriptRoot
if ([IO.File]::ReadAllText($configuracion) -match 'comprapp-compartida') { throw 'La web de prueba no puede usar el proyecto definitivo' }
$remoto = 'https://github.com/comprapp-casa/prueba.git'
$app = 'index.html', 'manifest.webmanifest', 'sw.js', '.nojekyll', 'css', 'js', 'iconos', 'vendor'
$extra = 'comprobar.html', 'comprobar.js', 'comprobar.css', 'prueba.css'
$utf8 = New-Object Text.UTF8Encoding $false

function Invoke-Git { & git -c core.quotepath=off -c core.autocrlf=false @args; if ($LASTEXITCODE) { throw "git $args ha fallado" } }
function Edit-Texto($archivo, $cambios) {
  $ruta = Join-Path $destino $archivo
  $t = [IO.File]::ReadAllText($ruta)
  foreach ($c in $cambios) {
    if (-not $t.Contains($c[0])) { throw "En $archivo ya no esta: $($c[0])" }
    $t = $t.Replace($c[0], $c[1])
  }
  [IO.File]::WriteAllText($ruta, $t, $utf8)
}

if (Invoke-Git -C $raiz status --porcelain) { Write-Warning 'Hay cambios sin guardar en Git: la copia los llevara, pero su commit nombra al anterior.' }

# ---------- La carpeta y su Git ----------
if (-not (Test-Path (Join-Path $destino '.git'))) {
  if ((Test-Path $destino) -and (Get-ChildItem $destino -Force)) { throw "$destino ya existe y no es la web de prueba" }
  New-Item -ItemType Directory -Force $destino | Out-Null
  Invoke-Git -C $destino init -q -b main
  Invoke-Git -C $destino remote add origin $remoto
  # El mismo nombre que en este repositorio: el de prueba es publico.
  foreach ($k in 'user.name', 'user.email') { Invoke-Git -C $destino config $k (Invoke-Git -C $raiz config $k) }
}
if ((Invoke-Git -C $destino remote get-url origin) -ne $remoto) { throw "$destino no esta conectada a $remoto" }
# Fuera lo de la vez anterior, solo lo que puso este script.
foreach ($f in Invoke-Git -C $destino ls-files) { Remove-Item -LiteralPath (Join-Path $destino $f) -ErrorAction SilentlyContinue }

# ---------- Copiar ----------
$archivos = @(Invoke-Git -C $raiz ls-files '--' $app)
foreach ($f in $archivos) {
  $a = Join-Path $destino $f
  New-Item -ItemType Directory -Force (Split-Path $a) | Out-Null
  Copy-Item -LiteralPath (Join-Path $raiz $f) $a
}
foreach ($f in $extra) { Copy-Item (Join-Path $PSScriptRoot "prueba\$f") $destino }
Copy-Item $configuracion (Join-Path $destino 'js\config.js') -Force

# ---------- Que no se confunda ----------
$rosa = '#a3174f'
Edit-Texto 'index.html' @(
  @('<title>ComprApp</title>', "<title>ComprApp PRUEBA</title>`n  <meta name=`"apple-mobile-web-app-title`" content=`"ComprApp PRUEBA`">"),
  @('content="#d8cdb9"', "content=`"$rosa`""), @('content="#18303a"', "content=`"$rosa`""),
  @('href="iconos/icono.svg" type="image/svg+xml"', 'href="iconos/icono-192.png" type="image/png"'),
  @('  <script type="module"', "  <link rel=`"stylesheet`" href=`"prueba.css`">`n  <script type=`"module`""),
  @('<div id="app">', "<div class=`"franja`">PRUEBA <a href=`"comprobar.html`">Comprobar</a></div>`n  <div id=`"app`">")
)
Edit-Texto 'manifest.webmanifest' @(@('"ComprApp"', '"ComprApp PRUEBA"'), @('#16a34a', $rosa), @('#d8cdb9', $rosa))
Edit-Texto 'iconos/icono.svg' @(@('#22c55e', '#c5225e'), @('#0f766e', '#760f6e'))

# El mismo cambio de color en los PNG: se intercambian el rojo y el verde, y lo blanco se queda igual.
Add-Type -AssemblyName System.Drawing
$filas = [single[][]]@([single[]](0,1,0,0,0), [single[]](1,0,0,0,0), [single[]](0,0,1,0,0), [single[]](0,0,0,1,0), [single[]](0,0,0,0,1))
$atributos = New-Object Drawing.Imaging.ImageAttributes
$atributos.SetColorMatrix((New-Object Drawing.Imaging.ColorMatrix (, $filas)))
foreach ($png in Get-ChildItem (Join-Path $destino 'iconos') -Filter *.png) {
  $viejo = [Drawing.Image]::FromStream((New-Object IO.MemoryStream (, [IO.File]::ReadAllBytes($png.FullName))))
  $nuevo = New-Object Drawing.Bitmap $viejo.Width, $viejo.Height
  $g = [Drawing.Graphics]::FromImage($nuevo)
  $todo = New-Object Drawing.Rectangle 0, 0, $viejo.Width, $viejo.Height
  $g.DrawImage($viejo, $todo, 0, 0, $viejo.Width, $viejo.Height, [Drawing.GraphicsUnit]::Pixel, $atributos)
  $g.Dispose()
  $nuevo.Save($png.FullName, [Drawing.Imaging.ImageFormat]::Png)
  $nuevo.Dispose(); $viejo.Dispose()
}

# prueba.css tambien hace falta sin conexion.
& (Join-Path $PSScriptRoot 'preparar.ps1') -raiz $destino -mas 'prueba.css'

# ---------- Commit, sin subir ----------
$puestos = @($archivos) + $extra + 'sw-archivos.js'
Invoke-Git -C $destino add '--' $puestos
Invoke-Git -C $destino add -u
if (Invoke-Git -C $destino status --porcelain '-uno') { Invoke-Git -C $destino commit -q -m "Copia de prueba de ComprApp ($(Invoke-Git -C $raiz rev-parse --short HEAD))" }
Write-Host "Lista en $destino. Archivos: $($puestos.Count). Sin subir."
