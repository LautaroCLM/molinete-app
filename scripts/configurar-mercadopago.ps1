# Carga en Vercel (producción) las credenciales de la aplicación de Molinete en Mercado Pago:
#   MP_CLIENT_ID y MP_CLIENT_SECRET (Panel de desarrolladores de Mercado Pago -> tu aplicación -> Credenciales de producción)
#
#   .\scripts\configurar-mercadopago.ps1
#
# Antes, en la aplicación de Mercado Pago:
#   * URL de redireccionamiento: https://molinete-pi.vercel.app/api/mercadopago/oauth
#   * Permisos (scopes): read, write y offline_access (para renovar la conexión de cada gimnasio)
# El Client Secret se escribe acá: no pasa por ninguna conversación ni queda en un archivo.
# Después hay que volver a publicar la app para que tome las variables nuevas.

# Vercel escribe su banner por la salida de errores; en PowerShell 5.1 eso no debe cortar el script.
$ErrorActionPreference = "Continue"

function Cargar($nombre, $valor, $secreta) {
  $modo = if ($secreta) { "--sensitive" } else { "--no-sensitive" }
  vercel env add $nombre production --value $valor --force --yes $modo 2>&1 | Out-Null
  if ($LASTEXITCODE -ne 0) {
    Write-Host "ERROR al cargar $nombre (código $LASTEXITCODE)" -ForegroundColor Red
    exit 1
  }
  Write-Host "OK  $nombre"
}

$id = (Read-Host -Prompt "Client ID (número de la aplicación)").Trim()
if ($id -notmatch "^\d{6,20}$") { Write-Host "El Client ID son solo números (el número de la aplicación)." -ForegroundColor Red; exit 1 }

$s = Read-Host -Prompt "Client Secret" -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
try { $secreto = ([Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)).Trim() } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
if ($secreto.Length -lt 20) { Write-Host "El Client Secret parece incompleto." -ForegroundColor Red; exit 1 }

Cargar "MP_CLIENT_ID" $id $false
Cargar "MP_CLIENT_SECRET" $secreto $true
Write-Host "`nListo. Avisale a Claude que ya están cargadas (hay que volver a publicar para que las tome)." -ForegroundColor Green
