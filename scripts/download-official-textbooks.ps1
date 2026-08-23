$ErrorActionPreference = 'Stop'

$outputDirectory = Join-Path $PSScriptRoot '..\tmp\pdfs\official-textbooks'
$resolvedOutputDirectory = [System.IO.Path]::GetFullPath($outputDirectory)
New-Item -ItemType Directory -Force -Path $resolvedOutputDirectory | Out-Null

$downloads = @(
    @{
        Name = 'EPS-TOPIK_textbook1.zip'
        Url = 'https://epstopik.hrdkorea.or.kr/epstopik/eps_klt/EPS-TOPIK_textbook1.zip'
        Sha256 = '2F8F436C8A95CC32B98EE37CD86BAD4F26D12BEDAAC47D7D47DB92E6C355F6B0'
    },
    @{
        Name = 'EPS-TOPIK_textbook2.zip'
        Url = 'https://epstopik.hrdkorea.or.kr/epstopik/eps_klt/EPS-TOPIK_textbook2.zip'
        Sha256 = '198DD17271473A00D784B29313A40DEC2662576560CCC7D1C6366F056D856303'
    },
    @{
        Name = 'book2-baseline.pdf'
        Url = 'https://www.koreanexamhelp.com/wp-content/uploads/2025/01/EPS-TOPIK-New-Syllabus-Book-02-2.pdf'
        Sha256 = '545208B96E2F520614911CFB45133CFAD0661EBA73917F90B8434AA785C3A712'
    }
)

foreach ($section in 2..9) {
    $downloads += @{
        Name = "section-$section.pdf"
        Url = "https://www.hrdkorea.or.kr/download/epstopik/EPS-TOPIK-$section.pdf"
        Sha256 = $null
    }
}

foreach ($download in $downloads) {
    $destination = Join-Path $resolvedOutputDirectory $download.Name
    if (-not (Test-Path -LiteralPath $destination)) {
        Invoke-WebRequest -Uri $download.Url -OutFile $destination
    }
    $hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $destination).Hash
    if ($download.Sha256 -and $hash -ne $download.Sha256) {
        throw "Source hash changed for $($download.Name). Expected $($download.Sha256), got $hash. Review the new official revision before importing."
    }
    [PSCustomObject]@{ Path = $destination; Hash = $hash }
}

foreach ($book in 1..2) {
    $archive = Join-Path $resolvedOutputDirectory "EPS-TOPIK_textbook$book.zip"
    $expanded = Join-Path $resolvedOutputDirectory "EPS-TOPIK_textbook$book"
    if (-not (Test-Path -LiteralPath $expanded)) {
        Expand-Archive -LiteralPath $archive -DestinationPath $expanded
    }
    $bodyPdf = Get-ChildItem -LiteralPath $expanded -Recurse -File -Filter '*.pdf' |
        Sort-Object Length -Descending |
        Select-Object -First 1
    if (-not $bodyPdf) { throw "Book $book body PDF was not found in the official archive." }
    Copy-Item -LiteralPath $bodyPdf.FullName -Destination (Join-Path $resolvedOutputDirectory "book$book.pdf") -Force
}

Write-Host "Sources ready. Run scripts/extract_official_textbooks.py with --source-dir '$resolvedOutputDirectory'."
