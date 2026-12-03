# Carga en Vercel (producción) lo que necesitan los avisos de cuota por email:
#   GMAIL_USER y GMAIL_APP_PASSWORD (la misma cuenta de Gmail que usa Supabase para los emails de acceso)
#   CRON_SECRET (se genera solo: firma la tarea diaria que manda los avisos)
#
#   .\scripts\configurar-avisos-email.ps1
#
# Necesitás la "contraseña de aplicación" de 16 letras de esa cuenta de Gmail
# (https://myaccount.google.com/apppasswords, con la verificación en 2 pasos activada).
# La contraseña se escribe acá: no pasa por ninguna conversación ni queda en un archivo.
# Después hay que volver a publicar la app para que tome las variables nuevas.

# Vercel escribe su banner por la salida de errores; en PowerShell 5.1 eso no debe cortar el script.
$ErrorActionPreference = "Continue"

function Cargar($nombre, $valor) {
  vercel env add $nombre production --value $valor --force --yes --sensitive 2>&1 | Out-Null
  if ($LASTEXITCODE -ne 0) {
    Write-Host "ERROR al cargar $nombre (código $LASTEXITCODE)" -ForegroundColor Red
    exit 1
  }
  Write-Host "OK  $nombre"
}

$usuario = (Read-Host -Prompt "Gmail que va a enviar los avisos (ej. molinete.app@gmail.com)").Trim()
if ($usuario -notmatch "^[^@\s]+@gmail\.com$") { Write-Host "Tiene que ser una dirección @gmail.com" -ForegroundColor Red; exit 1 }

$s = Read-Host -Prompt "Contraseña de aplicación (16 letras)" -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
try { $clave = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
$clave = ($clave -replace "\s", "")   # Google la muestra con espacios
if ($clave.Length -ne 16) { Write-Host "La contraseña de aplicación tiene 16 letras (sin contar los espacios). Esta tiene $($clave.Length)." -ForegroundColor Red; exit 1 }

# Secreto aleatorio para la tarea diaria (48 caracteres hexadecimales).
$bytes = New-Object byte[] 24
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
$cron = -join ($bytes | ForEach-Object { $_.ToString("x2") })

Cargar "GMAIL_USER" $usuario
Cargar "GMAIL_APP_PASSWORD" $clave
Cargar "CRON_SECRET" $cron
Write-Host "`nListo. Avisale a Claude que ya están cargadas (hay que volver a publicar para que las tome)." -ForegroundColor Green
