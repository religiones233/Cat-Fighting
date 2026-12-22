import { describe, expect, it } from 'vitest';
import { WAVE_DURATIONS, chooseEvolution, chooseSkill, createRun, nextWave, openDraft, step, type Enemy } from './combat';

type Run = ReturnType<typeof createRun>;

const DT = 1 / 60;

function advance(run: Run, frames: number, dx = 0, dy = 0) {
  for (let frame = 0; frame < frames; frame++) {
    step(run, dx, dy, DT);
  }
}

function placeEnemy(run: Run, offset: number, options: Partial<Enemy> = {}): Enemy {
  const source = run.enemies[0];
  const enemy = { ...source, x: run.player.x + offset, y: run.player.y, ...options };
  run.enemies = [enemy];
  return enemy;
}

function expireWave(run: Run) {
  run.waveRemaining = DT / 2;
  advance(run, 1);
}

function startWithEvolution(branch: Parameters<typeof chooseEvolution>[1]) {
  const run = createRun(42);
  run.wave = 3;
  run.phase = 'evolution';
  chooseEvolution(run, branch);
  nextWave(run);
  return run;
}

describe('deterministic combat', () => {
  it('replays the same fixed-step input with the same seed', () => {
    const first = createRun(129);
    const second = createRun(129);
    const replay = (run: Run) => {
      advance(run, 60, 1);
      advance(run, 97, 0, -1);
      advance(run, 130, -1, 1);
      advance(run, 90);
      return run;
    };

    expect(replay(first)).toEqual(replay(second));
    expect(first.elapsed).toBeGreaterThan(0);
  });
});

describe('timed waves', () => {
  it('changes to intermission on the twentieth second at the standard tick rate', () => {
    const run = createRun(42);
    run.enemies = [];
    run.spawnClock = Infinity;

    advance(run, 20 * 60 - 1);
    expect(run.phase).toBe('battle');
    expect(run.waveRemaining).toBeCloseTo(DT);
    advance(run, 1);
    expect(run.phase).toBe('intermission');
    expect(run.waveRemaining).toBe(0);
  });

  it('keeps the wave active and spawns reinforcements after all initial enemies are defeated', () => {
    const run = createRun(42);
    expect(run.waveRemaining).toBe(20);
    const initialIds = run.enemies.map(enemy => enemy.id);
    expect(initialIds.length).toBeGreaterThan(0);
    for (const enemy of run.enemies) enemy.hp = 0;
    advance(run, 1);
    expect(run.enemies).toHaveLength(0);
    expect(run.phase).toBe('battle');
    expect(run.waveRemaining).toBeCloseTo(20 - DT);

    const remainingFrames = Math.ceil(run.spawnClock / DT) + 1;
    advance(run, remainingFrames);
    expect(run.wave).toBe(1);
    expect(run.phase).toBe('battle');
    expect(run.waveRemaining).toBeCloseTo(20 - (remainingFrames + 1) * DT);
    expect(run.enemies.length).toBeGreaterThan(0);
    expect(run.enemies.every(enemy => !initialIds.includes(enemy.id))).toBe(true);
  });

  it('clears surviving enemies, projectiles and medkits when time expires', () => {
    const run = createRun(42);
    nextWave(run);
    expect(run.wave).toBe(1);
    expect(run.enemies.length).toBeGreaterThan(0);
    run.projectiles.push({ kind: 'enemy-shot', x: 10, y: 10, vx: 100, vy: 0, ttl: 2, damage: 11 });
    run.medkits.push({ id: 10, x: 90, y: 90 });

    expireWave(run);
    expect(run.waveRemaining).toBe(0);
    expect(run.phase).toBe('intermission');
    expect(run.enemies).toHaveLength(0);
    expect(run.projectiles).toHaveLength(0);
    expect(run.medkits).toHaveLength(0);
    expect(run.kills).toBe(0);
    expect(run.xp).toBe(0);

    const elapsed = run.elapsed;
    advance(run, 120, 1, 1);
    expect(run.elapsed).toBe(elapsed);
    expect(run.wave).toBe(1);
    nextWave(run);
    expect(run.wave).toBe(2);
    expect(run.phase).toBe('battle');
    expect(run.waveRemaining).toBe(25);
    expect(run.enemies.length).toBeGreaterThan(0);
  });

  it('uses the configured durations on each of ten waves and wins only after wave ten', () => {
    const durations = [20, 25, 30, 35, 40, 45, 50, 55, 60, 60];
    expect(WAVE_DURATIONS).toEqual(durations);
    const run = createRun(42);

    for (const [index, duration] of durations.entries()) {
      const wave = index + 1;
      expect(run.wave).toBe(wave);
      expect(run.phase).toBe('battle');
      expect(run.waveRemaining).toBe(duration);
      if (wave === 3) {
        expect(run.enemies.some(enemy => enemy.kind === 'boss')).toBe(true);
        run.enemies.find(enemy => enemy.kind === 'boss')!.hp = 0;
      }
      expireWave(run);
      expect(run.waveRemaining).toBe(0);
      expect(run.enemies).toHaveLength(0);
      if (wave === 3) {
        expect(run.phase).toBe('evolution');
        chooseEvolution(run, 'mechanical');
      }
      if (wave < durations.length) {
        expect(run.phase).toBe('intermission');
        nextWave(run);
      } else {
        expect(run.phase).toBe('victory');
      }
    }
  });

  it('reduces reinforcement intervals as a wave progresses and in later regular waves', () => {
    function intervalAt(wave: number, remaining: number) {
      const run = createRun(42);
      run.wave = wave;
      run.waveRemaining = remaining;
      run.enemies = [];
      run.spawnClock = 0;
      advance(run, 1);
      expect(run.enemies.length).toBeGreaterThan(0);
      return run.spawnClock;
    }

    const openingInterval = intervalAt(1, 20);
    expect(intervalAt(1, 5)).toBeLessThan(openingInterval);
    expect(intervalAt(10, 60)).toBeLessThan(openingInterval);
  });

  it('spawns tougher regular enemies in later waves', () => {
    const first = createRun(42);
    const later = createRun(42);
    later.wave = 9;
    later.phase = 'intermission';
    later.enemies = [];
    nextWave(later);
    const startEnemy = first.enemies.find(enemy => enemy.kind === 'beetle')!;
    const lateEnemy = later.enemies.find(enemy => enemy.kind === 'beetle')!;
    expect(lateEnemy.maxHp).toBeGreaterThan(startEnemy.maxHp);
    expect(lateEnemy.damageScale).toBeGreaterThan(startEnemy.damageScale);
  });
});

