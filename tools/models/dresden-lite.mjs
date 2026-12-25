import original from './dresden.mjs';
import { zwingerLite } from './zwinger-builder.mjs';

const frauenkirche = original[0];
export default [
  frauenkirche,
  {
    id: 'zwinger-dresden',
    cityId: 'dresden-altstadt',
    position: [-295.8, -39.4],
    yaw: -0.985,
    camYaw: 0.15,
    frontYaw: 0.15,
    scaleNote:
      'Compact Dresden Zwinger courtyard ensemble (~130 m span): arcaded galleries, four roofed corner pavilions, Crown Gate crown and raised green courtyard with fountain.',
    references: [{ title: 'Zwinger (Dresden)', url: 'https://en.wikipedia.org/wiki/Zwinger_(Dresden)' }],
    build: zwingerLite,
  },
];
