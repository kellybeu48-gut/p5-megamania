const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const scoreEl = document.getElementById('score');
const levelEl = document.getElementById('level');
const livesEl = document.getElementById('lives');
const energyBar = document.getElementById('energy-bar');
const messageOverlay = document.getElementById('message-overlay');
const messageTitle = document.getElementById('message-title');
const messageSubtitle = document.getElementById('message-subtitle');
const playerNameInput = document.getElementById('player-name');
const nameInputContainer = document.getElementById('name-input-container');

let playerName = "Jogador";

// Estado do Jogo
let gameState = 'START'; 
let score = 0;
let level = 1;
let lives = 3;
let energy = 100;
const MAX_ENERGY = 100;
const ENERGY_DECAY = 5; // Decai energia gradativamente por segundo

let lastTime = 0;
let keys = {};

// Entidades
const player = {
    x: 400,
    y: 550,
    width: 32,
    height: 32,
    speed: 300,
    cooldown: 0
};

let playerBullets = [];
let enemies = [];
let enemyBullets = [];

// Configuração dos 8 Níveis (Fire Rate reduzido pela metade)
const levelConfigs = [
    { type: 'chiclete', speed: 100, hp: 1, fireRate: 0.002, rows: 3, cols: 8 },
    { type: 'biscoito', speed: 120, hp: 1, fireRate: 0.003, rows: 4, cols: 8 },
    { type: 'emoji', speed: 150, hp: 1, fireRate: 0.004, rows: 4, cols: 9, mix: true },
    { type: 'abacaxi', speed: 180, hp: 2, fireRate: 0.005, rows: 3, cols: 10 },
    { type: 'diamante', speed: 200, hp: 2, fireRate: 0.006, rows: 4, cols: 10 },
    { type: 'misto_1', speed: 220, hp: 2, fireRate: 0.007, rows: 5, cols: 9, mixType: ['chiclete', 'biscoito'] },
    { type: 'misto_2', speed: 250, hp: 2, fireRate: 0.008, rows: 5, cols: 10, mixType: ['abacaxi', 'diamante'] },
    { type: 'caos', speed: 300, hp: 3, fireRate: 0.01, rows: 6, cols: 10, mixType: ['chiclete', 'biscoito', 'emoji', 'abacaxi', 'diamante'] }
];

window.addEventListener('keydown', e => {
    // Impede de iniciar o jogo ao dar espaço dentro do input de nome
    if (document.activeElement === playerNameInput && e.code === 'Space') {
        return;
    }
    
    keys[e.code] = true;
    keys[e.key] = true;
    
    if (e.code === 'Space' || e.key === 'Enter' || e.code === 'Enter') {
        // Evita rolar a tela caso aperte espaço
        if (e.code === 'Space') e.preventDefault();
        
        if (gameState === 'START' || gameState === 'GAME_OVER' || gameState === 'VICTORY') {
            if (gameState === 'START') {
                playerName = playerNameInput.value.trim() || "Jogador";
                nameInputContainer.classList.add('hidden');
                playerNameInput.blur(); // Tira o foco do input
            }
            startGame();
        } else if (gameState === 'LEVEL_TRANSITION') {
            startNextLevel();
        }
    }
});
window.addEventListener('keyup', e => keys[e.code] = false);

function drawPixelArt(ctx, x, y, size, matrix, colors) {
    const pixelSize = size / matrix.length;
    for (let r = 0; r < matrix.length; r++) {
        for (let c = 0; c < matrix[r].length; c++) {
            const val = matrix[r][c];
            if (val > 0) {
                ctx.fillStyle = colors[val - 1];
                ctx.fillRect(x + c * pixelSize, y + r * pixelSize, pixelSize, pixelSize);
            }
        }
    }
}

const sprites = {
    player: {
        matrix: [
            [0,0,0,1,1,0,0,0],
            [0,0,1,2,2,1,0,0],
            [0,1,1,2,2,1,1,0],
            [1,1,2,2,2,2,1,1],
            [1,1,1,1,1,1,1,1],
            [1,0,1,0,0,1,0,1],
            [1,0,1,0,0,1,0,1]
        ],
        colors: ['#aaa', '#0ff']
    },
    heart: {
        matrix: [
            [0,1,1,0,1,1,0],
            [1,1,1,1,1,1,1],
            [1,1,1,1,1,1,1],
            [0,1,1,1,1,1,0],
            [0,0,1,1,1,0,0],
            [0,0,0,1,0,0,0]
        ],
        colors: ['#f00']
    }
};

