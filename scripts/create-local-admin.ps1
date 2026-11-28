$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$node = Join-Path $root '.tools/node-v24.22.3-win-x64/node.exe'
$bootstrap = Join-Path $root 'apps/backend/dist/access/bootstrap-admin.js'

if (!(Test-Path -LiteralPath $node -PathType Leaf)) {
    throw 'No se encontro el Node.js portatil en .tools.'
}
if (!(Test-Path -LiteralPath $bootstrap -PathType Leaf)) {
    throw 'Falta compilar el backend antes de crear la cuenta.'
}

$email = Read-Host 'Correo del administrador'
$password = Read-Host 'Contrasena de al menos 12 caracteres' -AsSecureString
try {
    $env:BOOTSTRAP_ADMIN_EMAIL = $email
    $env:BOOTSTRAP_ADMIN_PASSWORD = [Net.NetworkCredential]::new('', $password).Password
    & $node $bootstrap
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
} finally {
    Remove-Item Env:BOOTSTRAP_ADMIN_EMAIL, Env:BOOTSTRAP_ADMIN_PASSWORD -ErrorAction SilentlyContinue
    $password.Dispose()
}
