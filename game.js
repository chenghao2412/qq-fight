// 游戏配置
const CONFIG = {
    MAP_WIDTH: 2000,
    MAP_HEIGHT: 2000,
    INITIAL_MASS: 10,
    DEFAULT_FOOD_COUNT: 300,
    DEFAULT_BOT_COUNT: 15,
    FOOD_MASS: 1,
    MERGE_COOLDOWN: 10000,  // 分裂后 10 秒内不能合并
    SPLIT_REPULSION_TIME: 2000,  // 分裂后排斥时间
    MAX_CELLS: 8,
    EJECT_MASS: 10,  // 吐出球的质量
    EJECT_SPEED: 15,  // 吐出球的速度
    COLORS: [
        '#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4',
        '#FFEAA7', '#DDA0DD', '#98D8C8', '#F7DC6F',
        '#BB8FCE', '#85C1E9', '#F8B500', '#00CED1'
    ],
    BOT_NAMES: [
        '小白', '小黑', '大黄', '球球', '吃货',
        '闪电', '旋风', '无敌', '霸主', '王者',
        '星辰', '大海', '火焰', '冰雪', '雷电'
    ],
    VIEWPORT_PADDING: 200,
    DEFAULT_TIMED_DURATION: 60,
    DEFAULT_SPAWN_INTERVAL: 3000
};

const SKINS = {
    default: { id: 'default', name: '默认', color: '#4a9eff', unlocked: true, gradient: null },
    classicRed: { id: 'classicRed', name: '经典红', color: '#FF6B6B', unlocked: false, requirement: { type: 'games', count: 5 }, gradient: null },
    emeraldGreen: { id: 'emeraldGreen', name: '翡翠绿', color: '#4ECDC4', unlocked: false, requirement: { type: 'wins', count: 3 }, gradient: null },
    royalPurple: { id: 'royalPurple', name: '皇家紫', color: '#DDA0DD', unlocked: false, requirement: { type: 'maxMass', count: 500 }, gradient: null },
    gold: { id: 'gold', name: '黄金', color: '#FFD700', unlocked: false, requirement: { type: 'achievements', count: 5 }, gradient: null },
    galaxy: { id: 'galaxy', name: '银河', color: '#6B5B95', unlocked: false, requirement: { type: 'achievement', id: 'mass1000' }, gradient: ['#4a9eff', '#DDA0DD'] },
    fire: { id: 'fire', name: '火焰', color: '#FF4500', unlocked: false, requirement: { type: 'ad', count: 1 }, gradient: ['#FF4500', '#FFD700'] },
    ice: { id: 'ice', name: '冰霜', color: '#00CED1', unlocked: false, requirement: { type: 'pay', count: 1 }, gradient: ['#00CED1', '#E0FFFF'] }
};

const GAME_MODES = {
    survival: { name: '生存模式', hasTimer: false },
    timed: { name: '计时模式', hasTimer: true },
    team: { name: '团队对战', hasTimer: false },
    challenge: { name: '限时挑战', hasTimer: true, targetMass: 1000 }
};

// 工具函数
const Utils = {
    randomRange: (min, max) => Math.random() * (max - min) + min,
    randomColor: () => CONFIG.COLORS[Math.floor(Math.random() * CONFIG.COLORS.length)],
    randomPosition: () => ({
        x: Utils.randomRange(0, CONFIG.MAP_WIDTH),
        y: Utils.randomRange(0, CONFIG.MAP_HEIGHT)
    }),
    getDistance: (a, b) => Math.hypot(a.x - b.x, a.y - b.y),
    getDistanceSq: (a, b) => {
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        return dx * dx + dy * dy;
    },
    massToRadius: (mass) => Math.sqrt(mass * 100) * 0.5,
    lerp: (a, b, t) => a + (b - a) * t
};

// 空间分区 - 优化碰撞检测
class SpatialGrid {
    constructor(cellSize = 100) {
        this.cellSize = cellSize;
        this.cells = new Map();
    }

    clear() {
        this.cells.clear();
    }

    getKey(x, y) {
        const gx = Math.floor(x / this.cellSize);
        const gy = Math.floor(y / this.cellSize);
        return `${gx},${gy}`;
    }

    add(item, x, y) {
        const key = this.getKey(x, y);
        if (!this.cells.has(key)) {
            this.cells.set(key, []);
        }
        this.cells.get(key).push(item);
    }

    getNearby(x, y, radius) {
        const results = [];
        const minGx = Math.floor((x - radius) / this.cellSize);
        const maxGx = Math.floor((x + radius) / this.cellSize);
        const minGy = Math.floor((y - radius) / this.cellSize);
        const maxGy = Math.floor((y + radius) / this.cellSize);

        for (let gy = minGy; gy <= maxGy; gy++) {
            for (let gx = minGx; gx <= maxGx; gx++) {
                const key = `${gx},${gy}`;
                const cell = this.cells.get(key);
                if (cell) {
                    results.push(...cell);
                }
            }
        }
        return results;
    }
}

// 声音系统
class SoundSystem {
    constructor() {
        this.audioContext = null;
        this.enabled = true;
        this.volume = 0.3;
        this.initialized = false;
    }

    init() {
        if (this.initialized) return;
        try {
            this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
            this.initialized = true;
        } catch (e) {
            console.warn('Web Audio API not supported');
        }
    }

    resume() {
        if (this.audioContext && this.audioContext.state === 'suspended') {
            this.audioContext.resume();
        }
    }

    setEnabled(enabled) {
        this.enabled = enabled;
    }

    toggle() {
        this.enabled = !this.enabled;
        return this.enabled;
    }

    setVolume(volume) {
        this.volume = Math.max(0, Math.min(1, volume));
    }

    playTone(frequency, duration, type = 'sine', volumeMultiplier = 1) {
        if (!this.enabled || !this.audioContext) return;

        const oscillator = this.audioContext.createOscillator();
        const gainNode = this.audioContext.createGain();

        oscillator.connect(gainNode);
        gainNode.connect(this.audioContext.destination);

        oscillator.frequency.value = frequency;
        oscillator.type = type;

        const volume = this.volume * volumeMultiplier;
        gainNode.gain.setValueAtTime(volume, this.audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + duration);

        oscillator.start(this.audioContext.currentTime);
        oscillator.stop(this.audioContext.currentTime + duration);
    }

    playEatSound() {
        this.playTone(600, 0.1, 'sine', 0.5);
        setTimeout(() => this.playTone(800, 0.08, 'sine', 0.3), 50);
    }

    playEjectSound() {
        this.playTone(200, 0.15, 'sawtooth', 0.3);
        this.playTone(150, 0.1, 'square', 0.2);
    }

    playSplitSound() {
        this.playTone(300, 0.1, 'square', 0.4);
        this.playTone(400, 0.08, 'square', 0.3);
        setTimeout(() => this.playTone(500, 0.06, 'square', 0.2), 30);
    }

    playDeathSound() {
        this.playTone(400, 0.1, 'sine', 0.5);
        this.playTone(300, 0.1, 'sine', 0.5);
        this.playTone(200, 0.15, 'sine', 0.5);
        this.playTone(100, 0.2, 'sine', 0.4);
    }

    playKillSound() {
        this.playTone(400, 0.1, 'sine', 0.4);
        setTimeout(() => this.playTone(600, 0.1, 'sine', 0.4), 80);
        setTimeout(() => this.playTone(800, 0.15, 'sine', 0.5), 160);
    }

    playVictorySound() {
        const notes = [523, 659, 784, 1047];
        notes.forEach((freq, i) => {
            setTimeout(() => this.playTone(freq, 0.2, 'sine', 0.5), i * 150);
        });
    }

    playGameOverSound() {
        const notes = [400, 350, 300, 200];
        notes.forEach((freq, i) => {
            setTimeout(() => this.playTone(freq, 0.25, 'sine', 0.5), i * 200);
        });
    }
}

// 粒子类
class Particle {
    constructor(x, y, vx, vy, color, size, lifetime) {
        this.x = x;
        this.y = y;
        this.vx = vx;
        this.vy = vy;
        this.color = color;
        this.size = size;
        this.lifetime = lifetime;
        this.maxLifetime = lifetime;
        this.trail = [];
    }

    update(dt) {
        // 保存轨迹（最多5帧）
        this.trail.push({ x: this.x, y: this.y });
        if (this.trail.length > 5) this.trail.shift();

        this.x += this.vx;
        this.y += this.vy;
        this.vx *= 0.95;
        this.vy *= 0.95;
        this.lifetime -= dt;
    }

    draw(ctx, viewX, viewY) {
        const alpha = Math.max(0, this.lifetime / this.maxLifetime);
        const screenX = this.x - viewX;
        const screenY = this.y - viewY;

        // 绘制轨迹
        for (let i = 0; i < this.trail.length; i++) {
            const t = this.trail[i];
            const trailAlpha = (i / this.trail.length) * alpha * 0.5;
            ctx.beginPath();
            ctx.arc(t.x - viewX, t.y - viewY, this.size * (i / this.trail.length), 0, Math.PI * 2);
            ctx.fillStyle = this.color;
            ctx.globalAlpha = trailAlpha;
            ctx.fill();
        }

        // 绘制主粒子
        ctx.beginPath();
        ctx.arc(screenX, screenY, this.size * alpha, 0, Math.PI * 2);
        ctx.fillStyle = this.color;
        ctx.globalAlpha = alpha;
        ctx.fill();
        ctx.globalAlpha = 1;
    }

    isDead() {
        return this.lifetime <= 0;
    }
}

// 粒子系统类
class ParticleSystem {
    constructor(maxParticles = 200) {
        this.particles = [];
        this.maxParticles = maxParticles;
    }

    emit(x, y, count, color, speed = 5, size = 5, lifetime = 300) {
        for (let i = 0; i < count; i++) {
            const angle = (Math.PI * 2 / count) * i + Math.random() * 0.5;
            const vel = speed * (0.5 + Math.random() * 0.5);
            this.particles.push(new Particle(
                x, y,
                Math.cos(angle) * vel,
                Math.sin(angle) * vel,
                color,
                size * (0.5 + Math.random() * 0.5),
                lifetime
            ));
        }
        // 限制粒子数量
        if (this.particles.length > this.maxParticles) {
            this.particles = this.particles.slice(-this.maxParticles);
        }
    }

    update(dt) {
        for (const p of this.particles) {
            p.update(dt);
        }
        this.particles = this.particles.filter(p => !p.isDead());
    }

    draw(ctx, viewX, viewY) {
        for (const p of this.particles) {
            p.draw(ctx, viewX, viewY);
        }
    }
}

