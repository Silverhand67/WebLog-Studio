$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
if (-not (Test-Path .venv\Scripts\python.exe)) {
    python -m venv .venv
    if ($LASTEXITCODE) { throw 'Cannot create .venv' }
}
.\.venv\Scripts\python.exe -m pip install -r requirements-desktop.txt
if ($LASTEXITCODE) { throw 'Cannot install desktop packages' }
npm.cmd --prefix frontend ci
if ($LASTEXITCODE) { throw 'Cannot install frontend packages' }
npm.cmd --prefix frontend run build
if ($LASTEXITCODE) { throw 'Frontend build failed' }
