param(
  [string]$CommitMessage = "chore: sync updates with GitHub, Vercel and Supabase"
)

$ErrorActionPreference = "Stop"
$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
Set-Location $RepoRoot

Write-Host "==> 1/5 Verificando TypeScript (npm run lint)..." -ForegroundColor Cyan
npm run lint
if ($LASTEXITCODE -ne 0) { throw "Falha no npm run lint (tsc --noEmit)." }

Write-Host "==> 2/5 Executando build de producao (npm run build)..." -ForegroundColor Cyan
npm run build
if ($LASTEXITCODE -ne 0) { throw "Falha no npm run build." }

Write-Host "==> 3/5 Verificando alteracoes Git..." -ForegroundColor Cyan
$changes = git status --porcelain
if ($changes) {
  git add -A
  git commit -m $CommitMessage
  if ($LASTEXITCODE -ne 0) { throw "Falha ao executar git commit." }
} else {
  Write-Host "Nenhuma alteracao pendente para commit." -ForegroundColor DarkGray
}

Write-Host "==> 4/5 Enviando para GitHub (origin main)..." -ForegroundColor Cyan
git push origin main
if ($LASTEXITCODE -ne 0) { throw "Falha ao enviar para origin main." }

if ($env:VERCEL_DEPLOY_HOOK_URL) {
  Write-Host "==> 4.5/5 Acionando Vercel Deploy Hook..." -ForegroundColor Cyan
  Invoke-RestMethod -Uri $env:VERCEL_DEPLOY_HOOK_URL -Method Post | Out-Null
}

Write-Host "==> 5/5 Verificando endpoints Local, Supabase e Producao..." -ForegroundColor Cyan
try {
  $sb = Invoke-RestMethod -Uri "http://localhost:3000/api/supabase/status" -Method Get -TimeoutSec 5
  Write-Host ("Supabase Local: connected=$($sb.connected) schemaReady=$($sb.schemaReady)") -ForegroundColor Green
} catch {
  Write-Host "Aviso: servidor local na porta 3000 nao respondeu em /api/supabase/status." -ForegroundColor Yellow
}

try {
  $prod = Invoke-WebRequest -Uri "https://www.adegaswg.com.br/" -UseBasicParsing -TimeoutSec 10
  $bundle = if ($prod.Content -match "index-[A-Za-z0-9_-]+\.js") { $Matches[0] } else { "desconhecido" }
  Write-Host ("Vercel Producao: HTTP $($prod.StatusCode) | Bundle atual: $bundle") -ForegroundColor Green
} catch {
  Write-Host "Aviso: nao foi possivel consultar https://www.adegaswg.com.br/." -ForegroundColor Yellow
}

Write-Host "Sincronizacao concluida com sucesso!" -ForegroundColor Green