// 成就定义
const ACHIEVEMENTS = {
    firstGame: { id: 'firstGame', name: '初出茅庐', desc: '首次开始游戏', unlocked: false, icon: '🎮' },
    firstWin: { id: 'firstWin', name: '首战告捷', desc: '首次取得胜利', unlocked: false, icon: '🏆' },
    firstKill: { id: 'firstKill', name: '消灭者', desc: '首次消灭一个敌人', unlocked: false, icon: '⚔️' },
    eat50: { id: 'eat50', name: '大胃王', desc: '一次吃满 50 个食物', unlocked: false, icon: '🍽️' },
    mass500: { id: 'mass500', name: '质量爆棚', desc: '质量达到 500', unlocked: false, icon: '💪' },
    mass1000: { id: 'mass1000', name: '霸主诞生', desc: '质量达到 1000', unlocked: false, icon: '👑' },
    split4: { id: 'split4', name: '分裂大师', desc: '一次分裂出 4 个细胞', unlocked: false, icon: '🔱' },
    kill10: { id: 'kill10', name: '吞噬者', desc: '单局消灭 10 个敌人', unlocked: false, icon: '☠️' },
    comeback: { id: 'comeback', name: '永不言败', desc: '被消灭 10 次后仍获得胜利', unlocked: false, icon: '🔥' },
    streak3: { id: 'streak3', name: '常胜将军', desc: '连续获胜 3 局', unlocked: false, icon: '⭐' }
};

// 食物类
class Food {
    constructor(x, y, mass = CONFIG.FOOD_MASS) {
        this.x = x || Utils.randomRange(0, CONFIG.MAP_WIDTH);
        this.y = y || Utils.randomRange(0, CONFIG.MAP_HEIGHT);
        this.mass = mass;
        this.color = Utils.randomColor();
        this.radius = Utils.massToRadius(this.mass);
        this.visible = true;
    }

    updateInView(viewX, viewY, viewWidth, viewHeight) {
        const padding = CONFIG.VIEWPORT_PADDING;
        this.visible = this.x >= viewX - padding &&
                       this.x <= viewX + viewWidth + padding &&
                       this.y >= viewY - padding &&
                       this.y <= viewY + viewHeight + padding;
    }

    redraw(ctx, viewX, viewY) {
        const screenX = this.x - viewX;
        const screenY = this.y - viewY;

        // 光晕效果
        const glowGradient = ctx.createRadialGradient(screenX, screenY, this.radius * 0.5, screenX, screenY, this.radius * 1.8);
        glowGradient.addColorStop(0, this.color);
        glowGradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.beginPath();
        ctx.arc(screenX, screenY, this.radius * 1.8, 0, Math.PI * 2);
        ctx.fillStyle = glowGradient;
        ctx.globalAlpha = 0.25;
        ctx.fill();
        ctx.globalAlpha = 1;

        // 食物主体
        ctx.beginPath();
        ctx.arc(screenX, screenY, this.radius, 0, Math.PI * 2);
        ctx.fillStyle = this.color;
        ctx.fill();
    }
}

// 球球类
class Blob {
    constructor(name, x, y, color, isPlayer = false) {
        this.name = name;
        this.color = color || Utils.randomColor();
        this.isPlayer = isPlayer;
        this.cells = [{
            x: x || Utils.randomRange(0, CONFIG.MAP_WIDTH),
            y: y || Utils.randomRange(0, CONFIG.MAP_HEIGHT),
            mass: CONFIG.INITIAL_MASS,
            vx: 0,
            vy: 0,
            mergeCooldown: 0
        }];
        this.score = 0;
        this.eliminated = false;
        this.totalMass = CONFIG.INITIAL_MASS;
        this.centerX = this.cells[0].x;
        this.centerY = this.cells[0].y;
        this.enemiesDefeated = 0;
        this.updateMassProperties();
    }

    updateMassProperties() {
        this.totalMass = 0;
        let sumX = 0, sumY = 0;
        for (const cell of this.cells) {
            this.totalMass += cell.mass;
            sumX += cell.x * cell.mass;
            sumY += cell.y * cell.mass;
        }
        if (this.totalMass > 0) {
            this.centerX = sumX / this.totalMass;
            this.centerY = sumY / this.totalMass;
        }
    }

    split(targetX, targetY) {
        // 检查细胞数量限制
        if (this.cells.length >= CONFIG.MAX_CELLS) return;

        // 只选择质量足够的细胞（不需要冷却）
        const canSplitCells = this.cells.filter(cell => cell.mass >= 35);
        if (canSplitCells.length === 0) return;

        const availableSlots = CONFIG.MAX_CELLS - this.cells.length;
        const cellsToSplit = Math.min(canSplitCells.length, availableSlots);

        const newCells = [];
        for (let i = 0; i < cellsToSplit; i++) {
            const cell = canSplitCells[i];
            const splitMass = cell.mass / 2;
            cell.mass = splitMass;

            const angle = Math.atan2(targetY - cell.y, targetX - cell.x);
            const speed = 25;

            // 计算新细胞位置：确保两个细胞有足够的初始距离
            const cellRadius = Utils.massToRadius(splitMass);
            const spawnDistance = cellRadius * 3;

            newCells.push({
                x: cell.x + Math.cos(angle) * spawnDistance,
                y: cell.y + Math.sin(angle) * spawnDistance,
                mass: splitMass,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                mergeCooldown: CONFIG.MERGE_COOLDOWN
            });

            // 原细胞也进入合并冷却，并获得反向速度
            cell.mergeCooldown = CONFIG.MERGE_COOLDOWN;
            cell.vx -= Math.cos(angle) * speed * 0.8;
            cell.vy -= Math.sin(angle) * speed * 0.8;
        }

        if (newCells.length > 0) {
            this.cells.push(...newCells);
            this.updateMassProperties();
        }
    }

    // 吐出质量球（左键）
    eject(targetX, targetY) {
        // 找到所有可以吐出的细胞（质量 > 20）
        const canEjectCells = this.cells.filter(cell => cell.mass > CONFIG.EJECT_MASS + 10);
        if (canEjectCells.length === 0) return [];

        const ejectedMasses = [];

        for (const canEjectCell of canEjectCells) {
            // 计算吐出方向
            const angle = Math.atan2(targetY - canEjectCell.y, targetX - canEjectCell.x);

            // 从该细胞扣除质量
            canEjectCell.mass -= CONFIG.EJECT_MASS;

            // 创建吐出的质量球（生成在细胞边缘外，避免被自己立即吃掉）
            const cellRadius = Utils.massToRadius(canEjectCell.mass);
            const ejectRadius = Utils.massToRadius(CONFIG.EJECT_MASS);
            const spawnDistance = cellRadius + ejectRadius + 5;

            ejectedMasses.push({
                x: canEjectCell.x + Math.cos(angle) * spawnDistance,
                y: canEjectCell.y + Math.sin(angle) * spawnDistance,
                mass: CONFIG.EJECT_MASS,
                vx: Math.cos(angle) * CONFIG.EJECT_SPEED,
                vy: Math.sin(angle) * CONFIG.EJECT_SPEED,
                color: this.color,
                isEjected: true,
                owner: this,  // 记录所有者
                lifetime: 30000  // 30 秒后消失
            });
        }

        return ejectedMasses;
    }

    update(dt, mouseX, mouseY) {
        // 更新细胞冷却时间
        for (const cell of this.cells) {
            if (cell.mergeCooldown > 0) {
                cell.mergeCooldown -= dt;
            }
        }

        // 细胞间排斥（分裂后短时间内）
        this.handleSplitRepulsion(dt);

        // 细胞间吸引
        this.attractCells(dt);

        // 更新每个细胞
        for (const cell of this.cells) {
            const maxSpeed = 3 * Math.pow(cell.mass, -0.15) * 2;

            // 计算移动方向
            let moveAngle = 0;
            if (this.isPlayer && !this.eliminated) {
                // 玩家：相对于屏幕中心
                const angle = Math.atan2(mouseY - window.innerHeight / 2, mouseX - window.innerWidth / 2);
                moveAngle = angle;
            } else {
                // Bot：朝向目标位置
                const angle = Math.atan2(mouseY - cell.y, mouseX - cell.x);
                moveAngle = angle;
            }

            // 应用加速度（质量越大加速度越小）
            const accelerationMultiplier = Math.max(0.3, 1 - cell.mass / 500);
            cell.vx += Math.cos(moveAngle) * 0.5 * accelerationMultiplier;
            cell.vy += Math.sin(moveAngle) * 0.5 * accelerationMultiplier;

            cell.vx *= 0.92;
            cell.vy *= 0.92;

            const speed = Math.hypot(cell.vx, cell.vy);
            if (speed > maxSpeed) {
                cell.vx = (cell.vx / speed) * maxSpeed;
                cell.vy = (cell.vy / speed) * maxSpeed;
            }

            cell.x += cell.vx;
            cell.y += cell.vy;

            const radius = Utils.massToRadius(cell.mass);
            cell.x = Math.max(radius, Math.min(CONFIG.MAP_WIDTH - radius, cell.x));
            cell.y = Math.max(radius, Math.min(CONFIG.MAP_HEIGHT - radius, cell.y));
        }

        // 移除太小的细胞
        this.cells = this.cells.filter(cell => cell.mass > 1);

        // 合并重叠细胞
        this.mergeOverlappingCells();

        this.updateMassProperties();

        if (this.cells.length === 0) {
            this.eliminated = true;
        }
    }

    // 处理分裂后细胞间的排斥力
    handleSplitRepulsion(dt) {
        if (this.cells.length < 2) return;

        for (let i = 0; i < this.cells.length; i++) {
            for (let j = i + 1; j < this.cells.length; j++) {
                const c1 = this.cells[i];
                const c2 = this.cells[j];

                // 如果任一细胞刚分裂不久，施加强排斥力
                if (c1.mergeCooldown > 0 || c2.mergeCooldown > 0) {
                    const dx = c2.x - c1.x;
                    const dy = c2.y - c1.y;
                    const dist = Math.hypot(dx, dy);
                    const minDist = Utils.massToRadius(c1.mass) + Utils.massToRadius(c2.mass);

                    // 当细胞距离较近时施加更强的排斥力
                    if (dist > 0 && dist < minDist * 2.5) {
                        const force = (minDist * 2.5 - dist) / (minDist * 2.5) * 5;
                        const nx = dx / dist;
                        const ny = dy / dist;

                        c1.vx -= nx * force;
                        c1.vy -= ny * force;
                        c2.vx += nx * force;
                        c2.vy += ny * force;
                    }
                }
            }
        }
    }