describe('medkits', () => {
  it('uses the seed to drop medkits at some kill locations', () => {
    function killBatch() {
      const run = createRun(42);
      const source = run.enemies[0];
      run.enemies = Array.from({ length: 30 }, (_, index) => ({
        ...source, id: index + 1, hp: 0, x: 120 + index, y: 150,
      }));
      const locations = run.enemies.map(({ x, y }) => ({ x, y }));
      advance(run, 1);
      expect(run.kills).toBe(30);
      expect(run.medkits.length).toBeGreaterThan(0);
      expect(run.medkits.length).toBeLessThanOrEqual(4);
      for (const { x, y } of run.medkits) expect(locations).toContainEqual({ x, y });
      return run.medkits;
    }

    expect(killBatch()).toEqual(killBatch());
  });

  it('preserves medkits at full health and collects only in range when injured', () => {
    const run = createRun(42);
    const { x, y, maxHp } = run.player;
    const medkit = { id: 10, x: x + 30, y };
    run.medkits = [medkit];
    run.player.hp = maxHp - 5;
    advance(run, 1);
    expect(run.player.hp).toBe(maxHp - 5);
    expect(run.medkits).toHaveLength(1);

    medkit.x = x + 15;
    run.player.hp = maxHp;
    advance(run, 1);
    expect(run.medkits).toHaveLength(1);

    run.player.hp = maxHp - 5;
    advance(run, 1);
    expect(run.player.hp).toBe(maxHp);
    expect(run.medkits).toHaveLength(0);

    run.medkits = [medkit];
    run.player.hp = maxHp - 40;
    advance(run, 1);
    expect(run.player.hp).toBe(maxHp - 16);
    expect(run.medkits).toHaveLength(0);
  });
});

describe('skill points', () => {
  it('banks points in battle and spends one only after a valid choice', () => {
    const run = createRun(42);
    run.xp = run.xpGoal - 1;
    placeEnemy(run, 40, { hp: 1 });

    advance(run, 1);
    advance(run, 30);
    expect(run.points).toBe(1);
    expect(run.xp).toBe(2);
    expect(run.phase).toBe('battle');

    openDraft(run);
    expect(run.phase).toBe('battle');
    expect(run.points).toBe(1);
    expect(run.draft).toHaveLength(0);

    expireWave(run);
    openDraft(run);
    expect(run.phase).toBe('draft');
    expect(run.points).toBe(1);
    expect(run.draft).toHaveLength(3);
    expect(new Set(run.draft.map(option => option.id)).size).toBe(3);
    expect(run.draft.every(option => !option.branch)).toBe(true);

    const elapsed = run.elapsed;
    advance(run, 30, 1, 1);
    nextWave(run);
    expect(run.elapsed).toBe(elapsed);
    expect(run.wave).toBe(1);
    chooseSkill(run, run.draft.length);
    expect(run.points).toBe(1);
    expect(run.phase).toBe('draft');

    const skill = run.draft[0].id;
    chooseSkill(run, 0);
    expect(run.points).toBe(0);
    expect(run.ranks[skill]).toBe(1);
    expect(run.phase).toBe('intermission');
  });

  it('does not open a draft without skill points', () => {
    const run = createRun(42);
    expireWave(run);
    openDraft(run);
    expect(run.phase).toBe('intermission');
  });
});

