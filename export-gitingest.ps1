$env:PYTHONUTF8 = "1"
New-Item -ItemType Directory -Force -Path "gitingest_parts" | Out-Null

# 1. Racine, documentation et styles
gitingest . -o "gitingest_parts/01-racine-config.txt" -i "app.js,index.html,styles.css,README.md,AGENTS.md,package.json,playwright.config.js,.github/workflows/pages.yml" -e "node_modules/*,.git/*,playwright-report/*,test-results/*,gitingest_parts/*"

# 2. Couche Données & Config
gitingest . -o "gitingest_parts/02-src-data-config.txt" -i "src/game-data.js,src/status-config.js,src/storage.js" -e "node_modules/*,.git/*,gitingest_parts/*"

# 3. Couche État, Helpers & Formules
gitingest . -o "gitingest_parts/03-src-state-helpers.txt" -i "src/game-helpers.js,src/progression.js,src/state.js,src/formulas.js,src/activities.js" -e "node_modules/*,.git/*,gitingest_parts/*"

# 4. Couche Métier & Économie
gitingest . -o "gitingest_parts/04-src-actions-economy.txt" -i "src/economy.js,src/actions.js" -e "node_modules/*,.git/*,gitingest_parts/*"

# 5. Couche Combat & Coop
gitingest . -o "gitingest_parts/05-src-combat.txt" -i "src/combat*.js,src/coop.js" -e "node_modules/*,.git/*,gitingest_parts/*"

# 6. Couche Présentation (UI)
gitingest . -o "gitingest_parts/06-src-ui.txt" -i "src/ui*.js" -e "node_modules/*,.git/*,gitingest_parts/*"

# 7. Tests Playwright
gitingest tests -o "gitingest_parts/07-tests.txt" -i "*.js"

# Vérification des tailles et des fichiers inclus
Get-ChildItem "gitingest_parts/*.txt" | Select-Object Name, @{Name="Ko";Expression={[math]::Round($_.Length/1KB,1)}}
Select-String -Path "gitingest_parts/*.txt" -Pattern "FILE:" | ForEach-Object { "$($_.Filename): $($_.Line)" }