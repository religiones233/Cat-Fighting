import Phaser from 'phaser';
import { chooseEvolution, chooseSkill, createRun, nextWave, openDraft, step, WAVE_DURATIONS } from './combat';
import kitten from '../assets/sprites/armored-kitten.png?url';
import beetle from '../assets/sprites/rust-beetle.png?url';
import tiles from '../assets/tilesets/kenney/tiny-dungeon.png?url';
import windup from '../assets/audio/enemy-windup.wav?url';
import levelUp from '../assets/audio/level-up.wav?url';
import hurt from '../assets/audio/player-hurt.wav?url';
import hit from '../assets/audio/sword-hit.wav?url';
import spriteInfo from '../assets/sprites/sprites.json';
import telegraphs from '../assets/effects/telegraphs.json';
import './style.css';

type Run = ReturnType<typeof createRun>;
type Branch = Parameters<typeof chooseEvolution>[1];
type Graphic = Phaser.GameObjects.Graphics;
const width = 960;
const height = 540;
const fixedStep = 1 / 60;
const branches = [
  { id: 'mechanical', title: '机械', description: '臂炮自动射击远处敌人。' },
  { id: 'biological', title: '生物', description: '甲壳自动减伤，并回复生命。' },
  { id: 'void', title: '虚空', description: '在敌人附近自动生成范围裂隙。' },
] as const;

function element<T extends HTMLElement = HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

const arena = element('arena');
const modal = element('modal');
const draftButton = element<HTMLButtonElement>('draft-button');
const muteButton = element<HTMLButtonElement>('mute-button');
const hpBar = element<HTMLProgressElement>('hp-bar');
const xpBar = element<HTMLProgressElement>('xp-bar');
const timeValue = element('time-value');
const timeLabel = element('time-label');
const joystick = element('joystick');
const knob = element('joystick-knob');
const keys = new Set<string>();
let touch = { x: 0, y: 0 };
let pointer: number | undefined;
let gameReady = false;
let muted = false;
let feedback = '';
let run: Run | undefined;
let lastPhase = '';
let currentScene: ArenaScene;

function makeButton(title: string, action: () => void, description?: string): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  if (description) {
    button.className = 'choice';
    const label = document.createElement('strong');
    label.textContent = title;
    const detail = document.createElement('span');
    detail.textContent = description;
    button.append(label, detail);
  } else {
    button.className = 'primary';
    button.textContent = title;
  }
  button.addEventListener('click', action);
  return button;
}

function dialog(title: string, description: string, buttons: HTMLButtonElement[], isChoice: boolean): void {
  const card = document.createElement('div');
  const heading = document.createElement('h2');
  const text = document.createElement('p');
  const choices = document.createElement('div');
  card.className = 'modal-card';
  heading.id = 'dialog-title';
  heading.textContent = title;
  text.textContent = description;
  choices.className = isChoice ? 'choices' : 'dialog-actions';
  choices.append(...buttons);
  card.append(heading, text, choices);
  modal.replaceChildren(card);
  modal.hidden = false;
  buttons[0]?.focus({ preventScroll: true });
}

