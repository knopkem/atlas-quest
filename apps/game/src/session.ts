import { approachAngle, clamp, lerp, type Vec3 } from '@atlas/core';
import { SoloGame, WEATHER_NAMES, type Difficulty } from '@atlas/gameplay';
import { loadMapPack, parseMapManifest, type MapManifest } from '@atlas/map-format';
import { AtlasRenderer, type RenderFrame } from '@atlas/renderer';
import { GameWorld } from '@atlas/world';
import { SoundEngine } from './sound';

interface Notice {
  text: string;
  until: number;
  color: string;
}

export interface SessionSnapshot {
  mapId: string;
  inGame: boolean;
  paused: boolean;
  round: number;
  phase: string;
  player: { x: number; z: number; destroyed: boolean; armorDamaged: boolean; reload: number };
  enemy: { x: number; z: number; destroyed: boolean; visible: boolean };
  voxelizedBuildings: number;
  removedVoxelsEstimate: number;
  damagedTerrainCells: number;
  drawCalls: number;
  fps: number;
}

export class GameSession {
  readonly world: GameWorld;
  readonly manifest: MapManifest;
  renderer: AtlasRenderer;
  game: SoloGame | null = null;
  readonly sound = new SoundEngine();
  private readonly overlay: HTMLCanvasElement;
  private readonly overlayContext: CanvasRenderingContext2D;
  private readonly keys = new Set<string>();
  private mouse: [number, number] = [window.innerWidth * 0.6, window.innerHeight * 0.5];
  private mouseDown = false;
  private cameraYaw = Math.PI * 0.25;
  private desiredYaw = Math.PI * 0.25;
  private cameraTarget: Vec3;
  private zoomIndex = 1;
  private raf = 0;
  private lastFrame = performance.now();
  private accumulator = 0;
  private elapsed = 0;
  private readonly notices: Notice[] = [];
  private readonly pings: Array<{ x: number; z: number; expires: number }> = [];
  private minimap: HTMLCanvasElement | null = null;
  private disposed = false;
  private fps = 60;
  private lastHudUpdate = 0;

  constructor(manifest: MapManifest, world: GameWorld, renderer: AtlasRenderer, overlay: HTMLCanvasElement) {
    this.manifest = manifest;
    this.world = world;
    this.renderer = renderer;
    this.overlay = overlay;
    const context = overlay.getContext('2d');
    if (!context) throw new Error('2D canvas is required for the HUD');
    this.overlayContext = context;
    const center: Vec3 = [
      world.terrain.minX + world.terrain.width * world.terrain.cellSize * 0.5,
      0,
      world.terrain.minZ + world.terrain.rows * world.terrain.cellSize * 0.5,
    ];
    this.cameraTarget = [...center];
    this.bindInputs();
  }

  static async load(
    manifestUrl: string,
    worldCanvas: HTMLCanvasElement,
    overlay: HTMLCanvasElement,
    onContextLost: () => void,
  ): Promise<GameSession> {
    const pack = await loadMapPack(manifestUrl);
    const world = new GameWorld(pack);
    const renderer = new AtlasRenderer(world, worldCanvas, onContextLost);
    const session = new GameSession(pack.manifest, world, renderer, overlay);
    session.minimap = session.buildMinimap();
    return session;
  }

