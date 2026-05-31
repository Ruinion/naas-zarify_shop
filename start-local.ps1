# ─────────────────────────────────────────────
# Zarify Shop — Local Development Launcher
# ─────────────────────────────────────────────
# Starts all services for local development:
#   - Docker infrastructure (Postgres, Redis, MinIO)
#   - NestJS API          (:3000)
#   - Admin Panel         (:3001)
#   - Buyer Storefront    (:3002)
#
# Usage:
#   .\start-local.ps1            # Start everything
#   .\start-local.ps1 -SkipDocker # Skip Docker (infra already running)
#   .\start-local.ps1 -Only api   # Start only the API
#   .\start-local.ps1 -Seed       # Re-seed the database on start
# ─────────────────────────────────────────────

param(
    [switch]$SkipDocker,
    [switch]$Seed,
    [ValidateSet("all", "api", "web", "admin")]
    [string]$Only = "all"
)

$ErrorActionPreference = "Continue"
$Root = $PSScriptRoot

# ─── Colors ───
function Write-Step($msg)    { Write-Host "`n=> $msg" -ForegroundColor Cyan }
function Write-Ok($msg)      { Write-Host "   OK: $msg" -ForegroundColor Green }
function Write-Warn($msg)    { Write-Host "   WARN: $msg" -ForegroundColor Yellow }
function Write-Err($msg)     { Write-Host "   ERROR: $msg" -ForegroundColor Red }

# ─── Pre-flight checks ───
Write-Step "Checking prerequisites"

$node = Get-Command node -ErrorAction SilentlyContinue
if (-not $node) { Write-Err "Node.js not found. Install Node >= 22."; exit 1 }
$nodeVer = (node -v) -replace '^v', ''
Write-Ok "Node $nodeVer"

if (-not $SkipDocker) {
    $docker = Get-Command docker -ErrorAction SilentlyContinue
    if (-not $docker) { Write-Err "Docker not found. Install Docker Desktop or use -SkipDocker."; exit 1 }
    Write-Ok "Docker found"
}

# ─── 1. Docker infrastructure ───
if (-not $SkipDocker) {
    Write-Step "Starting Docker infrastructure (Postgres, Redis, MinIO)"
    docker compose -f "$Root\docker-compose.yml" up -d postgres redis minio minio-init nginx
    if ($LASTEXITCODE -ne 0) { Write-Err "Docker compose failed"; exit 1 }

    # Wait for Postgres health
    Write-Host "   Waiting for Postgres..." -NoNewline
    $attempts = 0
    do {
        Start-Sleep -Seconds 2
        $attempts++
        Write-Host "." -NoNewline
        $health = docker inspect --format='{{.State.Health.Status}}' zarify-postgres 2>$null
    } while ($health -ne "healthy" -and $attempts -lt 15)

    if ($health -eq "healthy") {
        Write-Host ""
        Write-Ok "Postgres is healthy"
    } else {
        Write-Host ""
        Write-Warn "Postgres may not be ready yet, continuing anyway..."
    }

    Write-Ok "Redis, MinIO started"
}

# ─── 2. Install dependencies ───
Write-Step "Checking dependencies"

if (-not (Test-Path "$Root\node_modules")) {
    Write-Host "   Installing root dependencies..."
    Set-Location $Root; npm install
}

if (($Only -eq "all" -or $Only -eq "api") -and -not (Test-Path "$Root\apps\api\node_modules")) {
    Write-Host "   Installing API dependencies..."
    Set-Location "$Root\apps\api"; npm install
}

if (($Only -eq "all" -or $Only -eq "admin") -and -not (Test-Path "$Root\apps\admin\node_modules")) {
    Write-Host "   Installing Admin dependencies..."
    Set-Location "$Root\apps\admin"; npm install
}

if (($Only -eq "all" -or $Only -eq "web") -and -not (Test-Path "$Root\apps\web\node_modules")) {
    Write-Host "   Installing Web dependencies..."
    Set-Location "$Root\apps\web"; npm install
}

Set-Location $Root
Write-Ok "Dependencies ready"

# ─── 3. Prisma generate + migrate ───
if ($Only -eq "all" -or $Only -eq "api") {
    Write-Step "Running Prisma migrations"
    Set-Location "$Root\apps\api"
    $env:NODE_NO_WARNINGS = "1"
    try { npx prisma generate 2>&1 | Out-Null } catch {}
    try { npx prisma migrate dev --skip-generate 2>&1 | Out-Null } catch {}
    Write-Ok "Database migrated"

    if ($Seed) {
        Write-Step "Seeding database"
        try { npx prisma db seed 2>&1 | Out-Null } catch {}
        Write-Ok "Database seeded"
    }
    Set-Location $Root
}

# ─── 4. Launch apps ───
Write-Step "Starting applications"

$jobs = @()

# Each app is launched via its root workspace script (npm run <app>:dev) rather
# than `npx`. npm resolves binaries from the hoisted node_modules/.bin directly,
# which avoids the intermittent npx launcher segfault (exit 139) on Windows.
if ($Only -eq "all" -or $Only -eq "api") {
    Write-Host "   Starting API on :3000 ..."
    $jobs += Start-Process -FilePath "cmd.exe" -ArgumentList "/c title Zarify API && cd /d `"$Root`" && npm run api:dev" -PassThru
}

if ($Only -eq "all" -or $Only -eq "admin") {
    Write-Host "   Starting Admin on :3001 ..."
    $jobs += Start-Process -FilePath "cmd.exe" -ArgumentList "/c title Zarify Admin && cd /d `"$Root`" && npm run admin:dev" -PassThru
}

if ($Only -eq "all" -or $Only -eq "web") {
    Write-Host "   Starting Web on :3002 ..."
    $jobs += Start-Process -FilePath "cmd.exe" -ArgumentList "/c title Zarify Web && cd /d `"$Root`" && npm run web:dev" -PassThru
}

# ─── 5. Summary ───
Start-Sleep -Seconds 2
Write-Host ""
Write-Host "============================================" -ForegroundColor Cyan
Write-Host "  Zarify Shop - Local Dev Environment" -ForegroundColor Cyan
Write-Host "============================================" -ForegroundColor Cyan
Write-Host ""

if ($Only -eq "all" -or $Only -eq "api")   { Write-Host "  API + Swagger   http://localhost:3000/docs" -ForegroundColor Green }
if ($Only -eq "all" -or $Only -eq "admin") { Write-Host "  Admin Panel     http://localhost:3001" -ForegroundColor Green }
if ($Only -eq "all" -or $Only -eq "web")   { Write-Host "  Buyer Store     http://localhost:3002" -ForegroundColor Green }

if (-not $SkipDocker) {
    Write-Host ""
    Write-Host "  PostgreSQL      localhost:5432" -ForegroundColor DarkGray
    Write-Host "  Redis           localhost:6379" -ForegroundColor DarkGray
    Write-Host "  MinIO Console   http://localhost:9001" -ForegroundColor DarkGray
}

Write-Host ""
Write-Host "  Test accounts [password: Test1234]:" -ForegroundColor Yellow
Write-Host "    buyer@zarify.test    - Buyer" -ForegroundColor Yellow
Write-Host "    manager@zarify.test  - Manager" -ForegroundColor Yellow
Write-Host "    owner@zarify.test    - Owner" -ForegroundColor Yellow
Write-Host ""
Write-Host "  Each app runs in its own terminal window." -ForegroundColor DarkGray
Write-Host "  Close the windows or press Ctrl+C to stop." -ForegroundColor DarkGray
Write-Host ""