function syncHUD(): void {
  if (!run) return;
  const { player, phase } = run;
  arena.dataset.playerX = String(Math.round(player.x));
  arena.dataset.playerY = String(Math.round(player.y));
  hpBar.value = Math.max(0, player.hp);
  hpBar.max = player.maxHp;
  xpBar.value = run.xp;
  xpBar.max = run.xpGoal;
  element('hp-value').textContent = Math.max(0, Math.ceil(player.hp)) + ' / ' + player.maxHp;
  element('xp-value').textContent = run.xp + ' / ' + run.xpGoal;
  element('level-value').textContent = '等级 ' + run.level;
  element('wave-value').textContent = run.wave + ' / ' + WAVE_DURATIONS.length;
  element('kills-value').textContent = String(run.kills);
  element('evolution-value').textContent = branches.find(branch => branch.id === run?.evolution)?.title ?? '进化未解锁';
  const seconds = Math.max(0, Math.ceil(run.waveRemaining));
  const overtime = phase === 'battle' && run.wave === 3 && seconds === 0;
  timeValue.textContent = String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
  timeLabel.textContent = overtime ? '首领加时' : '剩余';
  timeValue.parentElement?.classList.toggle('is-urgent', phase === 'battle' && seconds <= 10);
  draftButton.textContent = '技能点 ' + run.points;
  draftButton.disabled = phase !== 'intermission' || run.points <= 0;
  const announcement = run.level + ':' + run.wave + ':' + phase;
  if (announcement !== feedback) {
    feedback = announcement;
    element('feedback').textContent = '等级 ' + run.level + '，波次 ' + run.wave + '，技能点 ' + run.points;
  }
  if (phase === lastPhase) return;
  lastPhase = phase;
  arena.dataset.phase = phase;
  keys.clear();
  resetTouch();
  if (phase === 'battle') {
    const wasModal = !modal.hidden;
    modal.hidden = true;
    if (wasModal) arena.focus({ preventScroll: true });
  } else if (phase === 'intermission') {
    const next = makeButton('开始下一波', () => {
      if (run) nextWave(run);
      syncHUD();
    });
    next.dataset.action = 'next-wave';
    const skill = makeButton('使用技能点', openSkillDraft);
    skill.dataset.action = 'open-draft';
    skill.disabled = run.points <= 0;
    const title = '第 ' + run.wave + ' 波结束';
    const description = run.points > 0
      ? '剩余 ' + run.points + ' 点技能点，可继续积攒或在此选择技能。'
      : '准备好后开始下一波。';
    dialog(title, description, [skill, next], false);
    if (skill.disabled) next.focus({ preventScroll: true });
  } else if (phase === 'draft') {
    const buttons = run.draft.map((option, index) => {
      const button = makeButton(option.title, () => {
        if (run) chooseSkill(run, index);
        syncHUD();
      }, option.description);
      button.dataset.action = 'skill';
      return button;
    });
    dialog('选择一项技能', '消耗 1 点技能点。', buttons, true);
  } else if (phase === 'evolution') {
    const buttons = branches.map(branch => {
      const button = makeButton(branch.title, () => {
        if (run) chooseEvolution(run, branch.id as Branch);
        syncHUD();
      }, branch.description);
      button.dataset.action = branch.id;
      return button;
    });
    dialog('选择进化路线', '本局只能选择一种进化。', buttons, true);
  } else {
    const victory = phase === 'victory';
    const button = makeButton('再玩一局', startRun);
    button.dataset.action = 'restart';
    dialog(victory ? '地牢通关' : '小猫倒下了', '击败 ' + run.kills + ' 只敌人，存活 ' + Math.floor(run.elapsed) + ' 秒。', [button], false);
  }
}

function startRun(): void {
  if (!gameReady) return;
  run = createRun();
  lastPhase = '';
  keys.clear();
  resetTouch();
  currentScene.input.enabled = true;
  syncHUD();
}

function resetTouch(): void {
  touch = { x: 0, y: 0 };
  pointer = undefined;
  knob.style.transform = '';
}

function moveTouch(event: PointerEvent): void {
  if (pointer !== event.pointerId) return;
  const bounds = joystick.getBoundingClientRect();
  const dx = (event.clientX - bounds.left - bounds.width / 2) / 32;
  const dy = (event.clientY - bounds.top - bounds.height / 2) / 32;
  const length = Math.max(1, Math.hypot(dx, dy));
  touch = { x: dx / length, y: dy / length };
  knob.style.transform = 'translate(' + touch.x * 32 + 'px,' + touch.y * 32 + 'px)';
}

joystick.addEventListener('pointerdown', event => {
  if (run?.phase !== 'battle' || pointer !== undefined) return;
  joystick.setPointerCapture(event.pointerId);
  pointer = event.pointerId;
  moveTouch(event);
});
joystick.addEventListener('pointermove', moveTouch);
for (const eventName of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
  joystick.addEventListener(eventName, event => {
    if (pointer === event.pointerId) resetTouch();
  });
}

