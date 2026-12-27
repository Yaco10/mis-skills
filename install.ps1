<#
.SYNOPSIS
    Instalador global de Adaptive Spec-Driven Development (SDD) con fuente unica de verdad
    para Claude Code, Codex, Antigravity y Cursor.

.DESCRIPTION
    Instala la skill `adaptive-sdd` en ~/.agents/skills/adaptive-sdd y crea enlaces
    (Directory Junctions en Windows, sin requerir permisos de administrador) hacia
    ~/.claude/skills/adaptive-sdd, ~/.codex/skills/adaptive-sdd y ~/.cursor/skills/adaptive-sdd.
    Ademas instala el bootstrap liviano en ~/.agents/AGENTS.md y lo enlaza (HardLink si el
    destino esta vacio/ausente, o bloque marcado idempotente si ya tiene reglas propias) en
    ~/.claude/CLAUDE.md, ~/.codex/AGENTS.md y ~/.gemini/config/AGENTS.md.

.EXAMPLE
    # Instalacion local (desde el repo clonado)
    .\install.ps1

.EXAMPLE
    # Instalacion remota en un comando
    irm https://raw.githubusercontent.com/Yaco10/mis-skills/main/install.ps1 | iex

.EXAMPLE
    # Previsualizar sin modificar archivos
    .\install.ps1 -DryRun

.EXAMPLE
    # Desinstalar limpiamente
    .\install.ps1 -Uninstall
#>

