export const WORLD_WIDTH = 960;
export const WORLD_HEIGHT = 540;
export const WAVE_DURATIONS = [20, 25, 30, 35, 40, 45, 50, 55, 60, 60] as const;
const MEDKIT_RADIUS = 23;
const MEDKIT_HEAL = 24;

export type Branch = 'mechanical' | 'biological' | 'void';
export type Phase = 'battle' | 'intermission' | 'draft' | 'evolution' | 'dead' | 'victory';
type EnemyKind = 'beetle' | 'charger' | 'moth' | 'boss';

interface Point { x: number; y: number }

interface Telegraph extends Point {
  shape: 'circle' | 'line' | 'cone';
  angle?: number;
  length?: number;
  width?: number;
  radius?: number;
  time: number;
  duration: number;
}

export interface Enemy extends Point {
  id: number;
  radius: number;
  hp: number;
  maxHp: number;
  damageScale: number;
  kind: EnemyKind;
  telegraph?: Telegraph;
  attack: number;
  recovery: number;
  charge?: { angle: number; remaining: number };
  attackCount: number;
  meleeHits: number;
  mark: number;
}

export interface Effect extends Point {
  kind: 'slash' | 'shot' | 'shield' | 'rift' | 'hit' | 'enemy-shot' | 'heal';
  x2?: number;
  y2?: number;
  radius?: number;
  ttl: number;
}

interface Skill {
  id: string;
  title: string;
  description: string;
  maxRank: number;
  branch?: Branch;
  prerequisite?: string;
}

const SKILLS: Skill[] = [
  { id: 'damage', title: '淬刃', description: '基础短剑伤害 +4。', maxRank: 5 },
  { id: 'reach', title: '剑锋延展', description: '基础短剑攻击范围 +10。', maxRank: 5 },
  { id: 'tempo', title: '熟练剑术', description: '基本攻击频率 +14%。', maxRank: 5 },
  { id: 'life', title: '厚实内衬', description: '生命上限和当前生命 +18。', maxRank: 5 },
  { id: 'speed', title: '轻量甲片', description: '移动速度 +14。', maxRank: 5 },
  { id: 'pierce', title: '穿甲弹', description: '臂炮每级可额外穿透一名敌人。', maxRank: 2, branch: 'mechanical' },
  { id: 'lock', title: '弱点锁定', description: '连续两次命中同一目标后，下一发伤害翻倍。', maxRank: 1, branch: 'mechanical', prerequisite: 'pierce' },
  { id: 'cooling', title: '冷却导管', description: '每级提高臂炮散热速度。', maxRank: 2, branch: 'mechanical' },
  { id: 'scatter', title: '散射弹', description: '低热量时射击，额外命中目标附近的敌人。', maxRank: 1, branch: 'mechanical', prerequisite: 'cooling' },
  { id: 'carapace', title: '硬壳', description: '每级提高活体甲壳激活时的减伤。', maxRank: 2, branch: 'biological' },
  { id: 'thorns', title: '棘壳', description: '每次激活甲壳时震退并伤害周围敌人。', maxRank: 1, branch: 'biological', prerequisite: 'carapace' },
  { id: 'regrow', title: '愈合组织', description: '自动消耗再生储备恢复生命，等级越高治疗越多。', maxRank: 2, branch: 'biological' },
  { id: 'drain', title: '汲取斩', description: '连续短剑命中获得再生储备。', maxRank: 1, branch: 'biological', prerequisite: 'regrow' },
  { id: 'gravity', title: '引力井', description: '裂隙会拉动区域内的普通敌人，等级越高牵引越强。', maxRank: 2, branch: 'void' },
  { id: 'linger', title: '滞留', description: '离开裂隙的敌人短暂减速。', maxRank: 1, branch: 'void', prerequisite: 'gravity' },
  { id: 'mark', title: '虚空印记', description: '裂隙伤害叠印，叠满自动爆炸，等级越高爆发越强。', maxRank: 2, branch: 'void' },
  { id: 'aftershock', title: '余震', description: '印记爆炸会给附近敌人附加一层印记。', maxRank: 1, branch: 'void', prerequisite: 'mark' },
];

interface Projectile extends Effect {
  vx: number;
  vy: number;
  damage: number;
}