const movement = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD']);
window.addEventListener('keydown', event => {
  if (!movement.has(event.code) || run?.phase !== 'battle') return;
  event.preventDefault();
  keys.add(event.code);
});
window.addEventListener('keyup', event => keys.delete(event.code));
window.addEventListener('blur', () => {
  keys.clear();
  resetTouch();
});
document.addEventListener('visibilitychange', () => {
  keys.clear();
  resetTouch();
});
muteButton.addEventListener('click', () => {
  muted = !muted;
  if (currentScene) currentScene.sound.mute = muted;
  muteButton.textContent = muted ? '音效关闭' : '音效开启';
  muteButton.setAttribute('aria-pressed', String(muted));
});
function openSkillDraft(): void {
  if (run?.phase !== 'intermission' || run.points <= 0) return;
  openDraft(run);
  if (run.phase === 'intermission') {
    const message = '可选技能不足三项，技能点已保留。';
    const description = modal.querySelector('p');
    if (description) description.textContent = message;
    element('feedback').textContent = message;
    return;
  }
  syncHUD();
}
draftButton.addEventListener('click', openSkillDraft);
arena.tabIndex = -1;

class ArenaScene extends Phaser.Scene {
  private paint!: Graphic;
  private hero!: Phaser.GameObjects.Image;
  private mobs = new Map<number, Phaser.GameObjects.Image>();
  private accumulator = 0;
  private statusTime = 0;
  private hitsLastPlayedAt = -Infinity;
  private windupIds = new Set<number>();
  private cachedRun?: Run;

  preload(): void {
    this.load.image('kitten', kitten);
    this.load.image('beetle', beetle);
    this.load.spritesheet('dungeon', tiles, { frameWidth: 16, frameHeight: 16 });
    this.load.audio('windup', windup);
    this.load.audio('level-up', levelUp);
    this.load.audio('hurt', hurt);
    this.load.audio('hit', hit);
  }

  create(): void {
    const floor = this.add.graphics();
    floor.fillStyle(0x2c2b37).fillRect(0, 0, width, height);
    for (let y = 28; y < height - 24; y += 26) {
      for (let x = 28; x < width - 24; x += 30) {
        const tint = [0x33313e, 0x393442, 0x302d3a][(x * 7 + y * 3) % 3];
        floor.fillStyle(tint).fillRect(x, y, 28, 24);
      }
    }
    floor.lineStyle(3, 0x77616e).strokeRoundedRect(23, 23, width - 46, height - 46, 8);
    floor.lineStyle(2, 0x8e737d, .45).strokeCircle(width / 2, height / 2, 86);
    floor.lineStyle(2, 0x8e737d, .36).strokeCircle(width / 2, height / 2, 75);
    for (const y of [45, height - 45]) {
      for (const x of [45, width - 45]) {
        this.add.image(x, y, 'dungeon', 3).setScale(2);
      }
    }
    this.paint = this.add.graphics().setDepth(1);
    const origin = spriteInfo['armored-kitten'].origin;
    this.hero = this.add.image(width / 2, height / 2, 'kitten').setDepth(3).setOrigin(origin.x, origin.y).setDisplaySize(62, 62);
    currentScene = this;
    gameReady = true;
    const button = element<HTMLButtonElement>('start-button');
    button.disabled = false;
    button.textContent = '进入地牢';
    button.addEventListener('click', startRun);
  }

