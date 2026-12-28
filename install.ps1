<#
.SYNOPSIS
    Instalador global de mis-skills con fuente unica de verdad
    para Claude Code, Codex, Antigravity y Cursor.

.DESCRIPTION
    Instala las skills definidas en skills/<nombre>/ dentro de ~/.agents/skills/<nombre>
    y crea enlaces (Directory Junctions en Windows, sin requerir permisos de administrador)
    hacia ~/.claude/skills/<nombre>, ~/.codex/skills/<nombre> y ~/.cursor/skills/<nombre>.
    Ademas instala el bootstrap liviano de adaptive-sdd en ~/.agents/AGENTS.md y lo enlaza
    (HardLink si el destino esta vacio/ausente, o bloque marcado idempotente si ya tiene
    reglas propias) en ~/.claude/CLAUDE.md, ~/.codex/AGENTS.md y ~/.gemini/config/AGENTS.md.

.EXAMPLE
    # Instalacion local (desde el repo clonado)
    .\install.ps1

.EXAMPLE
    # Instalar solo una skill sin modificar reglas globales
    .\install.ps1 -Skills explicar-spec-plan -SkipGlobalRules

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
    [string[]]$Skills,
    [string]$Repo = "Yaco10/mis-skills",
    [string]$Branch = "main"
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$DefaultManagedSkills = @("adaptive-sdd", "explicar-pr", "explicar-spec-plan")
$HomeDir = $env:USERPROFILE
$AgentsRoot = Join-Path $HomeDir ".agents"
$CanonicalSkillsDir = Join-Path $AgentsRoot "skills"
$CanonicalRulesPath = Join-Path $AgentsRoot "AGENTS.md"

$MarkerStart = "<!-- adaptive-sdd:start -->"
$MarkerEnd = "<!-- adaptive-sdd:end -->"

function Write-Info([string]$msg) { Write-Host "[mis-skills] $msg" -ForegroundColor Cyan }
function Write-Ok([string]$msg) { Write-Host "  [OK] $msg" -ForegroundColor Green }
function Write-Skip([string]$msg) { Write-Host "  [SKIP] $msg" -ForegroundColor Yellow }

function Get-RepoSkillNames([string]$RootDir) {
    $skillsRoot = Join-Path $RootDir "skills"
    if (-not (Test-Path -LiteralPath $skillsRoot)) { return @() }
    return @(
        Get-ChildItem -LiteralPath $skillsRoot -Directory |
            Where-Object { Test-Path -LiteralPath (Join-Path $_.FullName "SKILL.md") } |
            Sort-Object Name |
            ForEach-Object { $_.Name }
    )
}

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