export interface Run {
  phase: Phase;
  player: Point & { hp: number; maxHp: number; facing: number };
  enemies: Enemy[];
  medkits: (Point & { id: number })[];
  effects: Effect[];
  elapsed: number;
  wave: number;
  waveRemaining: number;
  kills: number;
  xp: number;
  xpGoal: number;
  level: number;
  points: number;
  evolution?: Branch;
  draft: Skill[];
  events: string[];
  ranks: Record<string, number>;
  rng: number;
  nextId: number;
  strike: number;
  hurt: number;
  spawnClock: number;
  spawnIndex: number;
  heat: number;
  jammed: boolean;
  branchCooldown: number;
  shieldTime: number;
  reserves: number;
  healTicks: number;
  healTimer: number;
  attackTarget: number;
  attackStreak: number;
  zone?: Point & { life: number; tick: number };
  slowed: Map<number, number>;
  projectiles: Projectile[];
}

const ENEMY_STATS = {
  beetle: { radius: 15, hp: 16, speed: 74, xp: 3 },
  charger: { radius: 18, hp: 28, speed: 92, xp: 5 },
  moth: { radius: 14, hp: 18, speed: 88, xp: 5 },
  boss: { radius: 34, hp: 170, speed: 83, xp: 14 },
};

const WAVES: { initial: EnemyKind[]; reinforcements: EnemyKind[]; interval: number; cap: number }[] = [
  { initial: ['beetle', 'beetle'], reinforcements: ['beetle', 'beetle', 'beetle'], interval: 3.1, cap: 8 },
  { initial: ['beetle', 'beetle', 'charger'], reinforcements: ['beetle', 'moth', 'beetle', 'charger'], interval: 2.85, cap: 9 },
  { initial: ['boss'], reinforcements: ['beetle', 'beetle', 'moth'], interval: 4, cap: 7 },
  { initial: ['beetle', 'beetle', 'charger', 'moth'], reinforcements: ['beetle', 'charger', 'beetle', 'moth'], interval: 2.45, cap: 11 },
  { initial: ['beetle', 'beetle', 'charger', 'moth'], reinforcements: ['beetle', 'moth', 'charger', 'moth'], interval: 2.2, cap: 12 },
  { initial: ['beetle', 'beetle', 'charger', 'charger', 'moth'], reinforcements: ['charger', 'beetle', 'charger', 'moth'], interval: 2, cap: 13 },
  { initial: ['beetle', 'charger', 'charger', 'moth', 'moth'], reinforcements: ['moth', 'charger', 'moth', 'beetle'], interval: 1.8, cap: 14 },
  { initial: ['beetle', 'beetle', 'charger', 'charger', 'moth', 'moth'], reinforcements: ['charger', 'moth', 'charger', 'beetle'], interval: 1.65, cap: 15 },
  { initial: ['beetle', 'charger', 'charger', 'moth', 'moth', 'moth'], reinforcements: ['moth', 'charger', 'moth', 'charger', 'beetle'], interval: 1.5, cap: 16 },
  { initial: ['beetle', 'charger', 'charger', 'charger', 'moth', 'moth', 'moth'], reinforcements: ['charger', 'moth', 'charger', 'moth'], interval: 1.35, cap: 17 },
];

const BRANCH_LABELS: Record<Branch, string> = {
  mechanical: '机械',
  biological: '生物',
  void: '虚空',
};

function random(run: Run): number {
  let value = run.rng | 0;
  value ^= value << 13;
  value ^= value >>> 17;
  value ^= value << 5;
  run.rng = value >>> 0;
  return run.rng / 4294967296;
}

const rank = (run: Run, skill: string): number => run.ranks[skill] ?? 0;
const clamp = (n: number, min: number, max: number): number => Math.min(max, Math.max(min, n));
const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);
const angleTo = (a: Point, b: Point): number => Math.atan2(b.y - a.y, b.x - a.x);

function notify(run: Run, message: string): void {
  run.events.push(message);
  if (run.events.length > 8) run.events.shift();
}

function spawn(run: Run, kind: EnemyKind, spot: Point): void {
  const { radius, hp } = ENEMY_STATS[kind];
  const strength = kind === 'boss' ? 0 : run.wave - 1;
  const maxHp = Math.round(hp * (1 + strength * 0.08));
  run.enemies.push({
    id: run.nextId++, kind, x: spot.x, y: spot.y, radius, hp: maxHp, maxHp, damageScale: 1 + strength * 0.05,
    attack: 0.5 + random(run) * 0.8, recovery: 0, attackCount: 0, meleeHits: 0, mark: 0,
  });
}