describe('evolution', () => {
  it('allows one branch per run and gives the evolution dialog priority', () => {
    const run = createRun(42);
    chooseEvolution(run, 'mechanical');
    expect(run.evolution).not.toBe('mechanical');

    run.wave = 3;
    run.xpGoal = 12;
    placeEnemy(run, 50, { kind: 'boss', hp: 1, maxHp: 170 });
    advance(run, 1);
    expect(run.phase).toBe('battle');
    expect(run.points).toBe(1);
    expect(run.xp).toBe(2);
    expireWave(run);
    expect(run.phase).toBe('evolution');
    expect(run.points).toBe(1);
    expect(run.xp).toBe(2);
    openDraft(run);
    expect(run.phase).toBe('evolution');
    expect(run.points).toBe(1);

    chooseEvolution(run, 'void');
    expect(run.evolution).toBe('void');
    expect(run.phase).toBe('intermission');
    expect(run.wave).toBe(3);
    chooseEvolution(run, 'biological');
    expect(run.evolution).toBe('void');
    expect(run.points).toBe(1);
    nextWave(run);
    expect(run.phase).toBe('battle');
    expect(run.wave).toBe(4);
    expect(run.waveRemaining).toBe(35);
  });

  it('continues in overtime while the boss lives without adding reinforcements', () => {
    const run = createRun(42);
    run.wave = 3;
    const boss = placeEnemy(run, 210, { kind: 'boss', hp: 70, maxHp: 170, attack: 0, attackCount: 1 });
    run.spawnClock = DT / 2;
    expireWave(run);
    expect(run.phase).toBe('battle');
    expect(run.waveRemaining).toBe(0);
    expect(run.enemies).toEqual([boss]);
    const nextId = run.nextId;
    advance(run, 30);
    expect(run.waveRemaining).toBe(0);
    expect(run.nextId).toBe(nextId);

    boss.hp = 0;
    advance(run, 1);
    expect(run.phase).toBe('evolution');
  });

  it('filters capped, locked and other-branch skills and fills from the other pool', () => {
    const run = createRun(42);
    run.wave = 3;
    run.phase = 'evolution';
    chooseEvolution(run, 'mechanical');
    run.points = 1;
    run.ranks = { damage: 5, reach: 5, tempo: 5, life: 5, speed: 4 };

    openDraft(run);
    expect(run.draft.map(option => option.id).sort()).toEqual(['cooling', 'pierce', 'speed']);
  });

  it('automatically fires the mechanical core at targets outside sword reach', () => {
    const run = startWithEvolution('mechanical');
    const enemy = placeEnemy(run, 150);
    const initialHp = enemy.hp;

    advance(run, 1);
    expect(enemy.hp).toBeLessThan(initialHp);
    expect(run.effects.some(effect => effect.kind === 'shot')).toBe(true);
    expect(run.effects.some(effect => effect.kind === 'slash')).toBe(false);
    expect(run.heat).toBeGreaterThan(0);
  });

  it('automatically reduces the first hit after biological evolution', () => {
    const base = createRun(42);
    const evolved = startWithEvolution('biological');

    for (const run of [base, evolved]) {
      placeEnemy(run, 20, { kind: 'beetle', radius: 15 });
      run.strike = 1;
      advance(run, 1);
    }
    expect(base.player.hp).toBeLessThan(base.player.maxHp);
    expect(evolved.player.hp).toBeLessThan(evolved.player.maxHp);
    expect(evolved.player.hp).toBeGreaterThan(base.player.hp);
    expect(evolved.reserves).toBeGreaterThan(0);
  });

  it('automatically places a damaging void rift in the densest in-range group', () => {
    const run = startWithEvolution('void');
    const [solo, first, second] = run.enemies;
    solo.x = run.player.x - 160;
    first.x = run.player.x + 160;
    second.x = run.player.x + 180;
    for (const enemy of [solo, first, second]) enemy.y = run.player.y;
    run.enemies = [solo, first, second];
    const initialHp = run.enemies.map(enemy => enemy.hp);

    advance(run, 1);
    expect(run.zone?.x).toBeGreaterThan(run.player.x);
    expect(solo.hp).toBe(initialHp[0]);
    expect(first.hp).toBeLessThan(initialHp[1]);
    expect(second.hp).toBeLessThan(initialHp[2]);
  });
});

describe('run end', () => {
  it('ends on lethal damage and stops moving the player and battle clock', () => {
    const run = createRun(42);
    run.player.hp = 1;
    run.strike = 1;
    placeEnemy(run, 20);

    advance(run, 1);
    expect(run.phase).toBe('dead');
    expect(run.player.hp).toBe(0);
    const { elapsed, player: { x, y } } = run;
    advance(run, 60, 1, 1);
    expect(run.elapsed).toBe(elapsed);
    expect(run.player).toMatchObject({ x, y });
  });
});
