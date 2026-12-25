import type { CityWorld } from '@atlas/world';

/** Renders a 256×256 top-down palette minimap of terrain and building roofs for Explorer HUD. */
export function buildMinimapCanvas(world: CityWorld): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const context = canvas.getContext('2d')!;
  const image = context.createImageData(256, 256);
  const palette: Record<number, [number, number, number]> = {
    0: [72, 95, 52],
    1: [67, 65, 74],
    2: [124, 122, 124],
    3: [156, 146, 128],
    4: [93, 91, 98],
    5: [112, 108, 104],
    6: [42, 87, 119],
    7: [80, 78, 86],
    8: [52, 78, 42],
    9: [107, 95, 80],
    11: [78, 70, 66],
    12: [107, 98, 88],
    13: [58, 66, 32],
    14: [94, 80, 40],
    15: [120, 105, 90],
  };
  const widthMetres = world.terrain.width * world.terrain.cellSize;
  const depthMetres = world.terrain.rows * world.terrain.cellSize;
  for (let z = 0; z < 256; z++) {
    for (let x = 0; x < 256; x++) {
      const wx = world.terrain.minX + (x / 256) * widthMetres;
      const wz = world.terrain.minZ + (z / 256) * depthMetres;
      const kind = world.terrain.kind(wx, wz);
      const color = palette[kind] ?? palette[4]!;
      image.data.set([color[0], color[1], color[2], 255], (z * 256 + x) * 4);
    }
  }
  context.putImageData(image, 0, 0);
  for (const building of world.buildings) {
    const corners = [
      building.toWorld(0, 0),
      building.toWorld(building.nx, 0),
      building.toWorld(building.nx, building.nz),
      building.toWorld(0, building.nz),
    ];
    const minX = Math.min(...corners.map((c) => c[0]));
    const maxX = Math.max(...corners.map((c) => c[0]));
    const minZ = Math.min(...corners.map((c) => c[2]));
    const maxZ = Math.max(...corners.map((c) => c[2]));
    const px0 = Math.max(0, Math.floor(((minX - world.terrain.minX) / widthMetres) * 256));
    const px1 = Math.min(255, Math.ceil(((maxX - world.terrain.minX) / widthMetres) * 256));
    const pz0 = Math.max(0, Math.floor(((minZ - world.terrain.minZ) / depthMetres) * 256));
    const pz1 = Math.min(255, Math.ceil(((maxZ - world.terrain.minZ) / depthMetres) * 256));
    context.fillStyle = `rgb(${Math.round(building.roofColor.r ** (1 / 2.2) * 255)},${Math.round(building.roofColor.g ** (1 / 2.2) * 255)},${Math.round(building.roofColor.b ** (1 / 2.2) * 255)})`;
    for (let pz = pz0; pz <= pz1; pz++) {
      for (let px = px0; px <= px1; px++) {
        const wx = world.terrain.minX + ((px + 0.5) / 256) * widthMetres;
        const wz = world.terrain.minZ + ((pz + 0.5) / 256) * depthMetres;
        const [u, v] = building.toLocal(wx, wz);
        if (building.columnHeight(u, v) > 0) context.fillRect(px, pz, 1, 1);
      }
    }
  }
  return canvas;
}