    // 细胞间相互吸引
    attractCells(dt) {
        if (this.cells.length < 2) return;

        for (let i = 0; i < this.cells.length; i++) {
            for (let j = i + 1; j < this.cells.length; j++) {
                const c1 = this.cells[i];
                const c2 = this.cells[j];

                // 如果任一细胞刚分裂不久，不施加吸引力
                if (c1.mergeCooldown > 0 || c2.mergeCooldown > 0) continue;

                const dx = c2.x - c1.x;
                const dy = c2.y - c1.y;
                const dist = Math.hypot(dx, dy);
                const minDist = Utils.massToRadius(c1.mass) + Utils.massToRadius(c2.mass);

                // 只有当细胞非常接近时才吸引（距离小于半径和的 1.2 倍）
                if (dist > 0 && dist < minDist * 1.2) {
                    // 减慢吸引速度
                    const force = (minDist * 1.2 - dist) / (minDist * 1.2) * 0.1;
                    const nx = dx / dist;
                    const ny = dy / dist;

                    c1.vx += nx * force;
                    c1.vy += ny * force;
                    c2.vx -= nx * force;
                    c2.vy -= ny * force;
                }
            }
        }
    }

    // 合并重叠细胞
    mergeOverlappingCells() {
        if (this.cells.length < 2) return;

        let merged = true;
        while (merged) {
            merged = false;
            for (let i = 0; i < this.cells.length && !merged; i++) {
                for (let j = i + 1; j < this.cells.length && !merged; j++) {
                    const c1 = this.cells[i];
                    const c2 = this.cells[j];
                    const dist = Utils.getDistance(c1, c2);
                    const r1 = Utils.massToRadius(c1.mass);
                    const r2 = Utils.massToRadius(c2.mass);

                    // 检查合并冷却
                    if (c1.mergeCooldown > 0 || c2.mergeCooldown > 0) continue;

                    // 当两个细胞重叠度达到 50% 时才合并
                    // 重叠度 = (r1 + r2 - dist) / (r1 + r2)
                    const sumRadii = r1 + r2;
                    const overlap = (sumRadii - dist) / sumRadii;

                    // 需要 50% 重叠度才合并
                    if (overlap > 0.5) {
                        c1.mass += c2.mass;
                        this.cells.splice(j, 1);
                        merged = true;
                    }
                }
            }
        }
    }

    draw(ctx, viewX, viewY) {
        const sortedCells = [...this.cells].sort((a, b) => b.mass - a.mass);

        for (const cell of sortedCells) {
            const screenX = cell.x - viewX;
            const screenY = cell.y - viewY;
            const radius = Utils.massToRadius(cell.mass);

            ctx.beginPath();
            ctx.arc(screenX, screenY, radius, 0, Math.PI * 2);
            let fillStyle = this.color;
            if (this.skinGradient && this.isPlayer) {
                const gradient = ctx.createRadialGradient(screenX - radius * 0.3, screenY - radius * 0.3, 0, screenX, screenY, radius);
                gradient.addColorStop(0, this.skinGradient[0]);
                gradient.addColorStop(1, this.skinGradient[1]);
                fillStyle = gradient;
            }
            ctx.fillStyle = fillStyle;
            ctx.fill();

            ctx.strokeStyle = 'rgba(0,0,0,0.2)';
            ctx.lineWidth = 2;
            ctx.stroke();

            if (cell.mass > 15) {
                ctx.fillStyle = 'white';
                ctx.font = `bold ${Math.min(18, Math.max(10, radius * 0.4))}px Arial`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.strokeStyle = 'black';
                ctx.lineWidth = 0.3;
                ctx.strokeText(this.name, screenX, screenY);
                ctx.fillText(this.name, screenX, screenY);
            }
        }
    }

    isInView(viewX, viewY, viewWidth, viewHeight) {
        const padding = CONFIG.VIEWPORT_PADDING;
        for (const cell of this.cells) {
            if (cell.x >= viewX - padding && cell.x <= viewX + viewWidth + padding &&
                cell.y >= viewY - padding && cell.y <= viewY + viewHeight + padding) {
                return true;
            }
        }
        return false;
    }
}

// Bot 类 - 决策树架构
class Bot extends Blob {
    constructor(name) {
        const pos = Utils.randomPosition();
        super(name, pos.x, pos.y, Utils.randomColor());
        this.targetX = pos.x;
        this.targetY = pos.y;
        this.mouseX = pos.x;
        this.mouseY = pos.y;
        this.aiUpdateInterval = 50;  // 决策树架构需要更频繁的更新
        this.aiUpdateTime = 0;
        this.attackCooldown = 0;
        this.state = 'wander';  // wander, chase, flee, eat
        this.stateTimer = 0;
    }

    // 根决策方法 - 决策树入口
    decideAction(allBlobs, foodGrid) {
        const threat = this.findThreat(allBlobs);
        const prey = this.findPrey(allBlobs);

        // 霸主策略 (>200)
        if (this.totalMass > 200) {
            if (prey) return this.aggressiveChase(prey, allBlobs);
            if (threat && this.totalMass > threat.totalMass * 1.5) {
                this.state = 'ignore';
                return; // 无视小威胁
            }
            return this.huntAll(allBlobs, foodGrid);
        }

        // 激进策略 (>100)
        if (this.totalMass > 100) {
            if (threat) return this.fleeFrom(threat);
            if (prey) return this.chasePrey(prey);
            return this.findFood(foodGrid);
        }

        // 平衡策略 (30-100)
        if (this.totalMass > 30) {
            if (threat) return this.fleeFrom(threat);
            if (prey && prey.totalMass < this.totalMass * 0.7) return this.chasePrey(prey);

            // 骚扰玩家
            const player = allBlobs.find(b => b.isPlayer && !b.eliminated);
            if (player && this.attackCooldown <= 0) {
                const distToPlayer = Utils.getDistance(this, player);
                if (distToPlayer < 400) {
                    // 向玩家方向吐出质量球阻挡
                    const canEjectCells = this.cells.filter(c => c.mass > CONFIG.EJECT_MASS + 10);
                    if (canEjectCells.length > 0) {
                        const cell = canEjectCells[0];
                        const angle = Math.atan2(player.centerY - cell.y, player.centerX - cell.x);
                        const cellRadius = Utils.massToRadius(cell.mass);
                        const ejectRadius = Utils.massToRadius(CONFIG.EJECT_MASS);
                        const spawnDistance = cellRadius + ejectRadius + 5;

                        if (this.pendingEject) {
                            this.pendingEject = null;
                        }
                        this.pendingEject = {
                            x: cell.x + Math.cos(angle) * spawnDistance,
                            y: cell.y + Math.sin(angle) * spawnDistance,
                            mass: CONFIG.EJECT_MASS,
                            vx: Math.cos(angle) * CONFIG.EJECT_SPEED,
                            vy: Math.sin(angle) * CONFIG.EJECT_SPEED,
                            color: this.color,
                            isEjected: true,
                            owner: this,
                            lifetime: 30000
                        };
                        this.attackCooldown = 3000;
                    }
                }
            }

            return this.findFood(foodGrid);
        }

        // 保守策略 (<30)
        return this.carefulSurvival(allBlobs, foodGrid);
    }

    // 霸主追击：追击所有可吃的目标
    aggressiveChase(prey, allBlobs) {
        this.state = 'aggressive';

        // 协作战术检测
        const nearbyAllies = allBlobs.filter(b =>
            b !== this && !b.eliminated && b.totalMass > 80 &&
            Utils.getDistance(this, b) < 400
        );

        let targetX, targetY;
        if (nearbyAllies.length >= 2) {
            // 有队友，尝试包围 - 从不同角度接近猎物
            const allyIndex = nearbyAllies.findIndex(a => a === this) % 3;
            const angles = [0, Math.PI * 2 / 3, Math.PI * 4 / 3];
            const baseAngle = Math.atan2(prey.centerY - this.centerY, prey.centerX - this.centerX);
            const angle = baseAngle + angles[allyIndex];
            targetX = prey.centerX + Math.cos(angle) * 150;
            targetY = prey.centerY + Math.sin(angle) * 150;
        } else {
            // 单打，预判追击
            let preyVx = prey.cells[0] ? prey.cells[0].vx || 0 : 0;
            let preyVy = prey.cells[0] ? prey.cells[0].vy || 0 : 0;
            const dist = Utils.getDistance(this, prey);
            const predictionTime = Math.min(500, Math.max(100, dist / 5));
            targetX = prey.centerX + preyVx * predictionTime * 0.1;
            targetY = prey.centerY + preyVy * predictionTime * 0.1;
        }

        this.targetX = Math.max(50, Math.min(CONFIG.MAP_WIDTH - 50, targetX));
        this.targetY = Math.max(50, Math.min(CONFIG.MAP_HEIGHT - 50, targetY));
        this.stateTimer = 200;
    }

    // 狩猎所有可吃目标
    huntAll(allBlobs, foodGrid) {
        this.state = 'hunt';
        // 找最小可吃的猎物
        let target = null;
        let minDist = Infinity;
        for (const blob of allBlobs) {
            if (blob === this || blob.eliminated) continue;
            if (this.totalMass > blob.totalMass * 1.2) {
                const dist = Utils.getDistance(this, blob);
                if (dist < minDist) {
                    minDist = dist;
                    target = blob;
                }
            }
        }
        if (target) {
            this.targetX = target.centerX;
            this.targetY = target.centerY;
        } else {
            return this.findFood(foodGrid);
        }
        this.stateTimer = 500;
    }

    // 保守生存：躲避一切，专注吃食物
    carefulSurvival(allBlobs, foodGrid) {
        this.state = 'careful';
        // 优先躲避威胁
        const threat = this.findThreat(allBlobs);
        if (threat) {
            const angle = Math.atan2(this.centerY - threat.centerY, this.centerX - threat.centerX);
            // 向威胁反方向逃跑
            this.targetX = this.centerX + Math.cos(angle) * 500;
            this.targetY = this.centerY + Math.sin(angle) * 500;
            this.targetX = Math.max(50, Math.min(CONFIG.MAP_WIDTH - 50, this.targetX));
            this.targetY = Math.max(50, Math.min(CONFIG.MAP_HEIGHT - 50, this.targetY));
            this.stateTimer = 300;
            return;
        }
        // 寻找食物
        return this.findFood(foodGrid);
    }

    // 威胁检测 - 查找比自己大 20% 且距离 < 600px 的威胁
    findThreat(allBlobs) {
        let nearestThreat = null;
        let nearestDist = Infinity;

        for (const other of allBlobs) {
            if (other === this || other.eliminated) continue;

            // 威胁条件：比我大 20% 以上
            if (other.totalMass > this.totalMass * 1.2) {
                const dist = Utils.getDistance(this, other);
                if (dist < 600 && dist < nearestDist) {
                    nearestDist = dist;
                    nearestThreat = other;
                }
            }
        }

        return nearestThreat;
    }