  update(time: number, delta: number): void {
    const current = run;
    if (!current) return;
    if (current !== this.cachedRun) {
      this.cachedRun = current;
      this.accumulator = 0;
      this.windupIds.clear();
      for (const mob of this.mobs.values()) mob.destroy();
      this.mobs.clear();
    }
    const mx = Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft')) + touch.x;
    const my = Number(keys.has('KeyS') || keys.has('ArrowDown')) - Number(keys.has('KeyW') || keys.has('ArrowUp')) + touch.y;
    const magnitude = Math.max(1, Math.hypot(mx, my));
    const hp = current.player.hp;
    const level = current.level;
    if (current.phase === 'battle' && !document.hidden) {
      this.accumulator += Math.min(.067, delta / 1000);
      while (this.accumulator >= fixedStep && current.phase === 'battle') {
        step(current, mx / magnitude, my / magnitude, fixedStep);
        this.accumulator -= fixedStep;
      }
    } else {
      this.accumulator = 0;
    }
    if (current.level > level) this.sound.play('level-up', { volume: .40 });
    if (hp > current.player.hp) this.sound.play('hurt', { volume: .33 });
    if (current.effects.some(effect => effect.kind === 'hit') && time - this.hitsLastPlayedAt > 220 && current.phase === 'battle') {
      this.hitsLastPlayedAt = time;
      this.sound.play('hit', { volume: .28 });
    }
    this.renderRun(current, time, Math.hypot(mx, my) > .1);
    this.statusTime += delta;
    if (this.statusTime > 90 || lastPhase !== current.phase) {
      this.statusTime = 0;
      syncHUD();
    }
  }

  private renderRun(current: Run, time: number, moving: boolean): void {
    const ink = this.paint.clear();
    const kitBob = Math.sin(time / 185) * 2;
    for (const kit of current.medkits) {
      const x = kit.x;
      const y = kit.y + kitBob;
      ink.fillStyle(0x132820, .72).fillEllipse(x, kit.y + 7, 27, 9);
      ink.fillStyle(0x6bffac, .22).fillCircle(x, y, 18);
      ink.fillStyle(0x1c714b).fillRoundedRect(x - 11, y - 9, 22, 18, 4);
      ink.lineStyle(2, 0xa6fac6).strokeRoundedRect(x - 11, y - 9, 22, 18, 4);
      ink.fillStyle(0xf0fff2).fillRect(x - 6, y - 2, 12, 4).fillRect(x - 2, y - 6, 4, 12);
    }
    const present = new Set<number>();
    const winding = new Set<number>();
    for (const enemy of current.enemies) {
      present.add(enemy.id);
      const size = enemy.radius * 2.65;
      let mob = this.mobs.get(enemy.id);
      if (!mob) {
        mob = this.add.image(enemy.x, enemy.y, 'beetle').setOrigin(.5, .71).setDepth(2);
        this.mobs.set(enemy.id, mob);
      }
      mob.setPosition(enemy.x, enemy.y).setDisplaySize(size, size).setFlipX(enemy.x < current.player.x);
      mob.setTint(enemy.kind === 'boss' ? 0xffd976 : enemy.kind === 'moth' ? 0xb6a4ff : enemy.kind === 'charger' ? 0xff9479 : 0xffffff);
      ink.fillStyle(0x171725, .5).fillEllipse(enemy.x, enemy.y + 7, size * .77, size * .30);
      const warning = enemy.telegraph;
      if (warning) {
        winding.add(enemy.id);
        if (!this.windupIds.has(enemy.id)) this.sound.play('windup', { volume: .18 });
        drawTelegraph(ink, warning);
      }
      if (enemy.kind === 'boss' || enemy.hp < enemy.maxHp) {
        const barY = enemy.y - size * .72 - 6;
        ink.fillStyle(0x1b1521).fillRect(enemy.x - size / 2, barY, size, 4);
        ink.fillStyle(0xe78259).fillRect(enemy.x - size / 2, barY, size * Math.max(0, enemy.hp / enemy.maxHp), 4);
      }
    }
    this.windupIds = winding;
    for (const [id, mob] of this.mobs) {
      if (present.has(id)) continue;
      mob.destroy();
      this.mobs.delete(id);
    }
    for (const effect of current.effects) {
      const { x, y, radius = 12 } = effect;
      if (effect.kind === 'rift' || effect.kind === 'shield') {
        const color = effect.kind === 'rift' ? 0xa879ef : 0x94e1a0;
        ink.fillStyle(color, .19).fillCircle(x, y, radius);
        ink.lineStyle(3, color, .82).strokeCircle(x, y, radius);
      } else if (effect.kind === 'heal') {
        const progress = 1 - effect.ttl / .65;
        const pulse = 16 + progress * (radius - 16);
        ink.lineStyle(3, 0x8affb0, 1 - progress).strokeCircle(x, y, pulse);
        const floatY = y - 22 - progress * 20;
        ink.fillStyle(0xc5ffd8, 1 - progress).fillRect(x - 7, floatY - 2, 14, 4).fillRect(x - 2, floatY - 7, 4, 14);
      } else if (effect.kind === 'slash') {
        const angle = Math.atan2((effect.y2 ?? y) - y, (effect.x2 ?? x + current.player.facing) - x);
        ink.lineStyle(5, 0xffe1a7, .78).beginPath();
        ink.arc(x, y, radius, angle - .56, angle + .56).strokePath();
      } else if (effect.kind === 'shot' || effect.kind === 'enemy-shot') {
        const color = effect.kind === 'shot' ? 0xffd27e : 0xccabff;
        if (effect.x2 !== undefined && effect.y2 !== undefined) ink.lineStyle(3, color).lineBetween(x, y, effect.x2, effect.y2);
        else ink.fillStyle(color).fillCircle(x, y, radius);
      } else {
        ink.lineStyle(2, 0xffebb9, .65).strokeCircle(x, y, radius);
      }
    }
    ink.fillStyle(0x171725, .65).fillEllipse(current.player.x, current.player.y + 9, 35, 12);
    const motion = spriteInfo['armored-kitten'].motion;
    const walking = moving && current.phase === 'battle';
    const period = walking ? motion.walkPeriodMs : motion.idlePeriodMs;
    const amplitude = walking ? motion.walkBobPixels : motion.idleBobPixels;
    const bob = current.phase === 'battle' ? Math.abs(Math.sin(time * Math.PI / period)) * amplitude : 0;
    this.hero.setPosition(current.player.x, current.player.y + 8 - bob);
    this.hero.setFlipX(Math.cos(current.player.facing) < 0);
  }
}