function edgeSpawn(angle: number, radiusX: number, radiusY: number): Point {
  return { x: WORLD_WIDTH / 2 + radiusX * Math.cos(angle), y: WORLD_HEIGHT / 2 + radiusY * Math.sin(angle) };
}

function startWave(run: Run, wave: number): void {
  run.wave = wave;
  run.waveRemaining = WAVE_DURATIONS[wave - 1];
  run.spawnClock = WAVES[wave - 1].interval;
  run.spawnIndex = 0;
  const kinds = WAVES[wave - 1].initial;
  kinds.forEach((kind, index) => {
    const angle = (index / kinds.length) * Math.PI * 2 + 0.14;
    const spot = edgeSpawn(angle, 390, 190);
    spawn(run, kind, distance(spot, run.player) < 95 ? edgeSpawn(angle + Math.PI / 3, 390, 190) : spot);
  });
  if (wave === 3) notify(run, '锈钟守卫出现');
}

function spawnReinforcement(run: Run, dt: number): void {
  if (run.waveRemaining <= 0) return;
  run.spawnClock -= dt;
  if (run.spawnClock > 0) return;
  const wave = WAVES[run.wave - 1];
  if (run.enemies.length >= wave.cap) {
    run.spawnClock = 0.45;
    return;
  }
  const progress = 1 - run.waveRemaining / WAVE_DURATIONS[run.wave - 1];
  run.spawnClock += wave.interval * (1 - 0.4 * progress);
  const kind = wave.reinforcements[run.spawnIndex % wave.reinforcements.length];
  run.spawnIndex++;
  const angle = random(run) * Math.PI * 2;
  for (let i = 0; i < 8; i++) {
    const spot = edgeSpawn(angle + i * Math.PI / 4, 410, 199);
    if (distance(spot, run.player) < 160 || run.enemies.some((enemy) => distance(enemy, spot) < 42)) continue;
    spawn(run, kind, spot);
    return;
  }
}

export function createRun(seed = Date.now()): Run {
  const run: Run = {
    phase: 'battle', player: { x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2, hp: 120, maxHp: 120, facing: 0 },
    enemies: [], medkits: [], effects: [], elapsed: 0, wave: 1, waveRemaining: WAVE_DURATIONS[0], kills: 0, xp: 0, xpGoal: 6, level: 1, points: 0,
    draft: [], events: [], ranks: {}, rng: (seed >>> 0) || 0x6d2b79f5, nextId: 1,
    strike: 0, hurt: 0, spawnClock: 0, spawnIndex: 0, heat: 0, jammed: false, branchCooldown: 0, shieldTime: 0,
    reserves: 0, healTicks: 0, healTimer: 0, attackTarget: 0, attackStreak: 0, slowed: new Map(), projectiles: [],
  };
  startWave(run, 1);
  return run;
}

export function openDraft(run: Run): void {
  if (run.phase !== 'intermission' || run.points <= 0) return;
  const available = SKILLS.filter((skill) =>
    (!skill.branch || skill.branch === run.evolution)
    && rank(run, skill.id) < skill.maxRank
    && (!skill.prerequisite || rank(run, skill.prerequisite) > 0),
  );
  if (available.length < 3) {
    notify(run, '可用技能不足三项，技能点已保留');
    return;
  }
  const general = available.filter((skill) => !skill.branch);
  const special = available.filter((skill) => skill.branch);
  const draft: Skill[] = [];
  for (let position = 0; position < 3; position++) {
    const specialFirst = Boolean(run.evolution) && random(run) < 0.5;
    const preferred = specialFirst ? special : general;
    const fallback = specialFirst ? general : special;
    const pool = preferred.length ? preferred : fallback;
    draft.push(pool.splice(Math.floor(random(run) * pool.length), 1)[0]);
  }
  run.draft = draft;
  run.phase = 'draft';
}

export function chooseSkill(run: Run, index: number): void {
  const skill = run.draft[index];
  if (run.phase !== 'draft' || run.points <= 0 || !skill) return;
  run.ranks[skill.id] = rank(run, skill.id) + 1;
  if (skill.id === 'life') {
    run.player.maxHp += 18;
    run.player.hp += 18;
  }
  run.points--;
  run.draft = [];
  run.phase = 'intermission';
  notify(run, `获得 ${skill.title}`);
}