[CmdletBinding()]
param(
    [switch]$Uninstall,
    [switch]$DryRun,
    [switch]$SkipGlobalRules,
    [switch]$LinkRepo,
    [string]$Repo = "Yaco10/mis-skills",
    [string]$Branch = "main"
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$SkillName = "adaptive-sdd"
$HomeDir = $env:USERPROFILE
$AgentsRoot = Join-Path $HomeDir ".agents"
$CanonicalSkillsDir = Join-Path $AgentsRoot "skills"
$CanonicalSkillPath = Join-Path $CanonicalSkillsDir $SkillName
$CanonicalRulesPath = Join-Path $AgentsRoot "AGENTS.md"

$MarkerStart = "<!-- adaptive-sdd:start -->"
$MarkerEnd = "<!-- adaptive-sdd:end -->"

function Write-Info([string]$msg) { Write-Host "[adaptive-sdd] $msg" -ForegroundColor Cyan }
function Write-Ok([string]$msg) { Write-Host "  [OK] $msg" -ForegroundColor Green }
function Write-Skip([string]$msg) { Write-Host "  [SKIP] $msg" -ForegroundColor Yellow }

function Ensure-Directory([string]$Path) {
    if (-not (Test-Path -LiteralPath $Path)) {
        if ($DryRun) {
            Write-Info "[DryRun] Crear directorio: $Path"
        } else {
            New-Item -ItemType Directory -Path $Path -Force | Out-Null
        }
    }
}

function Test-SameHardLink([string]$PathA, [string]$PathB) {
    if (-not (Test-Path -LiteralPath $PathA) -or -not (Test-Path -LiteralPath $PathB)) {
        return $false
    }
    try {
        $itemB = Get-Item -LiteralPath $PathB -Force
        if ($itemB.LinkType -ne "HardLink") { return $false }
        $fullA = [System.IO.Path]::GetFullPath($PathA)
        $targets = @($itemB.Target)
        foreach ($t in $targets) {
            if ($t -and ([System.IO.Path]::GetFullPath($t) -ieq $fullA)) {
                return $true
            }
        }
        # Fallback usando fsutil si Target no devuelve ruta completa
        $fsOut = & fsutil hardlink list $PathB 2>$null
        if ($LASTEXITCODE -eq 0 -and $fsOut) {
            $relA = $fullA.Substring(2) # quitar letra de unidad (C:)
            foreach ($line in $fsOut) {
                if ($line.Trim() -ieq $relA) { return $true }
            }
        }
    } catch {
        return $false
    }
    return $false
}

function Test-IsReparsePoint([string]$Path) {
    if (-not (Test-Path -LiteralPath $Path)) { return $false }
    $item = Get-Item -LiteralPath $Path -Force
    return [bool]($item.Attributes -band [System.IO.FileAttributes]::ReparsePoint)
}

function Remove-DirectoryOrJunction([string]$Path) {
    if (-not (Test-Path -LiteralPath $Path)) { return }
    if ($DryRun) {
        Write-Info "[DryRun] Eliminar: $Path"
        return
    }
    if (Test-IsReparsePoint $Path) {
        # Eliminar junction sin tocar el contenido del destino
        [System.IO.Directory]::Delete($Path)
    } else {
        Remove-Item -LiteralPath $Path -Recurse -Force
    }
}

function Set-SkillJunction([string]$AgentBaseDir, [string]$AgentLabel) {
    if (-not (Test-Path -LiteralPath $AgentBaseDir)) {
        Write-Skip "$AgentLabel no detectado ($AgentBaseDir no existe)."
        return
    }
    $skillsDir = Join-Path $AgentBaseDir "skills"
    $linkPath = Join-Path $skillsDir $SkillName
    Ensure-Directory $skillsDir

    if (Test-Path -LiteralPath $linkPath) {
        if (Test-IsReparsePoint $linkPath) {
            $item = Get-Item -LiteralPath $linkPath -Force
            $target = ($item.Target | Select-Object -First 1)
            if ($target -and ([System.IO.Path]::GetFullPath($target) -ieq [System.IO.Path]::GetFullPath($CanonicalSkillPath))) {
                Write-Ok "$AgentLabel ya apunta a la fuente unica ($linkPath)."
                return
            }
            Remove-DirectoryOrJunction $linkPath
        } else {
            Remove-DirectoryOrJunction $linkPath
        }
    }

    if ($DryRun) {
        Write-Info "[DryRun] Crear Junction: $linkPath -> $CanonicalSkillPath"
    } else {
        New-Item -ItemType Junction -Path $linkPath -Target $CanonicalSkillPath | Out-Null
        Write-Ok "$AgentLabel enlazado via Junction: $linkPath -> $CanonicalSkillPath"
    }
}

function Upsert-MarkedBlock([string]$FilePath, [string]$BlockBody) {
    $block = "$MarkerStart`r`n$($BlockBody.Trim())`r`n$MarkerEnd"
    $existing = ""
    if (Test-Path -LiteralPath $FilePath) {
        $existing = Get-Content -LiteralPath $FilePath -Raw -Encoding UTF8
        if ($null -eq $existing) { $existing = "" }
    }

    $pattern = "(?s)$([regex]::Escape($MarkerStart)).*?$([regex]::Escape($MarkerEnd))"
    if ($existing -match $pattern) {
        $updated = [regex]::Replace($existing, $pattern, $block)
    } elseif ([string]::IsNullOrWhiteSpace($existing)) {
        $updated = "$block`r`n"
    } else {
        $updated = "$($existing.TrimEnd())`r`n`r`n$block`r`n"
    }

    if ($DryRun) {
        Write-Info "[DryRun] Actualizar bloque marcado en: $FilePath"
    } else {
        $parent = Split-Path -Parent $FilePath
        Ensure-Directory $parent
        $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
        [System.IO.File]::WriteAllText($FilePath, $updated, $utf8NoBom)
    }
}

function Remove-MarkedBlock([string]$FilePath) {
    if (-not (Test-Path -LiteralPath $FilePath)) { return }
    $existing = Get-Content -LiteralPath $FilePath -Raw -Encoding UTF8
    if ($null -eq $existing) { return }
    $pattern = "(?s)\r?\n?$([regex]::Escape($MarkerStart)).*?$([regex]::Escape($MarkerEnd))\r?\n?"
    if ($existing -match $pattern) {
        $cleaned = [regex]::Replace($existing, $pattern, "`r`n").Trim()
        if ($DryRun) {
            Write-Info "[DryRun] Quitar bloque marcado de: $FilePath"
            return
        }
        if ([string]::IsNullOrWhiteSpace($cleaned)) {
            Remove-Item -LiteralPath $FilePath -Force
            Write-Ok "Eliminado archivo vacio tras quitar bloque: $FilePath"
        } else {
            $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
            [System.IO.File]::WriteAllText($FilePath, "$cleaned`r`n", $utf8NoBom)
            Write-Ok "Bloque adaptive-sdd removido preservando reglas existentes en: $FilePath"
        }
    }
}

function Wire-GlobalRules([string]$TargetPath, [string]$AgentLabel, [string]$BootstrapContent) {
    $parentDir = Split-Path -Parent $TargetPath
    if (-not (Test-Path -LiteralPath $parentDir)) {
        Write-Skip "$AgentLabel reglas omitidas ($parentDir no existe)."
        return
    }

    if (Test-SameHardLink $CanonicalRulesPath $TargetPath) {
        Write-Ok "$AgentLabel ya comparte HardLink con $CanonicalRulesPath ($TargetPath)."
        return
    }

    $isEmptyOrMissing = $true
    if (Test-Path -LiteralPath $TargetPath) {
        $raw = Get-Content -LiteralPath $TargetPath -Raw -Encoding UTF8 -ErrorAction SilentlyContinue
        if (-not [string]::IsNullOrWhiteSpace($raw)) {
            $isEmptyOrMissing = $false
        }
    }

    if ($isEmptyOrMissing) {
        if ($DryRun) {
            Write-Info "[DryRun] Crear HardLink: $TargetPath -> $CanonicalRulesPath"
        } else {
            if (Test-Path -LiteralPath $TargetPath) {
                Remove-Item -LiteralPath $TargetPath -Force
            }
            New-Item -ItemType HardLink -Path $TargetPath -Target $CanonicalRulesPath | Out-Null
            Write-Ok "$AgentLabel enlazado via HardLink (SSOT): $TargetPath -> $CanonicalRulesPath"
        }
    } else {
        Upsert-MarkedBlock -FilePath $TargetPath -BlockBody $BootstrapContent
        Write-Ok "$AgentLabel actualizado con bloque marcado (preservando tus reglas): $TargetPath"
    }
}

function Invoke-Uninstall {
    Write-Info "Desinstalando Adaptive SDD..."

    # 1. Quitar junctions de agentes
    foreach ($agentDir in @(
        (Join-Path $HomeDir ".claude"),
        (Join-Path $HomeDir ".codex"),
        (Join-Path $HomeDir ".cursor")
    )) {
        $lp = Join-Path (Join-Path $agentDir "skills") $SkillName
        if (Test-Path -LiteralPath $lp) {
            Remove-DirectoryOrJunction $lp
            Write-Ok "Enlace eliminado: $lp"
        }
    }

    # 2. Quitar skill canonica
    if (Test-Path -LiteralPath $CanonicalSkillPath) {
        Remove-DirectoryOrJunction $CanonicalSkillPath
        Write-Ok "Skill canonica eliminada: $CanonicalSkillPath"
    }

    # 3. Quitar reglas globales (respetando contenido ajeno)
    $ruleTargets = @(
        (Join-Path $HomeDir ".claude\CLAUDE.md"),
        (Join-Path $HomeDir ".codex\AGENTS.md"),
        (Join-Path $HomeDir ".gemini\config\AGENTS.md")
    )
    foreach ($rt in $ruleTargets) {
        if (Test-SameHardLink $CanonicalRulesPath $rt) {
            if ($DryRun) {
                Write-Info "[DryRun] Eliminar HardLink: $rt"
            } else {
                Remove-Item -LiteralPath $rt -Force
                Write-Ok "HardLink eliminado: $rt"
            }
        } elseif (Test-Path -LiteralPath $rt) {
            Remove-MarkedBlock $rt
        }
    }

    if (Test-Path -LiteralPath $CanonicalRulesPath) {
        Remove-MarkedBlock $CanonicalRulesPath
    }

    Write-Info "Desinstalacion completada."
}

if ($Uninstall) {
    Invoke-Uninstall
    exit 0
}

# Resolver fuente (local o descarga remota)
$TempRoot = $null
$SourceRoot = $null
$ScriptDir = if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }

if (Test-Path -LiteralPath (Join-Path $ScriptDir "skills\$SkillName\SKILL.md")) {
    $SourceRoot = $ScriptDir
    Write-Info "Instalando desde repositorio local: $SourceRoot"
} else {
    $TempRoot = Join-Path $env:TEMP ("adaptive-sdd-install-" + [System.Guid]::NewGuid().ToString("N"))
    $ZipPath = Join-Path $TempRoot "repo.zip"
    $ZipUrl = "https://codeload.github.com/$Repo/zip/refs/heads/$Branch"
    Write-Info "Descargando $Repo ($Branch) desde GitHub..."
    New-Item -ItemType Directory -Path $TempRoot -Force | Out-Null
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    Invoke-WebRequest -Uri $ZipUrl -OutFile $ZipPath -UseBasicParsing
    Expand-Archive -Path $ZipPath -DestinationPath $TempRoot -Force
    $extracted = Get-ChildItem -LiteralPath $TempRoot -Directory | Select-Object -First 1
    if (-not $extracted) {
        throw "No se pudo extraer el paquete desde $ZipUrl"
    }
    $SourceRoot = $extracted.FullName
}

try {
    $SourceSkillDir = Join-Path $SourceRoot "skills\$SkillName"
    $SourceBootstrap = Join-Path $SourceRoot "templates\global-bootstrap.md"

    if (-not (Test-Path -LiteralPath (Join-Path $SourceSkillDir "SKILL.md"))) {
        throw "No se encontro skills\$SkillName\SKILL.md en $SourceRoot"
    }

    # 1. Instalar skill en fuente unica canonica (~/.agents/skills/adaptive-sdd)
    Ensure-Directory $CanonicalSkillsDir
    if (Test-Path -LiteralPath $CanonicalSkillPath) {
        Remove-DirectoryOrJunction $CanonicalSkillPath
    }

    if ($LinkRepo -and (-not $TempRoot)) {
        if ($DryRun) {
            Write-Info "[DryRun] Crear Junction canonica: $CanonicalSkillPath -> $SourceSkillDir"
        } else {
            New-Item -ItemType Junction -Path $CanonicalSkillPath -Target $SourceSkillDir | Out-Null
            Write-Ok "Skill canonica enlazada al repo: $CanonicalSkillPath -> $SourceSkillDir"
        }
    } else {
        if ($DryRun) {
            Write-Info "[DryRun] Copiar skill a: $CanonicalSkillPath"
        } else {
            Copy-Item -LiteralPath $SourceSkillDir -Destination $CanonicalSkillPath -Recurse -Force
            Write-Ok "Skill canonica instalada en: $CanonicalSkillPath"
        }
    }

    # 2. Enlazar agentes hacia la fuente unica canonica
    Set-SkillJunction -AgentBaseDir (Join-Path $HomeDir ".claude") -AgentLabel "Claude Code"
    Set-SkillJunction -AgentBaseDir (Join-Path $HomeDir ".codex") -AgentLabel "Codex"
    Set-SkillJunction -AgentBaseDir (Join-Path $HomeDir ".cursor") -AgentLabel "Cursor"
    Write-Ok "Antigravity descubre automaticamente ~/.agents/skills/$SkillName."

    # 3. Configurar regla bootstrap global liviana (fuente unica en ~/.agents/AGENTS.md)
    if (-not $SkipGlobalRules) {
        $bootstrapContent = Get-Content -LiteralPath $SourceBootstrap -Raw -Encoding UTF8
        if ($LinkRepo -and (-not $TempRoot) -and (-not (Test-Path -LiteralPath $CanonicalRulesPath))) {
            if ($DryRun) {
                Write-Info "[DryRun] Crear HardLink canonico: $CanonicalRulesPath -> $SourceBootstrap"
            } else {
                New-Item -ItemType HardLink -Path $CanonicalRulesPath -Target $SourceBootstrap | Out-Null
                Write-Ok "Bootstrap global enlazado al repo: $CanonicalRulesPath"
            }
        } else {
            Upsert-MarkedBlock -FilePath $CanonicalRulesPath -BlockBody $bootstrapContent
            Write-Ok "Bootstrap global canonico listo en: $CanonicalRulesPath"
        }

        Wire-GlobalRules -TargetPath (Join-Path $HomeDir ".claude\CLAUDE.md") -AgentLabel "Claude Code" -BootstrapContent $bootstrapContent
        Wire-GlobalRules -TargetPath (Join-Path $HomeDir ".codex\AGENTS.md") -AgentLabel "Codex" -BootstrapContent $bootstrapContent
        Wire-GlobalRules -TargetPath (Join-Path $HomeDir ".gemini\config\AGENTS.md") -AgentLabel "Antigravity" -BootstrapContent $bootstrapContent
    } else {
        Write-Skip "Reglas bootstrap globales omitidas (-SkipGlobalRules)."
    }

    Write-Host ""
    Write-Info "Instalacion finalizada correctamente."
    Write-Host "  - Fuente unica de la skill : $CanonicalSkillPath"
    if (-not $SkipGlobalRules) {
        Write-Host "  - Fuente unica bootstrap   : $CanonicalRulesPath"
    }
    Write-Host "  - Perfil por defecto       : profesional (configurable por repo en AGENTS.md/CLAUDE.md)"
} finally {
    if ($TempRoot -and (Test-Path -LiteralPath $TempRoot)) {
        Remove-Item -LiteralPath $TempRoot -Recurse -Force -ErrorAction SilentlyContinue
    }
}
