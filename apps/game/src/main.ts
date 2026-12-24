import type { Difficulty } from '@atlas/gameplay';
import { parseMapRegistry, type MapRegistry } from '@atlas/map-format';
import { GameSession } from './session';
import './style.css';

function element<T extends HTMLElement = HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing UI element #${id}`);
  return found as T;
}

function showError(error: unknown): void {
  const panel = element('error-panel');
  panel.hidden = false;
  panel.textContent = error instanceof Error ? error.message : String(error);
  element('loading-screen').hidden = true;
}

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Cannot load ${url}: HTTP ${response.status}`);
  return response.json() as Promise<unknown>;
}

function setProgress(progress: number, title: string, detail: string): void {
  element('loading-fill').style.width = `${Math.round(progress * 100)}%`;
  element('loading-title').textContent = title;
  element('loading-detail').textContent = detail;
}

async function boot(): Promise<void> {
  setProgress(0.08, 'Loading map catalogue…', 'Reading public/maps/index.json');
  const registry: MapRegistry = parseMapRegistry(await fetchJson('/maps/index.json'));
  if (registry.maps.length === 0)
    throw new Error('No maps are installed. Run mapforge bake to generate a map pack.');
  const select = element<HTMLSelectElement>('map-select');
  for (const entry of registry.maps) {
    const option = document.createElement('option');
    option.value = entry.id;
    option.textContent = `${entry.name} (${entry.buildingCount} buildings)`;
    select.appendChild(option);
  }
  const queryMap = new URLSearchParams(location.search).get('map');
  const initialId = registry.maps.some((entry) => entry.id === queryMap) ? queryMap! : registry.maps[0]!.id;
  select.value = initialId;

  let session: GameSession | null = null;
  let switching = false;
  let selectedDifficulty: Difficulty = 'medium';

  const updatePlaySummary = (): void => {
    for (const button of document.querySelectorAll<HTMLButtonElement>('[data-difficulty]')) {
      const selected = button.dataset.difficulty === selectedDifficulty;
      button.classList.toggle('selected', selected);
      button.setAttribute('aria-pressed', String(selected));
    }
    const mapName = registry.maps.find((entry) => entry.id === select.value)?.name ?? 'Selected map';
    const difficultyName = selectedDifficulty[0]!.toUpperCase() + selectedDifficulty.slice(1);
    element('play-summary').textContent = `${difficultyName} · ${mapName}`;
  };

  const switchMap = async (id: string): Promise<void> => {
    if (switching) return;
    const entry = registry.maps.find((item) => item.id === id);
    if (!entry) return;
    switching = true;
    select.disabled = true;
    element<HTMLButtonElement>('play-button').disabled = true;
    for (const button of document.querySelectorAll<HTMLButtonElement>('[data-difficulty]'))
      button.disabled = true;
    element('map-status').textContent = 'Loading…';
    setProgress(0.2, `Loading ${entry.name}…`, 'Downloading and verifying map chunks');
    element('loading-screen').hidden = false;

    try {
      if (session) {
        session.dispose();
        session = null;
      }
      let canvas = element<HTMLCanvasElement>('world-canvas');
      const replacement = document.createElement('canvas');
      replacement.id = 'world-canvas';
      replacement.setAttribute('aria-label', '3D game view');
      canvas.replaceWith(replacement);
      canvas = replacement;
      setProgress(0.45, `Loading ${entry.name}…`, 'Building terrain and collision indices');
      session = await GameSession.load(entry.path, canvas, element('overlay-canvas'), () =>
        showError('WebGL context was lost. Reload the page to continue.'),
      );
      const attribution = (await fetchJson(entry.path.replace(/manifest\.json$/, 'attribution.json'))) as {
        attribution?: unknown;
      };
      session.updateWeatherButtons();
      setProgress(0.88, 'Preparing city…', 'Generating building and ground meshes');
      await new Promise((resolve) => setTimeout(resolve, 80));
      session.start();
      element('attribution-text').textContent =
        typeof attribution.attribution === 'string'
          ? attribution.attribution
          : 'Map data © OpenStreetMap contributors';
      element('map-status').textContent = `${entry.buildingCount} buildings`;
      element('loading-screen').hidden = true;
      document.title = `Atlas Duel — ${entry.name}`;
      window.__atlasSession = session;
      updatePlaySummary();
      if (new URLSearchParams(location.search).get('autostart')) session.startSolo(selectedDifficulty);
    } catch (error) {
      showError(error);
      throw error;
    } finally {
      switching = false;
      select.disabled = false;
      element<HTMLButtonElement>('play-button').disabled = false;
      for (const button of document.querySelectorAll<HTMLButtonElement>('[data-difficulty]'))
        button.disabled = false;
    }
  };

  select.addEventListener('change', () => {
    updatePlaySummary();
    void switchMap(select.value).catch(showError);
  });
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-difficulty]')) {
    button.addEventListener('click', () => {
      selectedDifficulty = button.dataset.difficulty as Difficulty;
      updatePlaySummary();
    });
  }
  element('play-button').addEventListener('click', () => {
    if (!session || switching) return;
    session.sound.unlock();
    session.startSolo(selectedDifficulty);
  });
  element('weather-button').addEventListener('click', () => session?.cycleWeather());
  element('night-button').addEventListener('click', () => session?.toggleNight());
  element('sound-button').addEventListener('click', () => session?.toggleSound());
  element('resume-button').addEventListener('click', () => session?.pausedGame(false));
  element('leave-button').addEventListener('click', () => session?.leaveDuel());

  await switchMap(initialId);
}

declare global {
  interface Window {
    __atlasSession?: GameSession;
  }
}

void boot().catch(showError);