export function chooseEvolution(run: Run, branch: Branch): void {
  if (run.phase !== 'evolution' || run.evolution || !Object.hasOwn(BRANCH_LABELS, branch)) return;
  run.evolution = branch;
  run.phase = 'intermission';
  run.player.hp = Math.min(run.player.maxHp, run.player.hp + 42);
  notify(run, `已选择${BRANCH_LABELS[branch]}进化`);
}

export function nextWave(run: Run): void {
  if (run.phase !== 'intermission' || run.wave >= WAVES.length) return;
  run.phase = 'battle';
  startWave(run, run.wave + 1);
}

function damageEnemy(run: Run, enemy: Enemy, amount: number): void {
  if (enemy.hp <= 0) return;
  enemy.hp = Math.max(0, enemy.hp - amount);
  run.effects.push({ kind: 'hit', x: enemy.x, y: enemy.y, radius: enemy.radius, ttl: 0.12 });
}

function damagePlayer(run: Run, amount: number): void {
  if (run.hurt > 0) return;
  if (run.evolution === 'biological' && run.branchCooldown <= 0) {
    run.shieldTime = 1.35;
    run.branchCooldown = 4;
    if (rank(run, 'thorns')) {
      for (const enemy of run.enemies) {
        if (distance(enemy, run.player) >= 78) continue;
        damageEnemy(run, enemy, 9);
        const angle = angleTo(run.player, enemy);
        enemy.x += Math.cos(angle) * 22;
        enemy.y += Math.sin(angle) * 22;
      }
    }
  }
  if (run.shieldTime > 0) {
    amount = Math.round(amount * (0.45 - rank(run, 'carapace') * 0.12));
    run.reserves = Math.min(3, run.reserves + 1);
    run.effects.push({ kind: 'shield', x: run.player.x, y: run.player.y, radius: 30, ttl: 0.34 });
  }
  run.hurt = 0.48;
  run.player.hp = Math.max(0, run.player.hp - Math.round(amount));
}

function nearest(run: Run, origin: Point, range: number): Enemy | undefined {
  let target: Enemy | undefined;
  let closest = range;
  for (const enemy of run.enemies) {
    if (enemy.hp <= 0) continue;
    const separation = distance(origin, enemy) - enemy.radius;
    if (separation <= closest && (!target || separation < closest)) {
      target = enemy;
      closest = separation;
    }
  }
  return target;
}

function basicAttack(run: Run): void {
  if (run.strike > 0) return;
  const player = run.player;
  const reach = 78 + rank(run, 'reach') * 10;
  const enemy = nearest(run, player, reach);
  if (!enemy) return;
  const aim = angleTo(player, enemy);
  player.facing = aim;
  run.strike = 0.58 / (1 + rank(run, 'tempo') * 0.14);
  damageEnemy(run, enemy, 12 + rank(run, 'damage') * 4);
  run.effects.push({ kind: 'slash', x: player.x, y: player.y, x2: enemy.x, y2: enemy.y, radius: reach, ttl: 0.18 });
  if (rank(run, 'drain') && ++enemy.meleeHits >= 3) {
    enemy.meleeHits = 0;
    run.reserves = Math.min(3, run.reserves + 1);
  }
}

