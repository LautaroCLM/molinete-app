# Genera las claves VAPID de las notificaciones push y las carga en Vercel (producción):
#   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY (sensible) y VAPID_SUBJECT
#
#   .\scripts\configurar-push.ps1            -> Vercel (producción)
#   .\scripts\configurar-push.ps1 -Local     -> solo .env.local, con claves propias (para probar en desarrollo)
#
# Las claves se generan acá y no se muestran. Si se vuelven a generar, los celulares que ya
# activaron los avisos dejan de recibirlos hasta que los socios abran su perfil y los activen de nuevo.
# Después hay que volver a publicar la app para que tome las variables nuevas.
param([switch]$Local)

# Vercel escribe su banner por la salida de errores; en PowerShell 5.1 eso no debe cortar el script.
$ErrorActionPreference = "Continue"
Set-Location (Join-Path $PSScriptRoot "..")

$json = node --input-type=module -e "import { generateVAPIDKeys } from 'web-push'; console.log(JSON.stringify(generateVAPIDKeys()))"
if ($LASTEXITCODE -ne 0 -or -not $json) { Write-Host "No se pudieron generar las claves (¿falta npm install?)." -ForegroundColor Red; exit 1 }
$claves = $json | ConvertFrom-Json
$sujeto = "https://molinete-pi.vercel.app"

function Cargar($nombre, $valor, $secreta) {
  $modo = if ($secreta) { "--sensitive" } else { "--no-sensitive" }
  vercel env add $nombre production --value $valor --force --yes $modo 2>&1 | Out-Null
  if ($LASTEXITCODE -ne 0) {
    Write-Host "ERROR al cargar $nombre (código $LASTEXITCODE)" -ForegroundColor Red
    exit 1
  }
  Write-Host "OK  $nombre"
}

if (-not $Local) {
  Cargar "VAPID_PUBLIC_KEY" $claves.publicKey $false
  Cargar "VAPID_PRIVATE_KEY" $claves.privateKey $true
  Cargar "VAPID_SUBJECT" $sujeto $false
} else {
  $archivo = ".env.local"
  $actual = if (Test-Path $archivo) { Get-Content $archivo -Raw } else { "" }
  if ($actual -match "(?m)^VAPID_PRIVATE_KEY=") {
    Write-Host "`n.env.local ya tiene claves VAPID: no se tocaron." -ForegroundColor Yellow
  } else {
    $lineas = "`nVAPID_PUBLIC_KEY=$($claves.publicKey)`nVAPID_PRIVATE_KEY=$($claves.privateKey)`nVAPID_SUBJECT=$sujeto`n"
    [IO.File]::AppendAllText((Resolve-Path ".").Path + "\$archivo", $lineas)
    Write-Host "OK  .env.local"
  }
}
Write-Host "`nListo. Avisale a Claude que ya están cargadas (hay que volver a publicar para que las tome)." -ForegroundColor Green