function drawTelegraph(ink: Graphic, warning: NonNullable<Run['enemies'][number]['telegraph']>): void {
  const style = warning.shape === 'circle' ? telegraphs['ground-slam']
    : warning.shape === 'cone' ? telegraphs.cleave : telegraphs.charge;
  ink.fillStyle(Number('0x' + style.fill.slice(1)), style.fillAlpha)
    .lineStyle(style.outlineWidth, Number('0x' + style.outline.slice(1)), style.outlineAlpha);
  const { x, y, angle = 0, radius = 49 } = warning;
  if (warning.shape === 'circle') {
    ink.fillCircle(x, y, radius).strokeCircle(x, y, radius);
  } else if (warning.shape === 'cone') {
    ink.beginPath().moveTo(x, y).arc(x, y, radius, angle - .54, angle + .54).closePath().fillPath().strokePath();
  } else {
    const length = warning.length ?? 130;
    const half = (warning.width ?? 24) / 2;
    const x2 = x + Math.cos(angle) * length;
    const y2 = y + Math.sin(angle) * length;
    const ox = -Math.sin(angle) * half;
    const oy = Math.cos(angle) * half;
    ink.beginPath().moveTo(x + ox, y + oy).lineTo(x2 + ox, y2 + oy)
      .lineTo(x2 - ox, y2 - oy).lineTo(x - ox, y - oy).closePath().fillPath().strokePath();
  }
}

try {
  new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'canvas-host',
    width,
    height,
    pixelArt: true,
    backgroundColor: '#272632',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    scene: ArenaScene,
  });
} catch {
  dialog('无法启动画面', '请在支持 WebGL 或 Canvas 的浏览器中重新打开。', [], false);
}