function mechanical(run: Run, dt: number): void {
  const target = nearest(run, run.player, 265);
  if (!target || run.jammed || run.branchCooldown > 0.26) {
    run.heat = Math.max(0, run.heat - dt * (47 + 22 * rank(run, 'cooling')));
    if (run.heat <= 8) run.jammed = false;
  }
  if (!target || run.branchCooldown > 0 || run.jammed) return;
  const power = rank(run, 'lock') && run.attackTarget === target.id && run.attackStreak >= 2 ? 20 : 10;
  run.attackStreak = run.attackTarget === target.id && power === 10 ? run.attackStreak + 1 : 1;
  run.attackTarget = target.id;
  const { player } = run;
  const angle = angleTo(player, target);
  damageEnemy(run, target, power);
  run.effects.push({ kind: 'shot', x: player.x, y: player.y, x2: target.x, y2: target.y, ttl: 0.15 });
  if (rank(run, 'pierce')) {
    const through = [];
    for (const enemy of run.enemies) {
      const dx = enemy.x - target.x;
      const dy = enemy.y - target.y;
      const forward = dx * Math.cos(angle) + dy * Math.sin(angle);
      const offset = Math.abs(dx * Math.sin(angle) - dy * Math.cos(angle));
      if (enemy !== target && enemy.hp > 0 && forward > 0 && forward < 295 && offset < enemy.radius) through.push({ enemy, forward });
    }
    through.sort((a, b) => a.forward - b.forward);
    let previous = target;
    for (const { enemy } of through.slice(0, rank(run, 'pierce'))) {
      damageEnemy(run, enemy, power);
      run.effects.push({ kind: 'shot', x: previous.x, y: previous.y, x2: enemy.x, y2: enemy.y, ttl: 0.15 });
      previous = enemy;
    }
  }
  if (rank(run, 'scatter') && run.heat < 12) {
    for (const enemy of run.enemies) {
      if (enemy === target || enemy.hp <= 0 || distance(enemy, target) >= 62) continue;
      damageEnemy(run, enemy, 7);
      run.effects.push({ kind: 'shot', x: player.x, y: player.y, x2: enemy.x, y2: enemy.y, ttl: 0.12 });
    }
  }
  run.heat += 25;
  run.jammed = run.heat >= 100;
  run.branchCooldown = 0.28;
}

function biological(run: Run, dt: number): void {
  if (rank(run, 'regrow') && run.reserves > 0 && run.healTicks === 0 && run.player.hp < run.player.maxHp - 8) {
    run.reserves--;
    run.healTicks = 3;
    run.healTimer = 0.25;
  }
  if (run.healTicks === 0) return;
  run.healTimer -= dt;
  if (run.healTimer > 0) return;
  run.healTicks--;
  run.healTimer += 0.42;
  run.player.hp = Math.min(run.player.maxHp, run.player.hp + 2 + rank(run, 'regrow') * 2);
}

function voidMagic(run: Run, dt: number): void {
  if (run.branchCooldown <= 0) {
    const candidates = run.enemies.filter((enemy) => enemy.hp > 0 && distance(enemy, run.player) < 280);
    let center: Enemy | undefined;
    let most = 0;
    for (const candidate of candidates) {
      const count = candidates.filter((enemy) => distance(candidate, enemy) < 84).length;
      if (count <= most) continue;
      center = candidate;
      most = count;
    }
    if (center) {
      run.zone = { x: center.x, y: center.y, life: 1.8, tick: 0 };
      run.effects.push({ kind: 'rift', x: center.x, y: center.y, radius: 84, ttl: 1.8 });
      run.branchCooldown = 2.7;
    }
  }
  const zone = run.zone;
  if (!zone) return;
  zone.life -= dt;
  zone.tick -= dt;
  const targets = run.enemies.filter((enemy) => enemy.hp > 0 && distance(enemy, zone) < 84 + enemy.radius);
  for (const enemy of targets) {
    if (rank(run, 'gravity') && enemy.kind !== 'boss' && distance(enemy, zone) > 17) {
      const angle = angleTo(enemy, zone);
      const force = 46 + rank(run, 'gravity') * 29;
      enemy.x += Math.cos(angle) * force * dt;
      enemy.y += Math.sin(angle) * force * dt;
    }
    if (rank(run, 'linger')) run.slowed.set(enemy.id, 0.65);
    if (zone.tick > 0) continue;
    damageEnemy(run, enemy, 5);
    if (!rank(run, 'mark') || ++enemy.mark < 3) continue;
    enemy.mark = 0;
    for (const nearby of run.enemies) {
      if (nearby.hp <= 0 || distance(enemy, nearby) >= 60) continue;
      damageEnemy(run, nearby, 5 + 3 * rank(run, 'mark'));
      if (rank(run, 'aftershock') && nearby !== enemy) nearby.mark = Math.min(2, nearby.mark + 1);
    }
  }
  if (zone.tick <= 0) zone.tick += 0.3;
  if (zone.life <= 0) run.zone = undefined;
}

