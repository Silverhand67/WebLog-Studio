$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
npm.cmd --prefix frontend run build
if ($LASTEXITCODE) { throw 'Frontend build failed' }
.\.venv\Scripts\python.exe -m PyInstaller --noconfirm --clean --onedir --windowed --name 'WebLog Studio' --icon weblog_studio/weblog.ico --manifest dpi.manifest --add-data 'frontend/dist:frontend/dist' --add-data 'weblog_studio/demo.logdata:weblog_studio' --add-data 'weblog_studio/weblog.ico:weblog_studio' --add-data 'frontend/node_modules/@fontsource-variable/inter/LICENSE:licenses/inter' --add-data 'frontend/node_modules/@fontsource-variable/jetbrains-mono/LICENSE:licenses/jetbrains-mono' --exclude-module playwright --exclude-module PIL --exclude-module psutil launch.pyw
if ($LASTEXITCODE) { throw 'Desktop build failed' }
