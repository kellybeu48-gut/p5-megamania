# Script para configurar o repositório remoto e fazer o push
$remoteUrl = "https://github.com/kellybeu48-gut/p5-megamania.git"

Write-Host "Conectando ao repositório remoto: $remoteUrl" -ForegroundColor Cyan

# Adiciona o remote 'origin'
git remote add origin $remoteUrl

# Renomeia a branch para 'main' (padrão do GitHub)
git branch -M main

Write-Host "Realizando o push inicial para a branch main..." -ForegroundColor Green

# Faz o push
git push -u origin main

Write-Host "Concluído! Seu projeto agora está no GitHub." -ForegroundColor Yellow