function moveEnemy(enemy: Enemy, angle: number, speed: number, dt: number): void {
  enemy.x = clamp(enemy.x + Math.cos(angle) * speed * dt, enemy.radius, WORLD_WIDTH - enemy.radius);
  enemy.y = clamp(enemy.y + Math.sin(angle) * speed * dt, enemy.radius, WORLD_HEIGHT - enemy.radius);
}

function beginTelegraph(enemy: Enemy, player: Point): void {
  const circle = enemy.kind === 'boss' && enemy.attackCount % 2 === 1;
  const duration = enemy.kind === 'boss' ? 0.8 : 0.57;
  enemy.telegraph = circle
    ? { shape: 'circle', x: enemy.x, y: enemy.y, radius: 115, time: duration, duration }
    : { shape: 'line', x: enemy.x, y: enemy.y, angle: angleTo(enemy, player),
        length: enemy.kind === 'boss' ? 400 : 264, width: enemy.kind === 'boss' ? 70 : 40, time: duration, duration };
  enemy.attackCount++;
}

function updateEnemy(run: Run, enemy: Enemy, dt: number): void {
  const { player } = run;
  const stats = ENEMY_STATS[enemy.kind];
  const aim = angleTo(enemy, player);
  const separation = distance(enemy, player);
  const slow = (run.slowed.get(enemy.id) ?? 0) > 0 ? 0.68 : 1;
  if (enemy.telegraph) {
    const warning = enemy.telegraph;
    warning.time -= dt;
    if (warning.time > 0) return;
    enemy.telegraph = undefined;
    if (warning.shape === 'circle') {
      if (separation <= (warning.radius ?? 0) + 12) damagePlayer(run, 23);
      run.effects.push({ kind: 'hit', x: enemy.x, y: enemy.y, radius: warning.radius, ttl: 0.23 });
      enemy.recovery = 1.15;
    } else {
      enemy.charge = { angle: warning.angle ?? aim, remaining: warning.length ?? 264 };
    }
    enemy.attack = enemy.kind === 'boss' ? 1.7 : 2.2;
    return;
  }
  if (enemy.charge) {
    const charge = enemy.charge;
    const stride = Math.min(charge.remaining, dt * (enemy.kind === 'boss' ? 520 : 405));
    moveEnemy(enemy, charge.angle, stride, 1);
    charge.remaining -= stride;
    if (distance(enemy, player) < enemy.radius + 13) damagePlayer(run, enemy.kind === 'boss' ? 24 : 18 * enemy.damageScale);
    if (charge.remaining <= 0) {
      enemy.charge = undefined;
      enemy.recovery = enemy.kind === 'boss' ? 1.25 : 0.95;
    }
    return;
  }
  if (enemy.recovery > 0) {
    enemy.recovery -= dt;
    return;
  }
  enemy.attack -= dt;
  if (enemy.kind === 'moth') {
    if (enemy.attack <= 0 && separation < 325) {
      const projectile: Projectile = {
        kind: 'enemy-shot', x: enemy.x, y: enemy.y, radius: 6, ttl: 2.2,
        vx: Math.cos(aim) * 176, vy: Math.sin(aim) * 176, damage: 11 * enemy.damageScale,
      };
      run.effects.push(projectile);
      run.projectiles.push(projectile);
      enemy.attack = 1.75;
      enemy.recovery = 0.42;
    } else if (separation < 115 || separation > 156) {
      moveEnemy(enemy, separation < 115 ? aim + Math.PI : aim, stats.speed * slow, dt);
    }
    return;
  }
  if (enemy.kind !== 'beetle' && enemy.attack <= 0 && separation < (enemy.kind === 'boss' ? 325 : 240)) {
    beginTelegraph(enemy, player);
    if (run.waveRemaining > 0 && enemy.kind === 'boss' && enemy.hp <= enemy.maxHp / 2 && enemy.attackCount % 2 === 0) {
      if (run.enemies.length < 5) spawn(run, 'beetle', { x: enemy.x, y: enemy.y });
    }
    return;
  }
  if (separation > enemy.radius + 9) moveEnemy(enemy, aim, stats.speed * slow, dt);
  if (separation <= enemy.radius + 13) damagePlayer(run, enemy.kind === 'boss' ? 16 : 10 * enemy.damageScale);
}

function awardExperience(run: Run, amount: number): void {
  run.xp += amount;
  while (run.xp >= run.xpGoal) {
    run.xp -= run.xpGoal;
    run.xpGoal += 3;
    run.level++;
    run.points++;
    notify(run, '升级，获得 1 技能点');
  }
}