    // 猎物检测 - 查找比自己小 20% 且距离 < 800px 的猎物
    findPrey(allBlobs) {
        let nearestPrey = null;
        let nearestDist = Infinity;

        for (const other of allBlobs) {
            if (other === this || other.eliminated) continue;

            // 猎物条件：比我小 20% 以上
            if (this.totalMass > other.totalMass * 1.2) {
                const dist = Utils.getDistance(this, other);
                if (dist < 800 && dist < nearestDist) {
                    nearestDist = dist;
                    nearestPrey = other;
                }
            }
        }

        return nearestPrey;
    }

    // 智能分裂评估 - 根据战场情况决定分裂策略
    evaluateSplitOpportunity(prey) {
        if (!prey) return 0;

        const massRatio = this.totalMass / prey.totalMass;
        const dist = Utils.getDistance(this, prey);

        // 太危险，不分裂
        if (massRatio < 1.2) return 0;

        // 距离近且质量优势明显，分裂多个
        if (dist < 300 && massRatio > 2) {
            return Math.min(CONFIG.MAX_CELLS - this.cells.length, 3);
        } else if (dist < 500 && massRatio > 1.5) {
            return Math.min(CONFIG.MAX_CELLS - this.cells.length, 2);
        }
        return 0;
    }

    // 逃跑行为 - 优先向地图边缘方向逃
    fleeFrom(threat) {
        const dist = Utils.getDistance(this, threat);

        // 计算逃离方向（远离威胁）
        const angle = Math.atan2(
            this.centerY - threat.centerY,
            this.centerX - threat.centerX
        );

        // 目标位置：沿逃离方向延伸至地图边缘
        let targetX = this.centerX + Math.cos(angle) * 800;
        let targetY = this.centerY + Math.sin(angle) * 800;

        // 确保目标在地图边界内
        targetX = Math.max(50, Math.min(CONFIG.MAP_WIDTH - 50, targetX));
        targetY = Math.max(50, Math.min(CONFIG.MAP_HEIGHT - 50, targetY));

        this.targetX = targetX;
        this.targetY = targetY;

        // 紧急逃跑条件：距离威胁 < 200px 且质量 >= 35，分裂加速逃跑
        if (dist < 200 && this.attackCooldown <= 0) {
            const canSplit = this.cells.some(c => c.mass >= 35);
            if (canSplit && this.cells.length < CONFIG.MAX_CELLS) {
                this.split(this.targetX, this.targetY);
                this.attackCooldown = 3000;
            }
        }
    }

    chasePrey(prey) {
        this.state = 'chase';
        // 获取猎物速度
        let preyVx = 0, preyVy = 0;
        if (prey.cells.length > 0) {
            preyVx = prey.cells[0].vx || 0;
            preyVy = prey.cells[0].vy || 0;
        }

        // 计算距离
        const dist = Utils.getDistance(this, prey);

        // 预判时间：距离越远预判越长（100-500ms）
        const predictionTime = Math.min(500, Math.max(100, dist / 5));

        // 预判位置 = 当前位置 + 速度 * 预判时间
        this.targetX = prey.centerX + preyVx * predictionTime * 0.1;
        this.targetY = prey.centerY + preyVy * predictionTime * 0.1;

        // 确保目标在地图内
        this.targetX = Math.max(50, Math.min(CONFIG.MAP_WIDTH - 50, this.targetX));
        this.targetY = Math.max(50, Math.min(CONFIG.MAP_HEIGHT - 50, this.targetY));

        this.stateTimer = 300;
    }

    // 寻找最近食物 - 范围 500px
    findNearestFood(foodGrid) {
        const nearbyFoods = foodGrid.getNearby(this.centerX, this.centerY, 500);
        let nearestFood = null;
        let nearestDist = Infinity;

        for (const food of nearbyFoods) {
            const dist = Utils.getDistance(this, food);
            if (dist < nearestDist) {
                nearestDist = dist;
                nearestFood = food;
            }
        }

        return nearestFood;
    }

    // 寻找食物（供 decideAction 使用）
    findFood(foodGrid) {
        const food = this.findNearestFood(foodGrid);
        if (food) {
            this.state = 'eat';
            this.moveToFood(food);
        } else {
            this.state = 'wander';
            this.wander();
        }
    }

    // 移动向食物
    moveToFood(food) {
        this.targetX = food.x;
        this.targetY = food.y;
    }

    // 随机游荡
    wander() {
        if (this.stateTimer <= 0) {
            // 随机选择地图上的一个点作为游荡目标
            this.targetX = Utils.randomRange(100, CONFIG.MAP_WIDTH - 100);
            this.targetY = Utils.randomRange(100, CONFIG.MAP_HEIGHT - 100);
            this.stateTimer = Utils.randomRange(2000, 4000);
        }
    }

    // 更新 AI 方法
    updateAI(dt, allBlobs, foodGrid) {
        this.aiUpdateTime -= dt;
        if (this.attackCooldown > 0) this.attackCooldown -= dt;
        if (this.stateTimer > 0) this.stateTimer -= dt;

        // 决策树更新
        if (this.aiUpdateTime <= 0) {
            this.decideAction(allBlobs, foodGrid);
            this.aiUpdateTime = this.aiUpdateInterval;
        }

        // 智能分裂逻辑 - 基于猎物评估
        if (this.attackCooldown <= 0) {
            const prey = this.findPrey(allBlobs);
            if (prey) {
                const splitCount = this.evaluateSplitOpportunity(prey);
                if (splitCount > 0) {
                    for (let i = 0; i < splitCount; i++) {
                        this.split(prey.centerX, prey.centerY);
                    }
                    this.attackCooldown = 2000;
                }
            }
        }

        // 平滑转向目标
        const dx = this.targetX - this.centerX;
        const dy = this.targetY - this.centerY;
        const dist = Math.hypot(dx, dy);

        if (dist > 10) {
            this.mouseX = this.centerX + (dx / dist) * Math.min(dist, 300);
            this.mouseY = this.centerY + (dy / dist) * Math.min(dist, 300);
        }
    }
}

// 游戏主类
class Game {
    constructor() {
        this.canvas = document.getElementById('game-canvas');
        this.ctx = this.canvas.getContext('2d');
        this.minimap = document.getElementById('minimap');
        this.minimapCtx = this.minimap.getContext('2d');

        this.resize();
        window.addEventListener('resize', () => this.resize());

        this.mouseX = window.innerWidth / 2;
        this.mouseY = window.innerHeight / 2;

        this.setupInputs();
        this.reset();
        this.lastTime = performance.now();
        this.gameRunning = false;
        this.lastFpsTime = 0;

        this.foodGrid = new SpatialGrid(150);

        // 游戏设置
        this.timedMode = false;
        this.timedDuration = CONFIG.DEFAULT_TIMED_DURATION;
        this.spawnInterval = CONFIG.DEFAULT_SPAWN_INTERVAL;
        this.botCount = CONFIG.DEFAULT_BOT_COUNT;
        this.teamMode = false;
        this.challengeMode = false;
        this.challengeTarget = 1000;

        this.skins = { ...SKINS };
        this.currentSkin = 'default';
        this.stats.maxMassEver = 0;

        this.timeLeft = this.timedDuration;
        this.enemySpawnTimer = 0;

        // 粒子系统
        this.particles = new ParticleSystem();
        this.lastPlayerCellCount = 0;

        // 网格脉动
        this.gridPulse = 0;

        // 暂停状态
        this.isPaused = false;

        // 声音系统
        this.sound = new SoundSystem();
        this.eatSoundCooldown = 0;

        // 统计和成就
        this.stats = {
            totalGames: 0,
            totalWins: 0,
            totalKills: 0,
            consecutiveWins: 0,
            currentGameKills: 0,
            currentGameFoodEaten: 0,
            timesEliminated: 0
        };
        this.achievements = { ...ACHIEVEMENTS };
        this.pendingAchievements = [];

        // 技能状态
        this.skills = {
            speed: { active: false, cooldown: 0, maxCooldown: 8000, duration: 0, maxDuration: 3000, icon: '⚡' },
            shield: { active: false, cooldown: 0, maxCooldown: 15000, duration: 0, maxDuration: 5000, icon: '🛡️' },
            teleport: { active: false, cooldown: 0, maxCooldown: 20000, icon: '✨' },
            charge: { active: false, cooldown: 0, maxCooldown: 30000, icon: '🔋' }
        };

        // 屏幕效果状态
        this.screenShake = { x: 0, y: 0, intensity: 0, duration: 0 };
        this.screenFlash = { alpha: 0, color: '#ff0000', duration: 0 };
        this.screenZoom = { scale: 1, targetScale: 1, duration: 0 };

        // 长按吐球状态
        this.isEjecting = false;
        this.ejectCooldown = 0;

        this.loop = this.loop.bind(this);
        requestAnimationFrame(this.loop);
    }

    resize() {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
        this.minimap.width = 150;
        this.minimap.height = 150;
    }

