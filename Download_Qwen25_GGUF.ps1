param(
    [string]$RepoId = "Qwen/Qwen2.5-7B-Instruct-GGUF",
    [string]$Quant = "q4_k_m",
    [string]$OutDir = "",
    [string]$MergeExe = ""
)

$scriptRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $scriptRoot

if (-not $OutDir) {
    $OutDir = Join-Path $scriptRoot "models\Qwen2.5-7B-Instruct-GGUF"
}

if (-not $MergeExe -and $env:LLAMA_GGUF_SPLIT_EXE) {
    $MergeExe = $env:LLAMA_GGUF_SPLIT_EXE
}
if (-not $MergeExe) {
    $mergeCandidates = @(
        (Join-Path $scriptRoot "tools\llama.cpp\llama-gguf-split.exe"),
        (Join-Path $scriptRoot "tools\llama-gguf-split.exe"),
        "C:\tools\llama.cpp\llama-gguf-split.exe"
    )
    foreach ($candidate in $mergeCandidates) {
        if (Test-Path $candidate) {
            $MergeExe = (Resolve-Path $candidate).Path
            break
        }
    }
}

New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

Write-Host "HF download basliyor..."
Write-Host "  repo : $RepoId"
Write-Host "  quant: $Quant"
Write-Host "  out  : $OutDir"

$py = @"
from huggingface_hub import snapshot_download
repo_id = r"$RepoId"
out_dir = r"$OutDir"
quant = r"$Quant".lower()
pattern = f"*{quant}*.gguf"
snapshot_download(
    repo_id=repo_id,
    local_dir=out_dir,
    local_dir_use_symlinks=False,
    allow_patterns=[pattern],
    resume_download=True,
)
print("DOWNLOAD_OK")
"@

$tmpPy = Join-Path $env:TEMP "download_qwen25_gguf.py"
Set-Content -Path $tmpPy -Value $py -Encoding UTF8
$venvPy = Join-Path $scriptRoot ".venv\Scripts\python.exe"
if (Test-Path $venvPy) {
    & $venvPy $tmpPy
}
else {
    py -3 $tmpPy
}
if ($LASTEXITCODE -ne 0) {
    throw "HF indirme basarisiz oldu."
}

$files = Get-ChildItem -Path $OutDir -File -Filter "*.gguf" | Sort-Object Name
if (-not $files -or $files.Count -eq 0) {
    throw "Indirme sonrasi .gguf bulunamadi: $OutDir"
}

Write-Host "Bulunan GGUF dosyalari:"
$files | ForEach-Object { Write-Host ("  - " + $_.FullName) }

$splitFirst = $files | Where-Object { $_.Name -match "-00001-of-\d+\.gguf$" } | Select-Object -First 1
if ($splitFirst) {
    if (-not (Test-Path $MergeExe)) {
        throw "Split GGUF bulundu ama merge araci yok: $MergeExe"
    }

    $targetName = ($splitFirst.Name -replace "-00001-of-\d+\.gguf$", ".gguf")
    $targetPath = Join-Path $OutDir $targetName
    Write-Host "Split model birlestiriliyor..."
    & $MergeExe --merge $splitFirst.FullName $targetPath
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path $targetPath)) {
        throw "GGUF birlestirme basarisiz."
    }
    Write-Host "MERGED_GGUF=$targetPath"
}
else {
    $single = $files | Select-Object -First 1
    Write-Host "MERGED_GGUF=$($single.FullName)"
}

Write-Host "Tamamlandi."