function resolveKills(run: Run): void {
  run.enemies = run.enemies.filter((enemy) => {
    if (enemy.hp > 0) return true;
    run.kills++;
    awardExperience(run, ENEMY_STATS[enemy.kind].xp);
    if (run.medkits.length < 4 && random(run) < 0.14) {
      run.medkits.push({
        id: run.nextId++,
        x: clamp(enemy.x, 16, WORLD_WIDTH - 16),
        y: clamp(enemy.y, 16, WORLD_HEIGHT - 16),
      });
    }
    if (enemy.kind === 'boss' && run.waveRemaining > 0) notify(run, '锈钟守卫已击败，撑到本波结束');
    run.slowed.delete(enemy.id);
    return false;
  });
}

function collectMedkits(run: Run): void {
  const { player } = run;
  if (player.hp >= player.maxHp || !run.medkits.length) return;
  run.medkits = run.medkits.filter((kit) => {
    if (player.hp >= player.maxHp || distance(kit, player) > MEDKIT_RADIUS) return true;
    const restored = Math.min(MEDKIT_HEAL, player.maxHp - player.hp);
    player.hp += restored;
    run.effects.push({ kind: 'heal', x: player.x, y: player.y, radius: 46, ttl: 0.65 });
    notify(run, `急救包恢复 ${restored} 点生命`);
    return false;
  });
}

function finishWave(run: Run): void {
  if (run.waveRemaining > 0 || run.enemies.some((enemy) => enemy.kind === 'boss')) return;
  run.enemies = [];
  run.medkits = [];
  run.effects = [];
  run.projectiles = [];
  run.slowed.clear();
  run.zone = undefined;
  if (run.wave === 3) {
    run.phase = 'evolution';
  } else if (run.wave === WAVES.length) {
    run.phase = 'victory';
  } else {
    run.phase = 'intermission';
  }
}

export function step(run: Run, dx: number, dy: number, dt: number): void {
  if (run.phase !== 'battle' || !Number.isFinite(dt) || dt <= 0) return;
  dt = Math.min(dt, 0.05);
  run.elapsed += dt;
  run.waveRemaining = run.waveRemaining <= dt + 1e-9 ? 0 : run.waveRemaining - dt;
  run.strike -= dt;
  run.hurt -= dt;
  run.shieldTime -= dt;
  run.branchCooldown -= dt;
  for (const [id, remaining] of run.slowed) {
    if (remaining <= dt) run.slowed.delete(id);
    else run.slowed.set(id, remaining - dt);
  }
  for (const effect of run.effects) effect.ttl -= dt;

  const move = Math.max(1, Math.hypot(dx, dy));
  if (Number.isFinite(move) && (dx || dy)) {
    const speed = 209 + rank(run, 'speed') * 14;
    run.player.x = clamp(run.player.x + (dx / move) * speed * dt, 16, WORLD_WIDTH - 16);
    run.player.y = clamp(run.player.y + (dy / move) * speed * dt, 16, WORLD_HEIGHT - 16);
    run.player.facing = Math.atan2(dy, dx);
  }
  collectMedkits(run);
  basicAttack(run);
  if (run.evolution === 'mechanical') mechanical(run, dt);
  if (run.evolution === 'biological') biological(run, dt);
  if (run.evolution === 'void') voidMagic(run, dt);
  resolveKills(run);
  finishWave(run);
  if (run.phase !== 'battle') return;
  spawnReinforcement(run, dt);
  for (const enemy of run.enemies) {
    if (enemy.hp > 0) updateEnemy(run, enemy, dt);
  }
  for (const projectile of run.projectiles) {
    if (projectile.ttl <= 0) continue;
    projectile.x += projectile.vx * dt;
    projectile.y += projectile.vy * dt;
    if (distance(projectile, run.player) <= 18) {
      damagePlayer(run, projectile.damage);
      projectile.ttl = 0;
    }
  }
  run.projectiles = run.projectiles.filter((shot) => shot.ttl > 0);
  run.effects = run.effects.filter((effect) => effect.ttl > 0);
  if (run.player.hp <= 0) {
    run.phase = 'dead';
    return;
  }
  resolveKills(run);
  finishWave(run);
}