function Set-SkillJunction([string]$AgentBaseDir, [string]$AgentLabel, [string]$TargetSkillName, [string]$TargetCanonicalPath) {
    if (-not (Test-Path -LiteralPath $AgentBaseDir)) {
        Write-Skip "$AgentLabel no detectado ($AgentBaseDir no existe)."
        return
    }
    $skillsDir = Join-Path $AgentBaseDir "skills"
    $linkPath = Join-Path $skillsDir $TargetSkillName
    Ensure-Directory $skillsDir

    if (Test-Path -LiteralPath $linkPath) {
        if (Test-IsReparsePoint $linkPath) {
            $item = Get-Item -LiteralPath $linkPath -Force
            $target = ($item.Target | Select-Object -First 1)
            if ($target -and ([System.IO.Path]::GetFullPath($target) -ieq [System.IO.Path]::GetFullPath($TargetCanonicalPath))) {
                Write-Ok "$AgentLabel ($TargetSkillName) ya apunta a la fuente unica ($linkPath)."
                return
            }
            Remove-DirectoryOrJunction $linkPath
        } else {
            Remove-DirectoryOrJunction $linkPath
        }
    }

    if ($DryRun) {
        Write-Info "[DryRun] Crear Junction: $linkPath -> $TargetCanonicalPath"
    } else {
        New-Item -ItemType Junction -Path $linkPath -Target $TargetCanonicalPath | Out-Null
        Write-Ok "$AgentLabel ($TargetSkillName) enlazado via Junction: $linkPath -> $TargetCanonicalPath"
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

function Invoke-Uninstall([string[]]$TargetSkills) {
    Write-Info "Desinstalando skills: $($TargetSkills -join ', ')..."

    foreach ($sk in $TargetSkills) {
        # 1. Quitar junctions de agentes
        foreach ($agentDir in @(
            (Join-Path $HomeDir ".claude"),
            (Join-Path $HomeDir ".codex"),
            (Join-Path $HomeDir ".cursor")
        )) {
            $lp = Join-Path (Join-Path $agentDir "skills") $sk
            if (Test-Path -LiteralPath $lp) {
                Remove-DirectoryOrJunction $lp
                Write-Ok "Enlace eliminado: $lp"
            }
        }

        # 2. Quitar skill canonica
        $canonicalPath = Join-Path $CanonicalSkillsDir $sk
        if (Test-Path -LiteralPath $canonicalPath) {
            Remove-DirectoryOrJunction $canonicalPath
            Write-Ok "Skill canonica eliminada: $canonicalPath"
        }
    }

    # 3. Quitar reglas globales solo si se desinstala adaptive-sdd (respetando contenido ajeno)
    if ($TargetSkills -contains "adaptive-sdd") {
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
    }

    Write-Info "Desinstalacion completada."
}

$ScriptDir = if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }

if ($Uninstall) {
    $uninstallTargets = if ($Skills -and $Skills.Count -gt 0) {
        $Skills
    } else {
        $localSkills = Get-RepoSkillNames $ScriptDir
        if ($localSkills.Count -gt 0) { $localSkills } else { $DefaultManagedSkills }
    }
    Invoke-Uninstall -TargetSkills $uninstallTargets
    exit 0
}

# Resolver fuente (local o descarga remota)
$TempRoot = $null
$SourceRoot = $null

$localDetected = Get-RepoSkillNames $ScriptDir
if ($localDetected.Count -gt 0) {
    $SourceRoot = $ScriptDir
    Write-Info "Instalando desde repositorio local: $SourceRoot"
} else {
    $TempRoot = Join-Path $env:TEMP ("mis-skills-install-" + [System.Guid]::NewGuid().ToString("N"))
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
    $availableSkills = Get-RepoSkillNames $SourceRoot
    if ($availableSkills.Count -eq 0) {
        throw "No se encontraron skills validas (skills/<nombre>/SKILL.md) en $SourceRoot"
    }

    $selectedSkills = if ($Skills -and $Skills.Count -gt 0) {
        foreach ($req in $Skills) {
            if ($availableSkills -notcontains $req) {
                throw "Skill no encontrada en el repositorio: $req (disponibles: $($availableSkills -join ', '))"
            }
        }
        $Skills
    } else {
        $availableSkills
    }

    $SourceBootstrap = Join-Path $SourceRoot "templates\global-bootstrap.md"
    Ensure-Directory $CanonicalSkillsDir

    # 1 y 2. Instalar cada skill en fuente unica canonica y enlazar agentes
    foreach ($sk in $selectedSkills) {
        $sourceSkillDir = Join-Path $SourceRoot "skills\$sk"
        $canonicalSkillPath = Join-Path $CanonicalSkillsDir $sk

        if (Test-Path -LiteralPath $canonicalSkillPath) {
            Remove-DirectoryOrJunction $canonicalSkillPath
        }

        if ($LinkRepo -and (-not $TempRoot)) {
            if ($DryRun) {
                Write-Info "[DryRun] Crear Junction canonica: $canonicalSkillPath -> $sourceSkillDir"
            } else {
                New-Item -ItemType Junction -Path $canonicalSkillPath -Target $sourceSkillDir | Out-Null
                Write-Ok "Skill canonica ($sk) enlazada al repo: $canonicalSkillPath -> $sourceSkillDir"
            }
        } else {
            if ($DryRun) {
                Write-Info "[DryRun] Copiar skill ($sk) a: $canonicalSkillPath"
            } else {
                Copy-Item -LiteralPath $sourceSkillDir -Destination $canonicalSkillPath -Recurse -Force
                Write-Ok "Skill canonica ($sk) instalada en: $canonicalSkillPath"
            }
        }

        Set-SkillJunction -AgentBaseDir (Join-Path $HomeDir ".claude") -AgentLabel "Claude Code" -TargetSkillName $sk -TargetCanonicalPath $canonicalSkillPath
        Set-SkillJunction -AgentBaseDir (Join-Path $HomeDir ".codex") -AgentLabel "Codex" -TargetSkillName $sk -TargetCanonicalPath $canonicalSkillPath
        Set-SkillJunction -AgentBaseDir (Join-Path $HomeDir ".cursor") -AgentLabel "Cursor" -TargetSkillName $sk -TargetCanonicalPath $canonicalSkillPath
        Write-Ok "Antigravity descubre automaticamente ~/.agents/skills/$sk."
    }

    # 3. Configurar regla bootstrap global liviana (solo para adaptive-sdd; las demas skills son bajo demanda)
    if ((-not $SkipGlobalRules) -and ($selectedSkills -contains "adaptive-sdd") -and (Test-Path -LiteralPath $SourceBootstrap)) {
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
    } elseif ($SkipGlobalRules) {
        Write-Skip "Reglas bootstrap globales omitidas (-SkipGlobalRules)."
    }

    Write-Host ""
    Write-Info "Instalacion finalizada correctamente."
    Write-Host "  - Skills instaladas        : $($selectedSkills -join ', ')"
    Write-Host "  - Fuente unica de skills   : $CanonicalSkillsDir"
    if ((-not $SkipGlobalRules) -and ($selectedSkills -contains "adaptive-sdd")) {
        Write-Host "  - Fuente unica bootstrap   : $CanonicalRulesPath"
    }
} finally {
    if ($TempRoot -and (Test-Path -LiteralPath $TempRoot)) {
        Remove-Item -LiteralPath $TempRoot -Recurse -Force -ErrorAction SilentlyContinue
    }
}