function drawEnemySprite(enemy) {
    ctx.save();
    ctx.translate(enemy.x, enemy.y);
    
    const s = enemy.width;
    const type = enemy.visualType || enemy.type;

    ctx.font = `${s}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    
    let emoji = "👾";
    if (type === 'chiclete') emoji = "🍬";
    else if (type === 'biscoito') emoji = "🍪";
    else if (type === 'emoji') emoji = enemy.emotion === 'sad' ? "😢" : "😃";
    else if (type === 'abacaxi') emoji = "🍍";
    else if (type === 'diamante') emoji = "💎";

    // Fix position since fillText is center/middle
    ctx.fillText(emoji, s/2, s/2);
    ctx.restore();
}

function startGame() {
    score = 0;
    level = 1;
    lives = 3;
    initLevel();
}

function initLevel() {
    energy = MAX_ENERGY;
    player.x = canvas.width / 2 - player.width / 2;
    playerBullets = [];
    enemyBullets = [];
    enemies = [];
    
    const config = levelConfigs[level - 1];
    const enemyWidth = 32;
    const enemyHeight = 32;
    const paddingX = 20;
    const paddingY = 20;
    
    const startX = (canvas.width - (config.cols * (enemyWidth + paddingX))) / 2;
    
    for (let r = 0; r < config.rows; r++) {
        for (let c = 0; c < config.cols; c++) {
            let visualType = config.type;
            let emotion = null;
            
            if (config.type === 'emoji') {
                emotion = Math.random() > 0.5 ? 'happy' : 'sad';
            } else if (config.mixType) {
                visualType = config.mixType[Math.floor(Math.random() * config.mixType.length)];
                if (visualType === 'emoji') emotion = Math.random() > 0.5 ? 'happy' : 'sad';
            }
            
            enemies.push({
                x: startX + c * (enemyWidth + paddingX),
                y: 50 + r * (enemyHeight + paddingY),
                width: enemyWidth,
                height: enemyHeight,
                hp: config.hp,
                type: config.type,
                visualType: visualType,
                emotion: emotion,
                direction: 1 
            });
        }
    }
    
    updateUI();
    gameState = 'PLAYING';
    messageOverlay.classList.add('hidden');
    lastTime = performance.now();
    requestAnimationFrame(gameLoop);
}

function startNextLevel() {
    level++;
    if (level > 8) {
        gameState = 'VICTORY';
        messageTitle.innerText = "VOCÊ VENCEU!";
        messageTitle.style.color = "#0f0";
        messageSubtitle.innerText = "Pressione ESPAÇO para jogar novamente";
        messageOverlay.classList.remove('hidden');
        return;
    }
    initLevel();
}

function gameOver() {
    gameState = 'GAME_OVER';
    messageTitle.innerText = `Você morreu, ${playerName}`;
    messageTitle.style.color = "#f00";
    messageSubtitle.innerText = "Pressione ESPAÇO para reiniciar";
    messageOverlay.classList.remove('hidden');
    
    // Mostra o input novamente para caso o jogador queira trocar de nome
    playerNameInput.value = playerName;
    nameInputContainer.classList.remove('hidden');
    gameState = 'START'; // Volta pro START para poder pegar o nome novo
}

function spawnEnemyBullet(enemy) {
    enemyBullets.push({
        x: enemy.x + enemy.width / 2 - 8,
        y: enemy.y + enemy.height,
        width: 16,
        height: 16,
        speed: 150 + (level * 20),
        type: 'heart'
    });
}

function update(dt) {
    // Player movement
    if ((keys['ArrowLeft'] || keys['KeyA']) && player.x > 0) {
        player.x -= player.speed * dt;
    }
    if ((keys['ArrowRight'] || keys['KeyD']) && player.x < canvas.width - player.width) {
        player.x += player.speed * dt;
    }
    
    // Player Shooting
    if (player.cooldown > 0) player.cooldown -= dt;
    if (keys['Space'] && player.cooldown <= 0) {
        playerBullets.push({
            x: player.x + player.width / 2 - 2,
            y: player.y,
            width: 4,
            height: 15,
            speed: 600
        });
        player.cooldown = 0.2;
        if (typeof playLaser === 'function') playLaser();
    }
    
    // Update Bullets
    for (let i = playerBullets.length - 1; i >= 0; i--) {
        const b = playerBullets[i];
        b.y -= b.speed * dt;
        if (b.y < 0) playerBullets.splice(i, 1);
    }
    
    for (let i = enemyBullets.length - 1; i >= 0; i--) {
        const b = enemyBullets[i];
        b.y += b.speed * dt;
        if (b.y > canvas.height) enemyBullets.splice(i, 1);
    }
    
    // Update Enemies
    const config = levelConfigs[level - 1];
    let hitWall = false;
    
    for (const enemy of enemies) {
        enemy.x += config.speed * enemy.direction * dt;
        if (enemy.x <= 0 || enemy.x + enemy.width >= canvas.width) {
            hitWall = true;
        }
        
        if (Math.random() < config.fireRate) {
            spawnEnemyBullet(enemy);
        }
    }
    
    if (hitWall) {
        for (const enemy of enemies) {
            enemy.direction *= -1;
            enemy.y += 20; 
            enemy.x += config.speed * enemy.direction * dt; 
        }
    }
    
    // Collisions PlayerBullet -> Enemy & EnemyBullets
    for (let i = playerBullets.length - 1; i >= 0; i--) {
        const b = playerBullets[i];
        let hit = false;
        
        // Check Enemy Bullets (Hearts) first
        for (let j = enemyBullets.length - 1; j >= 0; j--) {
            const eb = enemyBullets[j];
            if (b.x < eb.x + eb.width && b.x + b.width > eb.x &&
                b.y < eb.y + eb.height && b.y + b.height > eb.y) {
                
                // Atirar no coração reabastece energia
                energy = Math.min(MAX_ENERGY, energy + 15);
                score += 5;
                if (typeof playEnergy === 'function') playEnergy();
                enemyBullets.splice(j, 1);
                hit = true;
                break;
            }
        }
        
        if (hit) {
            playerBullets.splice(i, 1);
            continue;
        }
        
        // Check Enemies
        for (let j = enemies.length - 1; j >= 0; j--) {
            const e = enemies[j];
            if (b.x < e.x + e.width && b.x + b.width > e.x &&
                b.y < e.y + e.height && b.y + b.height > e.y) {
                e.hp--;
                hit = true;
                if (e.hp <= 0) {
                    enemies.splice(j, 1);
                    score += 10 * level;
                    if (typeof playCrush === 'function') playCrush();
                }
                break;
            }
        }
        if (hit) playerBullets.splice(i, 1);
    }
    
    // Collisions EnemyBullet -> Player
    for (let i = enemyBullets.length - 1; i >= 0; i--) {
        const b = enemyBullets[i];
        if (b.x < player.x + player.width && b.x + b.width > player.x &&
            b.y < player.y + player.height && b.y + b.height > player.y) {
            
            // O contato com o coração destrói a nave
            enemyBullets.splice(i, 1);
            loseLife();
            break;
        }
    }
    
    // Collisions Enemy -> Player
    for (const e of enemies) {
        if (e.x < player.x + player.width && e.x + e.width > player.x &&
            e.y < player.y + player.height && e.y + e.height > player.y) {
            loseLife();
            break;
        }
    }
    
    // Energy
    energy -= ENERGY_DECAY * dt;
    if (energy <= 0) {
        loseLife();
    }
    
    // Check level clear
    if (enemies.length === 0) {
        energy = MAX_ENERGY; // Recarrega ao passar de onda
        gameState = 'LEVEL_TRANSITION';
        messageTitle.innerText = "ONDA CONCLUÍDA!";
        messageTitle.style.color = "#0ff";
        messageSubtitle.innerText = "Pressione ESPAÇO para Próxima Onda";
        messageOverlay.classList.remove('hidden');
    }
    
    updateUI();
}

function loseLife() {
    lives--;
    if (typeof playCrush === 'function') playCrush();
    
    if (lives <= 0) {
        gameOver();
    } else {
        player.x = canvas.width / 2 - player.width / 2;
        energy = MAX_ENERGY;
        playerBullets = [];
        enemyBullets = [];
        
        // Resetar posições dos inimigos para o topo
        const config = levelConfigs[level - 1];
        const enemyHeight = 32;
        const paddingY = 20;
        
        // Descobrir menor Y
        let minY = 9999;
        for (const e of enemies) {
            if (e.y < minY) minY = e.y;
        }
        
        // Subir todos para começarem perto de 50
        const diff = minY - 50;
        if (diff > 0) {
            for (const e of enemies) {
                e.y -= diff;
            }
        }
    }
}

function updateUI() {
    scoreEl.innerText = `Score: ${score}`;
    levelEl.innerText = `Level: ${level}`;
    livesEl.innerText = `Vidas: ${lives}`;
    
    const energyPercent = Math.max(0, (energy / MAX_ENERGY) * 100);
    energyBar.style.width = `${energyPercent}%`;
    if (energyPercent > 50) energyBar.style.backgroundColor = '#0f0';
    else if (energyPercent > 20) energyBar.style.backgroundColor = '#ff0';
    else energyBar.style.backgroundColor = '#f00';
}

function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    // Draw Player
    drawPixelArt(ctx, player.x, player.y, player.width, sprites.player.matrix, sprites.player.colors);
    
    // Draw Player Bullets
    ctx.fillStyle = '#0ff';
    for (const b of playerBullets) {
        ctx.fillRect(b.x, b.y, b.width, b.height);
    }
    
    // Draw Enemies
    for (const enemy of enemies) {
        drawEnemySprite(enemy);
    }
    
    // Draw Enemy Bullets
    for (const b of enemyBullets) {
        drawPixelArt(ctx, b.x, b.y, b.width, sprites.heart.matrix, sprites.heart.colors);
    }
}

function gameLoop(timestamp) {
    if (gameState !== 'PLAYING') {
        // Para evitar saltos no tempo quando retomar
        lastTime = performance.now();
        requestAnimationFrame(gameLoop);
        return;
    }
    
    const dt = (timestamp - lastTime) / 1000;
    lastTime = timestamp;
    
    if (dt < 0.1) {
        update(dt);
        draw();
    }
    
    requestAnimationFrame(gameLoop);
}

// Iniciar primeiro frame
requestAnimationFrame(gameLoop);
