param(
    [Parameter(Mandatory=$true)][string]$Stage,
    [Parameter(Mandatory=$true)][string]$OutputFile
)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath $Stage).Path.TrimEnd('\')
$required = @('socratica.exe', 'socratica-node.exe', 'socratica-workerd.exe',
    'desktop-runtime\node.exe', 'desktop-runtime\desktop-runtime.mjs', 'desktop-runtime\client\index.html', 'desktop-runtime\worker.capnp', 'desktop-runtime\index.js')
foreach ($name in $required) {
    if (!(Test-Path -LiteralPath (Join-Path $root $name) -PathType Leaf)) { throw "Missing staged file: $name" }
}
$entries = @(Get-ChildItem -LiteralPath (Join-Path $root 'desktop-runtime') -Recurse -Force)
$forbidden = $entries | Where-Object {
    $_.Attributes -band [IO.FileAttributes]::ReparsePoint -or
    $_.Name -match '^(?:\.env(?:\..*)?|\.dev\.vars(?:\..*)?|providers\.json|\.git)$'
}
if ($forbidden) { throw 'Staged resources include private settings or a filesystem link.' }
$files = @($required[0..2] | ForEach-Object { Get-Item -LiteralPath (Join-Path $root $_) })
$files += @($entries | Where-Object { !$_.PSIsContainer })
$relative = @($files | ForEach-Object { $_.FullName.Substring($root.Length + 1) } | Sort-Object)
# NSIS quotes delimit paths and dollar signs introduce variables.
function ConvertTo-NsisPath([string]$path) { return $path.Replace('$', '$$') }
$lines = New-Object 'System.Collections.Generic.List[string]'
$lines.Add('!macro InstallSocraticaFiles')
$destination = $null
foreach ($file in $relative) {
    $directory = [IO.Path]::GetDirectoryName($file)
    if ($null -eq $destination -or $directory -ne $destination) {
        $suffix = if ($directory) { '\' + (ConvertTo-NsisPath $directory) } else { '' }
        $lines.Add('SetOutPath "$INSTDIR' + $suffix + '"')
        $destination = $directory
    }
    $lines.Add('File "' + (ConvertTo-NsisPath (Join-Path $root $file)) + '"')
}
$lines.Add('!macroend')
$lines.Add('!macro RemoveSocraticaFiles')
foreach ($file in $relative) {
    $lines.Add('Delete "$INSTDIR\' + (ConvertTo-NsisPath $file) + '"')
}
$dirs = @($entries | Where-Object PSIsContainer | ForEach-Object { $_.FullName.Substring($root.Length + 1) })
$dirs += 'desktop-runtime'
foreach ($dir in ($dirs | Sort-Object Length -Descending)) {
    $lines.Add('RMDir "$INSTDIR\' + (ConvertTo-NsisPath $dir) + '"')
}
$lines.Add('!macroend')
[IO.File]::WriteAllLines($OutputFile, $lines, (New-Object Text.UTF8Encoding($true)))

