import catalogueDesktop from '../../docs/screenshots/catalogue-desktop.webp';
import catalogueMobile from '../../docs/screenshots/catalogue-mobile.webp';
import safetyGate from '../../docs/screenshots/safety-gate.webp';
import tabletScene from '../../docs/screenshots/tablet-scene.webp';

export type DemoTourStop = {
  id: string;
  step: string;
  title: string;
  image: string;
  width: number;
  height: number;
  alt: string;
  caption: string;
};

export const demoTourStops: DemoTourStop[] = [
  {
    id: 'catalogue',
    step: '01',
    title: 'Browse the catalogue',
    image: catalogueDesktop,
    width: 1440,
    height: 1000,
    alt: 'Desktop catalogue listing five finite encounters',
    caption:
      'Five finite encounters with theme, subject, and rhythm filters, a local watchlist, and a short description of each scene.',
  },
  {
    id: 'safety-gate',
    step: '02',
    title: 'Set the room',
    image: safetyGate,
    width: 1440,
    height: 1000,
    alt: 'Setup dialog with playback mode, room light, scene motion, and one check for the room and your supervision',
    caption:
      'Playback stays locked until you confirm that the room is set and that you stay and supervise. The dialog also says when to stop.',
  },
  {
    id: 'tablet-scene',
    step: '03',
    title: 'Watch together',
    image: tabletScene,
    width: 834,
    height: 1194,
    alt: 'Paused tablet scene player with owner controls outside the scene',
    caption:
      'The player starts muted and keeps owner controls outside the scene, with pause, stop, sound, and a low-motion setting.',
  },
  {
    id: 'mobile',
    step: '04',
    title: 'Take it anywhere',
    image: catalogueMobile,
    width: 412,
    height: 915,
    alt: 'Catalogue at a 412 by 915 mobile viewport',
    caption: 'The same catalogue at a 412 × 915 viewport — no separate mobile app.',
  },
];