  start(): void {
    this.lastFrame = performance.now();
    const loop = (now: number): void => {
      if (this.disposed) return;
      this.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, Math.max(0, (now - this.lastFrame) / 1000));
      this.lastFrame = now;
      this.elapsed += dt;
      this.fps = lerp(this.fps, dt > 0 ? 1 / dt : 60, 0.05);

      if (this.game) {
        this.accumulator += dt;
        let steps = 0;
        while (this.accumulator >= 1 / 60 && steps < 8) {
          this.updateInput();
          this.game.step(1 / 60);
          this.accumulator -= 1 / 60;
          steps++;
        }
        this.processEvents();
      }

      this.updateCamera(dt);
      const frame = this.buildFrame();
      this.renderer.render(frame);
      this.drawOverlay(now);
    };
    this.raf = requestAnimationFrame(loop);
  }

  private buildMinimap(): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const context = canvas.getContext('2d')!;
    const image = context.createImageData(256, 256);
    const palette: Record<number, [number, number, number]> = {
      0: [52, 71, 34],
      1: [67, 65, 74],
      2: [124, 122, 124],
      3: [156, 146, 128],
      4: [93, 91, 98],
      6: [42, 87, 119],
      7: [80, 78, 86],
      8: [42, 65, 30],
      9: [107, 95, 80],
      11: [78, 70, 66],
      12: [107, 98, 88],
      13: [58, 66, 32],
      14: [94, 80, 40],
      15: [120, 105, 90],
    };
    const widthMetres = this.world.terrain.width * this.world.terrain.cellSize;
    const depthMetres = this.world.terrain.rows * this.world.terrain.cellSize;
    for (let z = 0; z < 256; z++) {
      for (let x = 0; x < 256; x++) {
        const wx = this.world.terrain.minX + (x / 256) * widthMetres;
        const wz = this.world.terrain.minZ + (z / 256) * depthMetres;
        const kind = this.world.terrain.kind(wx, wz);
        const color = palette[kind] ?? palette[4]!;
        image.data.set([color[0], color[1], color[2], 255], (z * 256 + x) * 4);
      }
    }
    context.putImageData(image, 0, 0);
    for (const building of this.world.buildings) {
      const corners = [
        building.toWorld(0, 0),
        building.toWorld(building.nx, 0),
        building.toWorld(building.nx, building.nz),
        building.toWorld(0, building.nz),
      ];
      const minX = Math.min(...corners.map((corner) => corner[0]));
      const maxX = Math.max(...corners.map((corner) => corner[0]));
      const minZ = Math.min(...corners.map((corner) => corner[2]));
      const maxZ = Math.max(...corners.map((corner) => corner[2]));
      const px0 = Math.max(0, Math.floor(((minX - this.world.terrain.minX) / widthMetres) * 256));
      const px1 = Math.min(255, Math.ceil(((maxX - this.world.terrain.minX) / widthMetres) * 256));
      const pz0 = Math.max(0, Math.floor(((minZ - this.world.terrain.minZ) / depthMetres) * 256));
      const pz1 = Math.min(255, Math.ceil(((maxZ - this.world.terrain.minZ) / depthMetres) * 256));
      context.fillStyle = `rgb(${building.roofColor.r ** (1 / 2.2) * 255},${building.roofColor.g ** (1 / 2.2) * 255},${building.roofColor.b ** (1 / 2.2) * 255})`;
      for (let pz = pz0; pz <= pz1; pz++) {
        for (let px = px0; px <= px1; px++) {
          const wx = this.world.terrain.minX + ((px + 0.5) / 256) * widthMetres;
          const wz = this.world.terrain.minZ + ((pz + 0.5) / 256) * depthMetres;
          const [u, v] = building.toLocal(wx, wz);
          if (building.columnHeight(u, v) > 0) context.fillRect(px, pz, 1, 1);
        }
      }
    }
    return canvas;
  }

  startSolo(difficulty: Difficulty): void {
    this.sound.unlock();
    this.world.reset();
    this.game = new SoloGame(this.world, difficulty);
    this.game.weather.kind = this.menuWeather as 0 | 1 | 2;
    this.game.weather.night = this.menuNight;
    this.game.weather.update(0.001);
    this.minimap = this.buildMinimap();
    this.pausedGame(false);
    this.zoomIndex = 2;
    this.cameraTarget = [this.game.player.x, this.game.player.y, this.game.player.z];
    document.getElementById('menu')!.hidden = true;
    document.getElementById('top-hud')!.hidden = false;
    document.getElementById('status-bar')!.hidden = false;
    document.getElementById('arena')!.classList.add('playing');
  }

  leaveDuel(): void {
    this.game = null;
    this.world.reset();
    this.sound.silenceEngines();
    this.pausedGame(false);
    document.getElementById('menu')!.hidden = false;
    document.getElementById('top-hud')!.hidden = true;
    document.getElementById('status-bar')!.hidden = true;
    document.getElementById('pause-panel')!.hidden = true;
    document.getElementById('arena')!.classList.remove('playing');
    this.clearMessages();
    document.getElementById('banner')!.textContent = '';
    document.getElementById('reason')!.textContent = '';
  }

  pausedGame(value: boolean): void {
    if (this.game) this.game.pause(value);
    document.getElementById('pause-panel')!.hidden = !value;
  }

  get paused(): boolean {
    return this.game?.paused ?? false;
  }

  cycleWeather(): void {
    if (this.game) this.game.weather.cycleWeather();
    else {
      // Menu weather preview cycles through a lightweight preview game-independent state on first start.
      this.menuWeather = (this.menuWeather + 1) % 3;
    }
    this.updateWeatherButtons();
  }

  toggleNight(): void {
    if (this.game) this.game.weather.toggleNight();
    else this.menuNight = this.menuNight > 0.5 ? 0 : 1;
    this.updateWeatherButtons();
  }

  private menuWeather = 0;
  private menuNight = 0;

  updateWeatherButtons(): void {
    const kind = this.game ? this.game.weather.kind : this.menuWeather;
    const night = this.game ? this.game.weather.night > 0.5 : this.menuNight > 0.5;
    document.getElementById('weather-button')!.textContent = `Weather: ${WEATHER_NAMES[kind]}`;
    document.getElementById('night-button')!.textContent = `Time: ${night ? 'Night' : 'Day'}`;
  }

  toggleSound(): void {
    this.sound.unlock();
    const enabled = this.sound.toggle();
    document.getElementById('sound-button')!.textContent = enabled ? 'Sound on' : 'Sound off';
  }

  private bindInputs(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointerup', this.onPointerUp);
    this.renderer.canvas.addEventListener('wheel', this.onWheel, { passive: false });
    this.renderer.canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  private onKeyDown = (event: KeyboardEvent): void => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === 'SELECT' || target.tagName === 'INPUT')) return;
    if (event.code === 'Escape') {
      if (this.game) this.pausedGame(!this.paused);
      return;
    }
    if (!this.game || this.paused) return;
    if (/^(KeyW|KeyA|KeyS|KeyD|Space|Arrow)/.test(event.code)) event.preventDefault();
    this.keys.add(event.code);
    if (event.repeat) return;
    if (event.code === 'KeyN') this.game.toggleSmoke();
    if (event.code === 'KeyQ') this.desiredYaw -= Math.PI * 0.5;
    if (event.code === 'KeyE') this.desiredYaw += Math.PI * 0.5;
    if (event.code === 'KeyR') {
      this.game.weather.cycleWeather();
      this.updateWeatherButtons();
    }
    if (event.code === 'KeyT') {
      this.game.weather.toggleNight();
      this.updateWeatherButtons();
    }
    if (event.code === 'KeyM') this.toggleSound();
  };

  private onKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.code);
  };
  private onBlur = (): void => {
    this.keys.clear();
    this.mouseDown = false;
  };
  private onPointerMove = (event: PointerEvent): void => {
    this.mouse = [event.clientX, event.clientY];
  };
  private onPointerDown = (event: PointerEvent): void => {
    this.sound.unlock();
    if (event.button !== 0 || !this.game || this.paused) return;
    if (event.target === this.renderer.canvas) {
      this.mouseDown = true;
      this.mouse = [event.clientX, event.clientY];
    }
  };
  private onPointerUp = (): void => {
    this.mouseDown = false;
  };
  private onWheel = (event: WheelEvent): void => {
    event.preventDefault();
    this.zoomIndex = clamp(this.zoomIndex - Math.sign(event.deltaY), 0, 5);
  };

  private updateInput(): void {
    const game = this.game;
    if (!game) return;
    const key = (name: string): number => (this.keys.has(name) ? 1 : 0);
    game.input.throttle = key('KeyW') + key('ArrowUp') - key('KeyS') - key('ArrowDown');
    game.input.turn = key('KeyA') + key('ArrowLeft') - key('KeyD') - key('ArrowRight');
    game.input.fire = !game.paused && (this.mouseDown || this.keys.has('Space'));

    const projectedEnemy = this.renderer.project([game.enemy.x, game.enemy.y + 1.4, game.enemy.z]);
    const nearEnemy =
      game.enemyVisible &&
      Math.hypot(projectedEnemy[0] - this.mouse[0], projectedEnemy[1] - this.mouse[1]) < 20;
    if (nearEnemy) {
      game.input.aimWorld = [game.enemy.x, game.enemy.y + 1.35, game.enemy.z];
    } else {
      game.input.aimWorld = this.raycastAim();
    }
  }

  private raycastAim(): Vec3 {
    const { origin, direction } = this.renderer.rayFromScreen(this.mouse[0], this.mouse[1]);
    let last: Vec3 = [...origin];
    for (let t = 0; t < 700; t += 0.45) {
      const point: Vec3 = [
        origin[0] + direction[0] * t,
        origin[1] + direction[1] * t,
        origin[2] + direction[2] * t,
      ];
      last = point;
      if (Math.abs(point[0]) > 520 || Math.abs(point[2]) > 520) break;
      if (
        this.world.solidAt(point[0], point[1], point[2]) ||
        point[1] <= this.world.terrain.height(point[0], point[2])
      )
        return point;
    }
    return last;
  }

  private updateCamera(dt: number): void {
    this.cameraYaw = approachAngle(this.cameraYaw, this.desiredYaw, dt * 6);
    if (this.game) {
      const player = this.game.player;
      const offsetX = (this.mouse[0] - this.renderer.canvas.clientWidth * 0.5) * 0.03;
      const offsetZ = (this.mouse[1] - this.renderer.canvas.clientHeight * 0.5) * 0.03;
      const factor = 1 - Math.exp(-dt * 5);
      this.cameraTarget = [
        lerp(this.cameraTarget[0], player.x + offsetX, factor),
        lerp(this.cameraTarget[1], player.y, factor),
        lerp(this.cameraTarget[2], player.z + offsetZ, factor),
      ];
      if (this.game.shake > 0) {
        this.cameraTarget[0] += (Math.random() - 0.5) * this.game.shake * 1.5;
        this.cameraTarget[2] += (Math.random() - 0.5) * this.game.shake * 1.5;
      }
    } else {
      const centerX = this.world.terrain.minX + this.world.terrain.width * this.world.terrain.cellSize * 0.5;
      const centerZ = this.world.terrain.minZ + this.world.terrain.rows * this.world.terrain.cellSize * 0.5;
      const angle = this.elapsed * 0.045;
      this.cameraTarget = [centerX + Math.cos(angle) * 115, 2, centerZ + Math.sin(angle * 0.8) * 115];
      if (Math.abs(this.desiredYaw - this.cameraYaw) < 0.01) this.desiredYaw += 0.002;
      this.desiredYaw = this.cameraYaw + 0.06 * dt;
    }
  }

  private buildFrame(): RenderFrame {
    const game = this.game;
    const rain = game ? game.weather.values.rain : this.menuWeather === 1 ? 1 : 0;
    const snow = game ? game.weather.values.snow : this.menuWeather === 2 ? 1 : 0;
    const night = game ? game.weather.values.night : this.menuNight;
    const wet = game ? game.weather.values.wet : 0;
    const headlights =
      game && night > 0.05
        ? [game.player, game.enemy].map((tank, index) => ({
            position: [
              tank.x - Math.sin(tank.turretWorldAngle) * 3.2,
              tank.y + 1.3,
              tank.z - Math.cos(tank.turretWorldAngle) * 3.2,
            ] as Vec3,
            direction: [-Math.sin(tank.turretWorldAngle), 0, -Math.cos(tank.turretWorldAngle)] as Vec3,
            active: !tank.destroyed && (index === 0 || game.enemyVisible),
          }))
        : [];

    return {
      cameraTarget: this.cameraTarget,
      cameraYaw: this.cameraYaw,
      zoomIndex: game ? this.zoomIndex : 0,
      time: this.elapsed,
      weather: { rain, snow, wet, night },
      models: game ? game.modelDraws() : [],
      instances: game ? game.instanceDraws() : [],
      particles: game ? game.particleDraws() : [],
      headlights,
      bubbles: game
        ? [
            { position: [game.player.x, game.player.y + 1, game.player.z], radius: 8 },
            ...(game.enemyVisible && !game.enemy.destroyed
              ? [{ position: [game.enemy.x, game.enemy.y + 1, game.enemy.z] as Vec3, radius: 6 }]
              : []),
          ]
        : [],
    };
  }

  private processEvents(): void {
    const game = this.game!;
    const events = game.drainEvents();
    this.sound.playEvents(events, [game.player.x, game.player.z]);
    for (const event of events) {
      if (event.type === 'shot')
        this.pings.push({ x: event.position[0], z: event.position[2], expires: this.elapsed + 5 });
      if (event.type === 'ricochet') this.pushNotice('Front armor absorbed a hit!', 3.5, '#9df58a');
      if (event.type === 'collapse') this.pushNotice('Building collapse!', 2.5, '#ffd35a');
      if (event.type === 'round') this.pushNotice(`Round ${event.round} — search the city`, 4, '#ffd35a');
    }
    this.sound.update(game.player.speed, game.player.destroyed, game.weather.values.rain);
  }

  private pushNotice(text: string, duration: number, color: string): void {
    this.notices.push({ text, until: this.elapsed + duration, color });
    while (this.notices.length > 3) this.notices.shift();
  }

  private clearMessages(): void {
    this.notices.length = 0;
    this.pings.length = 0;
  }

  private drawOverlay(now: number): void {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const width = window.innerWidth,
      height = window.innerHeight;
    if (
      this.overlay.width !== Math.round(width * ratio) ||
      this.overlay.height !== Math.round(height * ratio)
    ) {
      this.overlay.width = Math.round(width * ratio);
      this.overlay.height = Math.round(height * ratio);
    }
    const context = this.overlayContext;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    const game = this.game;
    if (!game) return;

    const mapSize = Math.round(clamp(Math.min(width, height) * 0.26, 120, 220));
    const mx = width - mapSize - 14,
      my = 14;
    if (this.minimap) {
      context.fillStyle = '#0d0c12';
      context.fillRect(mx - 3, my - 3, mapSize + 6, mapSize + 6);
      context.drawImage(this.minimap, mx, my, mapSize, mapSize);
    }
    const worldWidth = this.world.terrain.width * this.world.terrain.cellSize;
    const worldDepth = this.world.terrain.rows * this.world.terrain.cellSize;
    const toMap = (x: number, z: number): [number, number] => [
      mx + ((x - this.world.terrain.minX) / worldWidth) * mapSize,
      my + ((z - this.world.terrain.minZ) / worldDepth) * mapSize,
    ];
    for (const ping of this.pings.filter((ping) => ping.expires > this.elapsed)) {
      const [x, y] = toMap(ping.x, ping.z);
      const radius = 3 + ((this.elapsed * 12) % 12);
      context.strokeStyle = '#f7a83b';
      context.lineWidth = 2;
      context.strokeRect(x - radius, y - radius, radius * 2, radius * 2);
    }
    for (const smoke of game.smokeScreens) {
      const [x, y] = toMap(smoke.x, smoke.z);
      context.fillStyle = '#dcd9cc';
      context.fillRect(x - 2, y - 2, 4, 4);
    }
    if (game.enemyVisible || game.enemy.destroyed) {
      const [x, y] = toMap(game.enemy.x, game.enemy.z);
      context.fillStyle = '#e8432e';
      context.fillRect(x - 3, y - 3, 6, 6);
    }
    const [px, py] = toMap(game.player.x, game.player.z);
    context.fillStyle = '#ffd35a';
    context.fillRect(px - 3, py - 3, 6, 6);
    context.strokeStyle = '#fff3b0';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(px, py);
    context.lineTo(px + game.player.forward[0] * 11, py + game.player.forward[1] * 11);
    context.stroke();

    // Small overhead chevron keeps the player's tank identifiable without replacing its silhouette.
    const [markerX, markerY] = this.renderer.project([game.player.x, game.player.y + 4.6, game.player.z]);
    context.fillStyle = '#ffd35a';
    context.strokeStyle = '#0d0c12';
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(markerX - 6, markerY - 7);
    context.lineTo(markerX + 6, markerY - 7);
    context.lineTo(markerX, markerY);
    context.closePath();
    context.stroke();
    context.fill();

    // Turret target and current barrel aim markers.
    const pivot = game.player.pivot;
    const direction = game.player.direction;
    const targetDistance = game.player.aimPoint
      ? Math.hypot(
          game.player.aimPoint[0] - pivot[0],
          game.player.aimPoint[1] - pivot[1],
          game.player.aimPoint[2] - pivot[2],
        )
      : 60;
    const barrelPoint = this.renderer.project([
      pivot[0] + direction[0] * targetDistance,
      pivot[1] + direction[1] * targetDistance,
      pivot[2] + direction[2] * targetDistance,
    ]);
    const desiredPoint = this.renderer.project(game.player.aimPoint ?? [pivot[0], pivot[1], pivot[2] - 30]);
    const ready = game.player.reload <= 0 && !game.player.destroyed;
    context.strokeStyle = '#0d0c12';
    context.lineWidth = 5;
    context.beginPath();
    context.arc(barrelPoint[0], barrelPoint[1], 10, 0, Math.PI * 2);
    context.stroke();
    context.strokeStyle = ready
      ? Math.hypot(barrelPoint[0] - desiredPoint[0], barrelPoint[1] - desiredPoint[1]) < 12
        ? '#9df58a'
        : '#ffd35a'
      : '#7c7a7c';
    context.lineWidth = 2.5;
    context.stroke();

    context.strokeStyle = '#f7f4ea';
    context.lineWidth = 2;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as Array<[number, number]>) {
      context.beginPath();
      context.moveTo(this.mouse[0] + dx * 7, this.mouse[1] + dy * 7);
      context.lineTo(this.mouse[0] + dx * 16, this.mouse[1] + dy * 16);
      context.stroke();
    }

    if (game.enemyVisible && !game.enemy.destroyed) {
      const [ex, ey] = this.renderer.project([game.enemy.x, game.enemy.y + 1.4, game.enemy.z]);
      context.strokeStyle = '#e8762e';
      context.lineWidth = 3;
      const r = 16;
      for (const [sx, sy] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ] as Array<[number, number]>) {
        context.beginPath();
        context.moveTo(ex + sx * r, ey + sy * r * 0.6);
        context.lineTo(ex + sx * r, ey + sy * r);
        context.lineTo(ex + sx * r * 0.5, ey + sy * r);
        context.stroke();
      }
    }

    if (now - this.lastHudUpdate > 80) {
      this.lastHudUpdate = now;
      const load = Math.min(1, 1 - game.player.reload / 4);
      const reloadFill = document.getElementById('reload-fill')!;
      reloadFill.style.width = `${(game.player.destroyed ? 0 : load) * 100}%`;
      reloadFill.classList.toggle('ready', ready);
      document.getElementById('reload-label')!.textContent = game.player.destroyed
        ? 'Destroyed'
        : ready
          ? 'Ready'
          : 'Reloading';
      const armor = document.getElementById('armor-label')!;
      armor.textContent = game.player.destroyed
        ? ''
        : game.player.armourDamaged
          ? 'Armor damaged'
          : 'Armor intact';
      armor.classList.toggle('damaged', game.player.armourDamaged);
      document.getElementById('smoke-label')!.textContent = `Smoke ${game.player.smokeCharges}`;
      document.getElementById('round-label')!.textContent = `Round ${game.round}`;
      document.getElementById('score-label')!.textContent = `You ${game.score[0]} : ${game.score[1]} AI`;
      document.getElementById('weather-label')!.textContent =
        `${WEATHER_NAMES[game.weather.kind]} · ${game.weather.night > 0.5 ? 'Night' : 'Day'}`;
      document.getElementById('banner')!.textContent =
        game.phase === 'ended' ? (game.wonLastRound ? 'Victory!' : 'Defeat') : '';
      document.getElementById('banner')!.classList.toggle('lost', !game.wonLastRound);
      document.getElementById('reason')!.textContent =
        game.phase === 'ended'
          ? `${game.endReason}. Next round in ${Math.max(0, Math.ceil(game.endTimer))} s`
          : '';
      const notice = this.notices.filter((item) => item.until > this.elapsed).pop();
      const message = document.getElementById('message')!;
      message.textContent = game.phase === 'playing' ? (notice?.text ?? '') : '';
      if (notice) message.style.color = notice.color;
    }
  }

  snapshot(): SessionSnapshot {
    let removed = 0,
      voxelized = 0;
    for (const building of this.world.buildings) {
      if (building.voxels) {
        voxelized++;
        for (const value of building.voxels) if (value === 0) removed++;
      }
    }
    let damagedGround = 0;
    for (let index = 0; index < this.world.terrain.scorch.length; index++)
      if (this.world.terrain.scorch[index]! > 0) damagedGround++;
    return {
      mapId: this.manifest.id,
      inGame: this.game !== null,
      paused: this.paused,
      round: this.game?.round ?? 0,
      phase: this.game?.phase ?? 'menu',
      player: {
        x: this.game?.player.x ?? 0,
        z: this.game?.player.z ?? 0,
        destroyed: this.game?.player.destroyed ?? false,
        armorDamaged: this.game?.player.armourDamaged ?? false,
        reload: this.game?.player.reload ?? 0,
      },
      enemy: {
        x: this.game?.enemy.x ?? 0,
        z: this.game?.enemy.z ?? 0,
        destroyed: this.game?.enemy.destroyed ?? false,
        visible: this.game?.enemyVisible ?? false,
      },
      voxelizedBuildings: voxelized,
      removedVoxelsEstimate: removed,
      damagedTerrainCells: damagedGround,
      drawCalls: this.renderer.stats.drawCalls,
      fps: this.fps,
    };
  }

  testDrive(seconds: number): void {
    if (!this.game) return;
    this.game.input.throttle = 1;
    this.game.input.turn = 0;
    this.game.input.fire = false;
    const steps = Math.round(seconds * 60);
    for (let index = 0; index < steps; index++) this.game.step(1 / 60);
    this.game.input.throttle = 0;
  }

  /** Test-only direct action used by automated browser tests. */
  testBlastAtNearestBuilding(): boolean {
    if (!this.game) return false;
    const player = this.game.player;
    let best: Vec3 | null = null;
    let bestDistance = Infinity;
    for (const building of this.world.buildings) {
      for (let u = 2; u < building.nx; u += Math.max(2, Math.floor(building.nx / 3))) {
        for (let v = 2; v < building.nz; v += Math.max(2, Math.floor(building.nz / 3))) {
          const height = building.columnHeight(u, v);
          if (height < 5) continue;
          const [x, , z] = building.toWorld(u, v);
          const y = building.baseY + Math.min(5, height * 0.5);
          const distance = Math.hypot(x - player.x, z - player.z);
          if (distance < bestDistance) {
            bestDistance = distance;
            best = [x, y, z];
          }
        }
      }
    }
    if (!best) return false;
    const direction = [1, 0, 0] as Vec3;
    this.world.damageBuilding(
      this.world.buildingAt(best[0], best[1], best[2]) ?? this.world.buildings[0]!,
      best,
      direction,
      77,
    );
    this.effectsAt(best, false);
    return true;
  }

  private effectsAt(position: Vec3, earth: boolean): void {
    if (!this.game) return;
    this.game.effects.explosion(position, 1, earth);
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointerup', this.onPointerUp);
    this.renderer.canvas.removeEventListener('wheel', this.onWheel);
    this.sound.silenceEngines();
    this.renderer.dispose();
  }

  static parseManifest(value: unknown): MapManifest {
    return parseMapManifest(value);
  }
}
