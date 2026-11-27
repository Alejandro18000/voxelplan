# Genera tu llave oficial de firma para Google Play Console (Android App Bundle .aab)
# IMPORTANTE: Guarda una copia de seguridad de voxelplan-release.jks y tu contraseña.

$ErrorActionPreference = "Stop"
$keystoreFile = Join-Path $PSScriptRoot "..\android\voxelplan-release.jks"
$propsFile = Join-Path $PSScriptRoot "..\android\keystore.properties"

if (Test-Path $keystoreFile) {
    Write-Host "Ya existe un keystore en: $keystoreFile" -ForegroundColor Yellow
    exit 0
}

$password = Read-Host "Elige una contrasena segura (minimo 6 caracteres) para tu Keystore de Google Play"
if ($password.Length -lt 6) {
    Write-Error "La contrasena debe tener al menos 6 caracteres."
}

keytool -genkeypair -v `
  -keystore $keystoreFile `
  -alias voxelplan `
  -keyalg RSA `
  -keysize 2048 `
  -validity 10000 `
  -storepass $password `
  -keypass $password `
  -dname "CN=VoxelPlan Studio, OU=Mobile, O=VoxelPlan, L=Bogota, S=Cundinamarca, C=CO"

@"
storeFile=../voxelplan-release.jks
storePassword=$password
keyAlias=voxelplan
keyPassword=$password
"@ | Set-Content -Encoding UTF8 $propsFile

Write-Host "`nListo! Se crearon android\voxelplan-release.jks y android\keystore.properties." -ForegroundColor Green
Write-Host "Ahora ejecuta 'npm run android:bundle' para generar tu .aab firmado para Google Play." -ForegroundColor Cyan