    setupInputs() {
        document.addEventListener('mousemove', (e) => {
            this.mouseX = e.clientX;
            this.mouseY = e.clientY;
        });

        document.addEventListener('mousedown', (e) => {
            if (!this.gameRunning) return;

            if (e.button === 0 && this.player) {
                // 左键：长按吐球
                this.isEjecting = true;
            } else if (e.button === 2 && this.player) {
                // 右键：分裂
                const viewX = this.player.centerX - this.canvas.width / 2;
                const viewY = this.player.centerY - this.canvas.height / 2;
                const targetX = viewX + e.clientX;
                const targetY = viewY + e.clientY;
                this.player.split(targetX, targetY);
            }
        });

        document.addEventListener('mouseup', (e) => {
            if (e.button === 0 && this.player) {
                this.isEjecting = false;
            }
            if (e.button === 2 && this.player) {
                e.preventDefault();
            }
        });

        document.addEventListener('contextmenu', (e) => e.preventDefault());

        // 模式切换
        document.querySelectorAll('input[name="game-mode"]').forEach(radio => {
            radio.addEventListener('change', () => this.updateModeSettings());
        });

        document.getElementById('start-btn').addEventListener('click', () => {
            this.sound.init();
            this.sound.resume();
            const name = document.getElementById('player-name').value.trim() || '玩家';
            const mode = document.querySelector('input[name="game-mode"]:checked').value;
            this.startGame(name, mode);
        });

        document.getElementById('restart-btn').addEventListener('click', () => {
            document.getElementById('game-over-menu').classList.add('hidden');
            document.getElementById('start-menu').classList.remove('hidden');
        });

        // ESC 暂停功能
        document.addEventListener('keydown', (e) => {
            if (!this.gameRunning || this.isPaused) return;
            switch (e.key.toLowerCase()) {
                case 'q':
                    this.activateSkill('speed');
                    break;
                case 'w':
                    this.activateSkill('shield');
                    break;
                case 'e':
                    this.activateSkill('teleport');
                    break;
                case 'r':
                    this.activateSkill('charge');
                    break;
                case 'escape':
                    if (this.isPaused) {
                        this.closePauseMenu();
                        this.closeRechargeWindow();
                    } else {
                        this.openPauseMenu();
                    }
                    break;
            }
        });

        // 充值窗口事件
        document.getElementById('recharge-close').addEventListener('click', () => {
            this.closeRechargeWindow();
        });

        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
                document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
                btn.classList.add('active');
                document.getElementById('recharge-' + btn.dataset.tab).classList.add('active');
            });
        });

        document.getElementById('recharge-confirm').addEventListener('click', () => {
            const input = document.getElementById('recharge-input');
            const amount = parseInt(input.value) || 10;
            this.addMass(amount);
        });

        document.querySelectorAll('.quick-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const amount = parseInt(btn.dataset.amount);
                this.addMass(amount);
            });
        });

        document.getElementById('recharge-pay-btn').addEventListener('click', () => {
            alert('付费功能正在开发中...');
        });

        document.getElementById('recharge-ad-btn').addEventListener('click', () => {
            alert('广告功能正在开发中...');
        });

        // 暂停菜单事件
        document.getElementById('resume-btn').addEventListener('click', () => {
            this.closePauseMenu();
        });

        document.getElementById('pause-recharge-btn').addEventListener('click', () => {
            this.closePauseMenu();
            this.openRechargeWindow();
        });

        document.getElementById('pause-restart-btn').addEventListener('click', () => {
            this.closePauseMenu();
            document.getElementById('game-over-menu').classList.add('hidden');
            document.getElementById('start-menu').classList.remove('hidden');
            document.getElementById('game-canvas').style.display = 'none';
            document.getElementById('game-ui').style.display = 'none';
            this.reset();
        });

        document.getElementById('main-menu-btn').addEventListener('click', () => {
            this.closePauseMenu();
            document.getElementById('game-over-menu').classList.add('hidden');
            document.getElementById('start-menu').classList.remove('hidden');
            document.getElementById('game-canvas').style.display = 'none';
            document.getElementById('game-ui').style.display = 'none';
            this.reset();
        });

        // 充值入口按钮事件
        document.getElementById('start-recharge-btn').addEventListener('click', () => {
            this.openRechargeWindow();
        });

        document.getElementById('end-recharge-btn').addEventListener('click', () => {
            this.openRechargeWindow();
        });

        // 音效开关
        document.getElementById('sound-toggle').addEventListener('click', () => {
            this.sound.init();
            const enabled = this.sound.toggle();
            document.getElementById('sound-toggle').textContent = enabled ? '🔊' : '🔇';
        });

        // 成就按钮事件
        document.getElementById('achievement-btn').addEventListener('click', () => {
            this.openAchievementWindow();
        });

        // 成就窗口关闭事件
        document.getElementById('achievement-close').addEventListener('click', () => {
            this.closeAchievementWindow();
        });

        // 皮肤按钮
        document.getElementById('skin-btn').addEventListener('click', () => {
            this.openSkinWindow();
        });

        document.getElementById('skin-close').addEventListener('click', () => {
            this.closeSkinWindow();
        });
    }

    updateModeSettings() {
        const mode = document.querySelector('input[name="game-mode"]:checked').value;
        const timedSettings = document.getElementById('timed-settings');
        const survivalSettings = document.getElementById('survival-settings');
        const teamSettings = document.getElementById('team-settings');
        const challengeSettings = document.getElementById('challenge-settings');

        timedSettings.classList.add('hidden');
        survivalSettings.classList.add('hidden');
        teamSettings.classList.add('hidden');
        challengeSettings.classList.add('hidden');

        if (mode === 'timed') {
            timedSettings.classList.remove('hidden');
        } else if (mode === 'survival') {
            survivalSettings.classList.remove('hidden');
        } else if (mode === 'team') {
            teamSettings.classList.remove('hidden');
        } else if (mode === 'challenge') {
            challengeSettings.classList.remove('hidden');
        }
    }

    reset() {
        this.foods = [];
        this.blobs = [];
        this.ejectedMasses = [];  // 存储吐出的质量球
        this.player = null;
        this.gameRunning = false;
        this.startTime = 0;
        this.timedMode = false;
        this.timeLeft = this.timedDuration;
        this.enemySpawnTimer = 0;

        for (let i = 0; i < CONFIG.DEFAULT_FOOD_COUNT; i++) {
            this.foods.push(new Food());
        }
    }

    startGame(playerName, mode) {
        this.reset();
        this.timedMode = mode === 'timed';

        // 读取设置
        if (this.timedMode) {
            this.timedDuration = parseInt(document.getElementById('timed-duration').value) || CONFIG.DEFAULT_TIMED_DURATION;
            this.spawnInterval = (parseInt(document.getElementById('spawn-interval').value) || 3) * 1000;
            this.botCount = CONFIG.DEFAULT_BOT_COUNT;
        } else if (mode === 'team') {
            this.teamMode = true;
            this.botCount = 5;
        } else if (mode === 'challenge') {
            this.challengeMode = true;
            this.challengeTarget = parseInt(document.getElementById('challenge-target').value) || 1000;
            this.timedDuration = 120;
            this.timedMode = true;
        } else {
            this.teamMode = false;
            this.challengeMode = false;
            this.botCount = parseInt(document.getElementById('bot-count').value) || CONFIG.DEFAULT_BOT_COUNT;
        }

        this.timeLeft = this.timedDuration;

        this.stats.currentGameKills = 0;
        this.stats.currentGameFoodEaten = 0;
        this.stats.timesEliminated = 0;

        const pos = Utils.randomPosition();
        this.player = new Blob(playerName, pos.x, pos.y, '#4a9eff', true);
        this.blobs.push(this.player);

        // Apply skin
        if (this.player) {
            const skin = this.skins[this.currentSkin];
            if (skin && skin.unlocked) {
                this.player.color = skin.color;
                this.player.skinGradient = skin.gradient || null;
            }
        }

        for (let i = 0; i < this.botCount; i++) {
            this.blobs.push(this.createBot());
        }

        document.getElementById('start-menu').classList.add('hidden');
        document.getElementById('game-canvas').style.display = 'block';
        document.getElementById('game-ui').style.display = 'block';

        // 更新 UI 显示
        const timerDisplay = document.getElementById('timer-display');
        if (this.timedMode) {
            timerDisplay.classList.remove('hidden');
            document.getElementById('time-left').textContent = this.timeLeft;
        } else {
            timerDisplay.classList.add('hidden');
        }

        this.gameRunning = true;
        this.stats.totalGames++;
        this.sound.init();
        this.sound.resume();
        this.startTime = Date.now();

        if (this.teamMode) {
            this.assignTeams();
        }
    }

    assignTeams() {
        this.teams = { red: [], blue: [] };

        // 玩家在红队
        if (this.player) {
            this.player.team = 'red';
            this.player.color = '#FF6B6B';
            this.teams.red.push(this.player);
        }

        // 分配 Bots
        const bots = this.blobs.filter(b => !b.isPlayer);
        const redCount = Math.ceil(bots.length / 2);
        const blueCount = bots.length - redCount;

        bots.slice(0, redCount).forEach(bot => {
            bot.team = 'red';
            bot.color = '#FF6B6B';
            this.teams.red.push(bot);
        });

        bots.slice(redCount).forEach(bot => {
            bot.team = 'blue';
            bot.color = '#4ECDC4';
            this.teams.blue.push(bot);
        });
    }

    createBot() {
        const name = CONFIG.BOT_NAMES[Math.floor(Math.random() * CONFIG.BOT_NAMES.length)];
        return new Bot(name + Math.floor(Math.random() * 100));
    }

    spawnEnemy() {
        if (!this.player || this.player.eliminated) return;

        const bot = this.createBot();
        const playerMass = this.player.totalMass;
        const botMass = Utils.randomRange(playerMass * 0.5, playerMass * 1.5);
        bot.cells[0].mass = Math.max(10, botMass);
        bot.updateMassProperties();
        this.blobs.push(bot);
    }

    checkWinCondition() {
        if (this.teamMode) {
            const redAlive = this.teams.red.filter(b => !b.eliminated).length;
            const blueAlive = this.teams.blue.filter(b => !b.eliminated).length;
            if (redAlive === 0) return 'blue';
            if (blueAlive === 0) return 'red';
            return null;
        }
        const activeBots = this.blobs.filter(b => !b.isPlayer && !b.eliminated);
        if (activeBots.length === 0 && this.blobs.length > 0) {
            return true;
        }
        return false;
    }

    gameOver(victory = false) {
        this.gameRunning = false;

        if (this.teamMode) {
            const winner = this.checkWinCondition();
            if (winner === 'red') {
                victory = true;
            }
        }

        // 更新最大质量记录
        if (this.player) {
            this.stats.maxMassEver = Math.max(this.stats.maxMassEver || 0, this.player.totalMass);
        }

        // 检测皮肤解锁
        this.checkSkinUnlocks();

        const rank = this.getRank();
        const survivalTime = ((Date.now() - this.startTime) / 1000).toFixed(1);

        const endReasonEl = document.getElementById('end-reason');
        if (victory) {
            if (this.challengeMode) {
                endReasonEl.textContent = '🎉 挑战成功！达到目标质量！';
            } else if (this.teamMode) {
                endReasonEl.textContent = '🎉 红队胜利！';
            } else {
                endReasonEl.textContent = '🎉 胜利！所有敌人已被消灭！';
            }
            endReasonEl.style.color = '#4ecdc4';
            this.sound.playVictorySound();
            this.stats.totalWins++;
            this.stats.consecutiveWins++;
            this.checkAchievements();
            this.showAchievementNotification();
        } else {
            if (this.challengeMode) {
                endReasonEl.textContent = '⏰ 时间结束，未达目标';
                endReasonEl.style.color = '#f7dc6f';
            } else {
                endReasonEl.textContent = '游戏结束';
                endReasonEl.style.color = '#ff6b6b';
            }
            this.stats.consecutiveWins = 0;
            this.stats.timesEliminated++;
        }
            this.sound.playGameOverSound();
            endReasonEl.textContent = '游戏结束';
            endReasonEl.style.color = '#ff6b6b';
            this.stats.consecutiveWins = 0;
            this.stats.timesEliminated++;
        }

        document.getElementById('final-rank').textContent = rank + ' / ' + (this.blobs.filter(b => !b.eliminated).length);
        document.getElementById('final-mass').textContent = Math.floor(this.player.totalMass);
        document.getElementById('survival-time').textContent = survivalTime + '秒';

        const defeatedEl = document.getElementById('enemies-defeated');
        if (this.player) {
            defeatedEl.classList.remove('hidden');
            document.getElementById('defeated-count').textContent = this.player.enemiesDefeated;
        } else {
            defeatedEl.classList.add('hidden');
        }

        document.getElementById('game-over-menu').classList.remove('hidden');
        document.getElementById('game-canvas').style.display = 'none';
        document.getElementById('game-ui').style.display = 'none';
    }

    getRank() {
        const sorted = [...this.blobs].filter(b => !b.eliminated).sort((a, b) => b.totalMass - a.totalMass);
        return sorted.indexOf(this.player) + 1;
    }

    triggerShake(intensity = 3, duration = 100) {
        this.screenShake.intensity = intensity;
        this.screenShake.duration = duration;
    }

    triggerFlash(color = '#ff0000', duration = 200) {
        this.screenFlash.color = color;
        this.screenFlash.alpha = 0.5;
        this.screenFlash.duration = duration;
    }

    triggerZoom(scale = 1.03, duration = 150) {
        this.screenZoom.targetScale = scale;
        this.screenZoom.duration = duration;
    }

    unlockAchievement(id) {
        if (this.achievements[id] && !this.achievements[id].unlocked) {
            this.achievements[id].unlocked = true;
            this.pendingAchievements.push(this.achievements[id]);
        }
    }

    checkAchievements() {
        const a = this.achievements;
        const s = this.stats;

        if (s.totalGames >= 1) this.unlockAchievement('firstGame');
        if (s.totalWins >= 1) this.unlockAchievement('firstWin');
        if (s.totalKills >= 1) this.unlockAchievement('firstKill');
        if (s.currentGameKills >= 10) this.unlockAchievement('kill10');
        if (s.currentGameFoodEaten >= 50) this.unlockAchievement('eat50');
        if (this.player && this.player.totalMass >= 500) this.unlockAchievement('mass500');
        if (this.player && this.player.totalMass >= 1000) this.unlockAchievement('mass1000');
        if (s.timesEliminated >= 10 && s.totalWins > 0) this.unlockAchievement('comeback');
        if (s.consecutiveWins >= 3) this.unlockAchievement('streak3');
    }

    checkSkinUnlocks() {
        for (const id in this.skins) {
            const skin = this.skins[id];
            if (skin.unlocked) continue;
            if (!skin.requirement) continue;

            const req = skin.requirement;
            let unlocked = false;

            switch (req.type) {
                case 'games':
                    unlocked = this.stats.totalGames >= req.count;
                    break;
                case 'wins':
                    unlocked = this.stats.totalWins >= req.count;
                    break;
                case 'maxMass':
                    unlocked = (this.stats.maxMassEver || 0) >= req.count;
                    break;
                case 'achievements':
                    const unlockedCount = Object.values(this.achievements).filter(a => a.unlocked).length;
                    unlocked = unlockedCount >= req.count;
                    break;
                case 'achievement':
                    unlocked = this.achievements[req.id] && this.achievements[req.id].unlocked;
                    break;
                case 'ad':
                case 'pay':
                    break;
            }

            if (unlocked) {
                skin.unlocked = true;
            }
        }
    }

    updateSkills(dt) {
        for (const skillId in this.skills) {
            const skill = this.skills[skillId];
            if (skill.cooldown > 0) {
                skill.cooldown -= dt;
            }
            if (skill.duration > 0) {
                skill.duration -= dt;
                if (skill.duration <= 0) {
                    skill.active = false;
                }
            }
        }
    }

    updateSkillBar() {
        for (const skillId in this.skills) {
            const skill = this.skills[skillId];
            const slot = document.querySelector(`.skill-slot[data-skill="${skillId}"]`);
            if (!slot) continue;

            slot.classList.toggle('active', skill.active);
            slot.classList.toggle('cooldown', skill.cooldown > 0);
            slot.classList.toggle('shield-active', skillId === 'shield' && skill.active);

            const cooldownEl = slot.querySelector('.skill-cooldown');
            if (skill.cooldown > 0) {
                cooldownEl.textContent = Math.ceil(skill.cooldown / 1000) + 's';
            } else {
                cooldownEl.textContent = '';
            }
        }
    }

    showAchievementNotification() {
        if (this.pendingAchievements.length === 0) return;

        const achievement = this.pendingAchievements.shift();
        const notification = document.getElementById('achievement-notification');
        notification.querySelector('.achievement-icon').textContent = achievement.icon;
        notification.querySelector('.achievement-name').textContent = '🏆 ' + achievement.name;
        notification.querySelector('.achievement-desc').textContent = achievement.desc;

        notification.classList.remove('hidden');

        setTimeout(() => {
            notification.classList.add('hidden');
            this.showAchievementNotification();
        }, 3000);
    }

    activateSkill(skillId) {
        const skill = this.skills[skillId];
        if (!skill || skill.cooldown > 0 || !this.player || this.player.eliminated) return false;

        switch (skillId) {
            case 'speed':
                skill.active = true;
                skill.duration = skill.maxDuration;
                skill.cooldown = skill.maxCooldown;
                return true;
            case 'shield':
                skill.active = true;
                skill.duration = skill.maxDuration;
                skill.cooldown = skill.maxCooldown;
                return true;
            case 'teleport':
                skill.cooldown = skill.maxCooldown;
                this.doTeleport();
                return true;
            case 'charge':
                skill.cooldown = skill.maxCooldown;
                this.doCharge();
                return true;
        }
        return false;
    }

    doTeleport() {
        if (!this.player) return;
        const distance = 200;
        const centerX = this.player.centerX;
        const centerY = this.player.centerY;
        const angle = Math.atan2(this.mouseY - window.innerHeight / 2, this.mouseX - window.innerWidth / 2);
        const newCenterX = centerX + Math.cos(angle) * distance;
        const newCenterY = centerY + Math.sin(angle) * distance;

        const offsetX = newCenterX - centerX;
        const offsetY = newCenterY - centerY;

        for (const cell of this.player.cells) {
            cell.x += offsetX;
            cell.y += offsetY;
            cell.x = Math.max(Utils.massToRadius(cell.mass), Math.min(CONFIG.MAP_WIDTH - Utils.massToRadius(cell.mass), cell.x));
            cell.y = Math.max(Utils.massToRadius(cell.mass), Math.min(CONFIG.MAP_HEIGHT - Utils.massToRadius(cell.mass), cell.y));
        }
        this.player.updateMassProperties();
    }

    doCharge() {
        if (!this.player) return;
        const addMass = 50;
        const massPerCell = addMass / this.player.cells.length;
        for (const cell of this.player.cells) {
            cell.mass += massPerCell;
        }
        this.player.updateMassProperties();
        if (this.player) {
            for (const cell of this.player.cells) {
                this.particles.emit(cell.x, cell.y, 8, '#4a9eff', 5, 8, 300);
            }
        }
    }

    openAchievementWindow() {
        const window = document.getElementById('achievement-window');
        const list = document.getElementById('achievement-list');
        list.innerHTML = '';

        for (const id in this.achievements) {
            const a = this.achievements[id];
            const item = document.createElement('div');
            item.className = 'achievement-item' + (a.unlocked ? '' : ' locked');
            item.innerHTML = `
                <span class="achievement-item-icon">${a.unlocked ? a.icon : '🔒'}</span>
                <div class="achievement-item-info">
                    <div class="achievement-item-name">${a.name}</div>
                    <div class="achievement-item-desc">${a.desc}</div>
                </div>
                <span class="achievement-item-status ${a.unlocked ? 'unlocked' : ''}">${a.unlocked ? '✅' : '⬜'}</span>
            `;
            list.appendChild(item);
        }

        window.classList.remove('hidden');
    }

    closeAchievementWindow() {
        document.getElementById('achievement-window').classList.add('hidden');
    }

    openRechargeWindow() {
        const window = document.getElementById('recharge-window');
        if (window) {
            window.classList.remove('hidden');
            this.updateRechargeMassDisplay();
        }
    }

    closeRechargeWindow() {
        const window = document.getElementById('recharge-window');
        if (window) {
            window.classList.add('hidden');
        }
    }

    openSkinWindow() {
        const window = document.getElementById('skin-window');
        const list = document.getElementById('skin-list');
        list.innerHTML = '';

        for (const id in this.skins) {
            const skin = this.skins[id];
            const item = document.createElement('div');
            item.className = 'skin-item' + (skin.unlocked ? '' : ' locked') + (this.currentSkin === id ? ' selected' : '');
            const bgStyle = skin.gradient ? 'linear-gradient(135deg, ' + skin.gradient[0] + ', ' + skin.gradient[1] + ')' : skin.color;
            item.innerHTML = `
                <div class="skin-item-color" style="background: ${bgStyle}"></div>
                <div class="skin-item-name">${skin.unlocked ? skin.name : '🔒 ' + skin.name}</div>
            `;
            if (skin.unlocked) {
                item.addEventListener('click', () => {
                    this.selectSkin(id);
                });
            }
            list.appendChild(item);
        }

        this.updateSkinPreview();
        window.classList.remove('hidden');
    }

    closeSkinWindow() {
        document.getElementById('skin-window').classList.add('hidden');
    }

    selectSkin(skinId) {
        if (this.skins[skinId] && this.skins[skinId].unlocked) {
            this.currentSkin = skinId;
            if (this.player) {
                const skin = this.skins[skinId];
                this.player.color = skin.color;
            }
            this.openSkinWindow();
        }
    }

    updateSkinPreview() {
        const preview = document.getElementById('skin-preview-ball');
        const skin = this.skins[this.currentSkin];
        if (skin) {
            if (skin.gradient) {
                preview.style.background = 'linear-gradient(135deg, ' + skin.gradient[0] + ', ' + skin.gradient[1] + ')';
            } else {
                preview.style.background = skin.color;
            }
        }
    }

    updateRechargeMassDisplay() {
        const massEl = document.getElementById('recharge-mass');
        if (massEl && this.player) {
            massEl.textContent = Math.floor(this.player.totalMass);
        }
    }

    addMass(amount) {
        if (!this.player || this.player.eliminated) return;
        for (const cell of this.player.cells) {
            cell.mass += amount;
        }
        this.player.updateMassProperties();
        this.updateRechargeMassDisplay();
    }

    openPauseMenu() {
        this.isPaused = true;
        const pauseMenu = document.getElementById('pause-menu');
        if (pauseMenu) {
            pauseMenu.classList.remove('hidden');
        }
    }

    closePauseMenu() {
        this.isPaused = false;
        const pauseMenu = document.getElementById('pause-menu');
        if (pauseMenu) {
            pauseMenu.classList.add('hidden');
        }
    }

    updateLeaderboard() {
        const now = performance.now();
        if (now - this.lastFpsTime < 500) return;
        this.lastFpsTime = now;

        const list = document.getElementById('leaderboard-list');
        if (this.teamMode) {
            let html = '<li style="background:#FF6B6B;">红队</li>';
            const redSorted = this.teams.red.filter(b => !b.eliminated).sort((a, b) => b.totalMass - a.totalMass);
            redSorted.forEach((blob, i) => {
                html += `<li style="${blob === this.player ? 'background:rgba(255,107,107,0.5);' : ''}">
                    <span>${i + 1}. ${blob.name}</span><span>${Math.floor(blob.totalMass)}</span></li>`;
            });
            html += '<li style="background:#4ECDC4;">蓝队</li>';
            const blueSorted = this.teams.blue.filter(b => !b.eliminated).sort((a, b) => b.totalMass - a.totalMass);
            blueSorted.forEach((blob, i) => {
                html += `<li style="${blob === this.player ? 'background:rgba(78,205,196,0.5);' : ''}">
                    <span>${i + 1}. ${blob.name}</span><span>${Math.floor(blob.totalMass)}</span></li>`;
            });
            list.innerHTML = html;
        } else {
            const sorted = [...this.blobs].filter(b => !b.eliminated).sort((a, b) => b.totalMass - a.totalMass).slice(0, 10);
            list.innerHTML = sorted.map((blob, i) => `
                <li style="${blob === this.player ? 'background: rgba(74, 158, 255, 0.5);' : ''}">
                    <span>${i + 1}. ${blob.name}</span>
                    <span>${Math.floor(blob.totalMass)}</span>
                </li>
            `).join('');
        }

        document.getElementById('mass').textContent = Math.floor(this.player.totalMass);
        document.getElementById('rank').textContent = this.getRank() + ' / ' + this.blobs.filter(b => !b.eliminated).length;
    }

    checkCollisions() {
        const eliminatedBots = [];

        for (const blob of this.blobs) {
            if (blob.eliminated) continue;

            for (const cell of blob.cells) {
                const radius = Utils.massToRadius(cell.mass);
                const nearbyFoods = this.foodGrid.getNearby(cell.x, cell.y, radius + 20);
                for (const food of nearbyFoods) {
                    const dist = Utils.getDistance(cell, food);
                    if (dist < radius + food.radius) {
                        cell.mass += food.mass * 0.5;
                        if (this.eatSoundCooldown <= 0) {
                            this.sound.playEatSound();
                            this.eatSoundCooldown = 100;
                        }
                        this.stats.currentGameFoodEaten++;
                        food.x = Utils.randomRange(0, CONFIG.MAP_WIDTH);
                        food.y = Utils.randomRange(0, CONFIG.MAP_HEIGHT);
                        food.radius = Utils.massToRadius(food.mass);
                    }
                }

                // 吃吐出的质量球
                for (let i = this.ejectedMasses.length - 1; i >= 0; i--) {
                    const ejected = this.ejectedMasses[i];
                    const ejectedRadius = Utils.massToRadius(ejected.mass);
                    const dist = Utils.getDistance(cell, ejected);

                    // 只要质量大于 10 就可以吃掉
                    if (cell.mass >= 10 && dist < radius + ejectedRadius) {
                        cell.mass += ejected.mass * 0.9;  // 获得 90% 的质量
                        this.ejectedMasses.splice(i, 1);
                    }
                }
            }

            // 玩家之间的碰撞
            for (const other of this.blobs) {
                if (other === blob || other.eliminated) continue;
                if (this.teamMode && blob.team && blob.team === other.team) continue;

                for (const cell of blob.cells) {
                    for (const otherCell of other.cells) {
                        const dist = Utils.getDistance(cell, otherCell);
                        const myRadius = Utils.massToRadius(cell.mass);

                        // 检查护盾
                        const isShielded = this.skills.shield.active;
                        if (cell.mass > otherCell.mass * 1.2 && dist < myRadius && !isShielded) {
                            cell.mass += otherCell.mass * 0.8;
                            otherCell.mass *= 0.2;

                            // 记录消灭数
                            if (otherCell.mass < 1 && !other.isPlayer) {
                                blob.enemiesDefeated++;
                                this.stats.currentGameKills++;
                                this.stats.totalKills++;
                                if (blob.isPlayer) {
                                    this.sound.playKillSound();
                                }
                                if (!blob.isPlayer) {
                                    eliminatedBots.push(other);
                                }
                            }
                        }
                    }
                }
            }
        }

        // 检查淘汰
        for (const blob of this.blobs) {
            if (blob.cells.length === 0 && !blob.eliminated) {
                blob.eliminated = true;
                if (!blob.isPlayer) {
                    // Bot 重生（生存模式下不重生如果被玩家吃掉）
                    const wasEatenByPlayer = eliminatedBots.includes(blob);
                    if (!this.timedMode && wasEatenByPlayer) {
                        continue; // 被玩家消灭的 Bot 不重生
                    }

                    const pos = Utils.randomPosition();
                    blob.cells.push({
                        x: pos.x,
                        y: pos.y,
                        mass: CONFIG.INITIAL_MASS,
                        vx: 0,
                        vy: 0,
                        mergeCooldown: 0
                    });
                    blob.eliminated = false;
                    blob.updateMassProperties();
                }
            }
        }

        if (this.player && this.player.eliminated) {
            this.sound.playDeathSound();
            this.triggerFlash('#ff0000', 200);
            this.gameOver(false);
        }
    }

    update() {
        const now = performance.now();
        const dt = Math.min(now - this.lastTime, 100);
        this.lastTime = now;

        if (!this.gameRunning) return;

        if (this.isPaused) return;

        // 重建食物网格供 AI 使用
        this.foodGrid.clear();
        for (const food of this.foods) {
            this.foodGrid.add(food, food.x, food.y);
        }

        // 计时模式逻辑
        if (this.timedMode) {
            // 挑战模式目标检测
            if (this.challengeMode && this.player && !this.player.eliminated) {
                if (this.player.totalMass >= this.challengeTarget) {
                    this.gameOver(true);
                    return;
                }
            }

            this.timeLeft -= dt / 1000;
            if (this.timeLeft <= 0) {
                this.timeLeft = 0;
                this.gameOver(false);
                return;
            }
            document.getElementById('time-left').textContent = Math.ceil(this.timeLeft);

            // 生成敌人
            this.enemySpawnTimer += dt;
            if (this.enemySpawnTimer >= this.spawnInterval) {
                this.enemySpawnTimer = 0;
                this.spawnEnemy();
            }
        } else {
            // 生存模式：检查胜利条件
            if (this.checkWinCondition()) {
                this.gameOver(true);
                return;
            }
        }

        for (const blob of this.blobs) {
            if (blob.isPlayer) {
                blob.update(dt, this.mouseX, this.mouseY);
            } else if (blob instanceof Bot) {
                blob.updateAI(dt, this.blobs, this.foodGrid);
                blob.update(dt, blob.mouseX, blob.mouseY);
            } else {
                blob.update(dt, 0, 0);
            }
        }

        // 处理 Bot 的 pendingEject
        if (this.player && !this.player.eliminated) {
            for (const blob of this.blobs) {
                if (blob instanceof Bot && blob.pendingEject) {
                    this.ejectedMasses.push(blob.pendingEject);
                    blob.pendingEject = null;
                }
            }
        }

        // 更新吐出的质量球
        for (let i = this.ejectedMasses.length - 1; i >= 0; i--) {
            const ejected = this.ejectedMasses[i];

            // 更新位置和寿命
            ejected.x += ejected.vx;
            ejected.y += ejected.vy;
            ejected.lifetime -= dt;

            // 边界限制
            ejected.x = Math.max(0, Math.min(CONFIG.MAP_WIDTH, ejected.x));
            ejected.y = Math.max(0, Math.min(CONFIG.MAP_HEIGHT, ejected.y));

            // 速度衰减
            ejected.vx *= 0.9;
            ejected.vy *= 0.9;

            // 寿命结束或时间到了就移除
            if (ejected.lifetime <= 0 || ejected.mass < 0.1) {
                this.ejectedMasses.splice(i, 1);
            }
        }

        this.checkCollisions();

        // 更新粒子系统
        this.particles.update(dt);
        if (this.eatSoundCooldown > 0) this.eatSoundCooldown -= dt;
        this.updateSkills(dt);
        this.updateSkillBar();

        // 长按吐球
        if (this.isEjecting && this.player && !this.player.eliminated) {
            this.ejectCooldown -= dt;
            if (this.ejectCooldown <= 0) {
                const viewX = this.player.centerX - this.canvas.width / 2;
                const viewY = this.player.centerY - this.canvas.height / 2;
                const targetX = viewX + this.mouseX;
                const targetY = viewY + this.mouseY;
                const ejected = this.player.eject(targetX, targetY);
                if (ejected.length > 0) {
                    this.ejectedMasses.push(...ejected);
                    this.sound.playEjectSound();
                    this.ejectCooldown = 200;
                }
            }
        }

        // 更新网格脉动
        this.gridPulse = (this.gridPulse + dt / 4000) % 1;

        // 屏幕震动
        if (this.screenShake.duration > 0) {
            this.screenShake.duration -= dt;
            this.screenShake.x = (Math.random() - 0.5) * this.screenShake.intensity * 2;
            this.screenShake.y = (Math.random() - 0.5) * this.screenShake.intensity * 2;
        } else {
            this.screenShake.x = 0;
            this.screenShake.y = 0;
        }

        // 屏幕闪烁
        if (this.screenFlash.duration > 0) {
            this.screenFlash.duration -= dt;
            this.screenFlash.alpha = (this.screenFlash.duration / 200) * 0.5;
        } else {
            this.screenFlash.alpha = 0;
        }

        // 屏幕缩放
        if (this.screenZoom.duration > 0) {
            this.screenZoom.duration -= dt;
            this.screenZoom.scale = this.screenZoom.targetScale;
        } else {
            this.screenZoom.scale = 1;
        }

        // 检测玩家分裂事件
        if (this.player && this.player.cells.length > this.lastPlayerCellCount) {
            for (let i = this.lastPlayerCellCount; i < this.player.cells.length; i++) {
                const cell = this.player.cells[i];
                this.particles.emit(cell.x, cell.y, 10, this.player.color, 8, 6, 300);
            }
            this.triggerShake(3, 100);
            this.triggerZoom(1.03, 150);
            this.sound.playSplitSound();
            const newCells = this.player.cells.length - this.lastPlayerCellCount;
            if (newCells >= 4) {
                this.unlockAchievement('split4');
            }
        }
        this.lastPlayerCellCount = this.player ? this.player.cells.length : 0;

        if (this.player && !this.player.eliminated) {
            this.updateLeaderboard();
        }
    }

    draw() {
        // 保存上下文状态
        this.ctx.save();

        // 应用屏幕震动
        if (this.screenShake.x !== 0 || this.screenShake.y !== 0) {
            this.ctx.translate(this.screenShake.x, this.screenShake.y);
        }

        // 应用屏幕缩放（以画布中心为原点）
        if (this.screenZoom.scale !== 1) {
            const centerX = this.canvas.width / 2;
            const centerY = this.canvas.height / 2;
            this.ctx.translate(centerX, centerY);
            this.ctx.scale(this.screenZoom.scale, this.screenZoom.scale);
            this.ctx.translate(-centerX, -centerY);
        }

        this.ctx.fillStyle = '#1a1a2e';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

        // 即使玩家被淘汰也应用屏幕效果并恢复上下文
        if (!this.player || this.player.eliminated) {
            this.ctx.restore();
            // 屏幕边缘闪烁（玩家淘汰时也显示）
            if (this.screenFlash.alpha > 0) {
                const flashWidth = 50;
                this.ctx.fillStyle = this.screenFlash.color;
                this.ctx.globalAlpha = this.screenFlash.alpha;
                this.ctx.fillRect(0, 0, this.canvas.width, flashWidth);
                this.ctx.fillRect(0, this.canvas.height - flashWidth, this.canvas.width, flashWidth);
                this.ctx.fillRect(0, 0, flashWidth, this.canvas.height);
                this.ctx.fillRect(this.canvas.width - flashWidth, 0, flashWidth, this.canvas.height);
                this.ctx.globalAlpha = 1;
            }
            return;
        }

        const viewX = this.player.centerX - this.canvas.width / 2;
        const viewY = this.player.centerY - this.canvas.height / 2;

        this.drawGrid(viewX, viewY);

        for (const food of this.foods) {
            food.updateInView(viewX, viewY, this.canvas.width, this.canvas.height);
        }

        for (const food of this.foods) {
            if (food.visible) {
                food.redraw(this.ctx, viewX, viewY);
            }
        }

        // 绘制吐出的质量球
        for (const ejected of this.ejectedMasses) {
            const screenX = ejected.x - viewX;
            const screenY = ejected.y - viewY;
            const radius = Utils.massToRadius(ejected.mass);

            // 只在视野内绘制
            if (screenX >= -50 || screenX <= this.canvas.width + 50 ||
                screenY >= -50 || screenY <= this.canvas.height + 50) {
                this.ctx.beginPath();
                this.ctx.arc(screenX, screenY, radius, 0, Math.PI * 2);
                this.ctx.fillStyle = ejected.color;
                this.ctx.fill();
                this.ctx.strokeStyle = 'rgba(0,0,0,0.3)';
                this.ctx.lineWidth = 2;
                this.ctx.stroke();
            }
        }

        for (const blob of this.blobs) {
            if (!blob.eliminated && blob.isInView(viewX, viewY, this.canvas.width, this.canvas.height)) {
                blob.draw(this.ctx, viewX, viewY);
            }
        }

        // 绘制粒子效果
        this.particles.draw(this.ctx, viewX, viewY);

        // 护盾效果
        if (this.skills.shield.active && this.player && !this.player.eliminated) {
            for (const cell of this.player.cells) {
                const screenX = cell.x - viewX;
                const screenY = cell.y - viewY;
                const radius = Utils.massToRadius(cell.mass);

                this.ctx.beginPath();
                this.ctx.arc(screenX, screenY, radius + 8, 0, Math.PI * 2);
                this.ctx.strokeStyle = 'rgba(78, 205, 196, 0.6)';
                this.ctx.lineWidth = 4;
                this.ctx.stroke();
            }
        }

        // 加速效果
        if (this.skills.speed.active && this.player && !this.player.eliminated) {
            for (const cell of this.player.cells) {
                const screenX = cell.x - viewX;
                const screenY = cell.y - viewY;
                const radius = Utils.massToRadius(cell.mass);

                for (let i = 0; i < 3; i++) {
                    const angle = Math.random() * Math.PI * 2;
                    const dist = radius + 5 + Math.random() * 10;
                    const sparkX = screenX + Math.cos(angle) * dist;
                    const sparkY = screenY + Math.sin(angle) * dist;

                    this.ctx.beginPath();
                    this.ctx.arc(sparkX, sparkY, 2, 0, Math.PI * 2);
                    this.ctx.fillStyle = 'rgba(255, 255, 100, ' + (0.5 + Math.random() * 0.5) + ')';
                    this.ctx.fill();
                }
            }
        }

        this.drawMinimap(viewX, viewY);

        // 恢复上下文
        this.ctx.restore();

        // 屏幕边缘闪烁（在 canvas 上单独绘制，不受 ctx.restore 影响）
        if (this.screenFlash.alpha > 0) {
            const flashWidth = 50;
            this.ctx.fillStyle = this.screenFlash.color;
            this.ctx.globalAlpha = this.screenFlash.alpha;
            // 上
            this.ctx.fillRect(0, 0, this.canvas.width, flashWidth);
            // 下
            this.ctx.fillRect(0, this.canvas.height - flashWidth, this.canvas.width, flashWidth);
            // 左
            this.ctx.fillRect(0, 0, flashWidth, this.canvas.height);
            // 右
            this.ctx.fillRect(this.canvas.width - flashWidth, 0, flashWidth, this.canvas.height);
            this.ctx.globalAlpha = 1;
        }
    }

    drawGrid(viewX, viewY) {
        // 基于脉动周期的透明度
        const pulseAlpha = 0.06 + Math.sin(this.gridPulse * Math.PI * 2) * 0.02;
        this.ctx.strokeStyle = `rgba(255, 255, 255, ${pulseAlpha})`;
        this.ctx.lineWidth = 1;

        const gridSize = 100;
        const startX = Math.floor(viewX / gridSize) * gridSize;
        const startY = Math.floor(viewY / gridSize) * gridSize;

        for (let x = startX; x < viewX + this.canvas.width; x += gridSize) {
            this.ctx.beginPath();
            this.ctx.moveTo(x - viewX, 0);
            this.ctx.lineTo(x - viewX, this.canvas.height);
            this.ctx.stroke();
        }

        for (let y = startY; y < viewY + this.canvas.height; y += gridSize) {
            this.ctx.beginPath();
            this.ctx.moveTo(0, y - viewY);
            this.ctx.lineTo(this.canvas.width, y - viewY);
            this.ctx.stroke();
        }

        // 边界发光效果
        this.ctx.save();
        this.ctx.shadowColor = '#ff3333';
        this.ctx.shadowBlur = 25;
        this.ctx.strokeStyle = 'rgba(255, 80, 80, 0.9)';
        this.ctx.lineWidth = 3;
        this.ctx.strokeRect(-viewX, -viewY, CONFIG.MAP_WIDTH, CONFIG.MAP_HEIGHT);
        this.ctx.restore();

        // 渐变光晕边框
        const borderWidth = 40;
        const gradientSize = borderWidth;

        // 上边渐变
        let gradient = this.ctx.createLinearGradient(-viewX, -viewY, -viewX, -viewY + gradientSize);
        gradient.addColorStop(0, 'rgba(255, 80, 80, 0.4)');
        gradient.addColorStop(1, 'transparent');
        this.ctx.fillStyle = gradient;
        this.ctx.fillRect(-viewX, -viewY, CONFIG.MAP_WIDTH, gradientSize);

        // 下边渐变
        gradient = this.ctx.createLinearGradient(-viewX, -viewY + CONFIG.MAP_HEIGHT, -viewX, -viewY + CONFIG.MAP_HEIGHT - gradientSize);
        gradient.addColorStop(0, 'rgba(255, 80, 80, 0.4)');
        gradient.addColorStop(1, 'transparent');
        this.ctx.fillStyle = gradient;
        this.ctx.fillRect(-viewX, -viewY + CONFIG.MAP_HEIGHT - gradientSize, CONFIG.MAP_WIDTH, gradientSize);

        // 左边渐变
        gradient = this.ctx.createLinearGradient(-viewX, -viewY, -viewX + gradientSize, -viewY);
        gradient.addColorStop(0, 'rgba(255, 80, 80, 0.4)');
        gradient.addColorStop(1, 'transparent');
        this.ctx.fillStyle = gradient;
        this.ctx.fillRect(-viewX, -viewY, gradientSize, CONFIG.MAP_HEIGHT);

        // 右边渐变
        gradient = this.ctx.createLinearGradient(-viewX + CONFIG.MAP_WIDTH, -viewY, -viewX + CONFIG.MAP_WIDTH - gradientSize, -viewY);
        gradient.addColorStop(0, 'rgba(255, 80, 80, 0.4)');
        gradient.addColorStop(1, 'transparent');
        this.ctx.fillStyle = gradient;
        this.ctx.fillRect(-viewX + CONFIG.MAP_WIDTH - gradientSize, -viewY, gradientSize, CONFIG.MAP_HEIGHT);
    }

    drawMinimap(viewX, viewY) {
        this.minimapCtx.fillStyle = '#1a1a2e';
        this.minimapCtx.fillRect(0, 0, this.minimap.width, this.minimap.height);

        const scaleX = this.minimap.width / CONFIG.MAP_WIDTH;
        const scaleY = this.minimap.height / CONFIG.MAP_HEIGHT;

        if (this.player && !this.player.eliminated) {
            this.minimapCtx.fillStyle = '#4a9eff';
            this.minimapCtx.beginPath();
            this.minimapCtx.arc(this.player.centerX * scaleX, this.player.centerY * scaleY, 4, 0, Math.PI * 2);
            this.minimapCtx.fill();
        }

        for (const blob of this.blobs) {
            if (blob === this.player || blob.eliminated) continue;
            this.minimapCtx.fillStyle = 'rgba(255, 100, 100, 0.7)';
            this.minimapCtx.beginPath();
            this.minimapCtx.arc(blob.centerX * scaleX, blob.centerY * scaleY, 3, 0, Math.PI * 2);
            this.minimapCtx.fill();
        }

        this.minimapCtx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
        this.minimapCtx.lineWidth = 1;
        this.minimapCtx.strokeRect(
            Math.max(0, viewX * scaleX),
            Math.max(0, viewY * scaleY),
            Math.min(this.minimap.width, this.canvas.width * scaleX),
            Math.min(this.minimap.height, this.canvas.height * scaleY)
        );
    }

    loop() {
        this.update();
        this.draw();
        requestAnimationFrame(this.loop);
    }
}

// 启动游戏
window.onload = () => {
    const game = new Game();
    game.updateModeSettings();
};
