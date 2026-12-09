# Verifica la entrega local de la aplicación web SGP Psicolaboral · AquaChile.
# Ejecuta pruebas, cobertura con umbral, build, auditoría de dependencias y
# un escaneo simple de secretos. No sube nada a ningún servicio.
# Uso:  powershell -ExecutionPolicy Bypass -File scripts\verificar-entrega.ps1
$ErrorActionPreference = "Continue"
$raiz = Split-Path -Parent $PSScriptRoot
$fallos = @()

function Ejecutar-Paso([string]$Nombre, [string]$Directorio, [string]$Comando) {
  Write-Host "`n=== $Nombre ===" -ForegroundColor Cyan
  Push-Location $Directorio
  try {
    Invoke-Expression $Comando
    if ($LASTEXITCODE -ne 0) {
      Write-Host "FALLO: $Nombre (exit $LASTEXITCODE)" -ForegroundColor Red
      $script:fallos += $Nombre
    } else {
      Write-Host "OK: $Nombre" -ForegroundColor Green
    }
  } finally {
    Pop-Location
  }
}

Write-Host "Raíz del proyecto: $raiz"

# 1) Backend: pruebas y cobertura con umbral de 85 % de líneas.
Ejecutar-Paso "Backend: pruebas de rutas" "$raiz\backend" "npm.cmd test"
Ejecutar-Paso "Backend: cobertura (>=85% líneas)" "$raiz\backend" "npm.cmd run test:coverage"

# 2) Frontend: pruebas, cobertura con umbral y build.
Ejecutar-Paso "Frontend: pruebas" "$raiz\frontend" "npm.cmd test"
Ejecutar-Paso "Frontend: cobertura (>=85% líneas)" "$raiz\frontend" "npm.cmd run test:coverage"
Ejecutar-Paso "Frontend: build" "$raiz\frontend" "npm.cmd run build"

# 3) Auditoría de dependencias (solo reporta; los hallazgos conocidos constan en docs/ESTADO_VERIFICADO.md).
Write-Host "`n=== Auditoría npm (backend) ===" -ForegroundColor Cyan
Push-Location "$raiz\backend"; npm.cmd audit 2>&1 | Select-Object -Last 3; Pop-Location
Write-Host "`n=== Auditoría npm (frontend) ===" -ForegroundColor Cyan
Push-Location "$raiz\frontend"; npm.cmd audit 2>&1 | Select-Object -Last 3; Pop-Location

# 4) Escaneo simple de secretos en fuentes (excluye dependencias y artefactos).
Write-Host "`n=== Escaneo de secretos (fuentes) ===" -ForegroundColor Cyan
$patron = '(password|secret|api[_-]?key|token)\s*[:=]\s*["''][^"'']{8,}["'']'
$archivos = Get-ChildItem "$raiz\backend", "$raiz\frontend\src", "$raiz\docs" -Recurse -File -Include *.js, *.jsx, *.md, *.json -ErrorAction SilentlyContinue |
  Where-Object { $_.FullName -notmatch 'node_modules|dist|coverage|package-lock' }
$coincidencias = @()
foreach ($archivo in $archivos) {
  $hallazgos = Select-String -Path $archivo.FullName -Pattern $patron -CaseSensitive:$false -ErrorAction SilentlyContinue |
    Where-Object { $_.Line -notmatch 'process\.env|DEMO_|ejemplo|example|ficticia|de-prueba|<|placeholder' }
  if ($hallazgos) { $coincidencias += $hallazgos }
}
if ($coincidencias.Count -gt 0) {
  Write-Host "POSIBLES SECRETOS (revisar manualmente):" -ForegroundColor Yellow
  $coincidencias | ForEach-Object { Write-Host "  $($_.Path.Replace($raiz,'')):$($_.LineNumber)" }
  $fallos += "Escaneo de secretos"
} else {
  Write-Host "Sin coincidencias de secretos en fuentes." -ForegroundColor Green
}

# 5) Higiene de archivos sensibles.
foreach ($relativo in @("backend\.env", "frontend\.env")) {
  $ruta = Join-Path $raiz $relativo
  if (Test-Path $ruta) {
    $gitignore = Get-Content (Join-Path $raiz ".gitignore") -Raw -ErrorAction SilentlyContinue
    if ($gitignore -match [regex]::Escape($relativo)) {
      Write-Host "OK: $relativo existe localmente y está en .gitignore" -ForegroundColor Green
    } else {
      Write-Host "ATENCION: $relativo existe pero no está claramente ignorado por .gitignore" -ForegroundColor Yellow
    }
  }
}

Write-Host "`n=== Resumen ===" -ForegroundColor Cyan
if ($fallos.Count -gt 0) {
  Write-Host "Fallaron: $($fallos -join ', ')" -ForegroundColor Red
  exit 1
}
Write-Host "Verificación de entrega sin fallos (tests, cobertura y build en verde)." -ForegroundColor Green
