import {AspectRatio, CuratedVisual, DurationSeconds, OutputFormat, QualityPreset} from '../types/studio';

export const MODEL_OPTIONS: string[] = [
  'Gen-3 Video / Stable Video (SDXL Video v2.0)',
  'Wan 2.1',
  'LTX-Video',
];

export const ASPECT_RATIO_OPTIONS: {
  value: AspectRatio;
  label: string;
  caption: string;
  frameWidth: number;
  frameHeight: number;
  cssRatio: string;
}[] = [
  {value: 'auto', label: 'Auto', caption: 'Adaptive', frameWidth: 20, frameHeight: 14, cssRatio: '16 / 9'},
  {value: '16:9', label: '16:9', caption: 'Landscape', frameWidth: 22, frameHeight: 13, cssRatio: '16 / 9'},
  {value: '9:16', label: '9:16', caption: 'Vertical', frameWidth: 11, frameHeight: 19, cssRatio: '9 / 16'},
  {value: '1:1', label: '1:1', caption: 'Square', frameWidth: 16, frameHeight: 16, cssRatio: '1 / 1'},
  {value: '21:9', label: '21:9', caption: 'Cinematic', frameWidth: 24, frameHeight: 10, cssRatio: '21 / 9'},
];

export const DURATION_OPTIONS: DurationSeconds[] = [4, 8, 12, 16];

export const VIDEO_QUALITY_OPTIONS: QualityPreset[] = ['480p', '720p', '1080p'];

export const QUALITY_OPTIONS: QualityPreset[] = ['1080p', '2K', '4K'];

export const FORMAT_OPTIONS: OutputFormat[] = ['MP4', 'PNG', 'WEBM'];

export const SAMPLE_TAG_PRESETS: string[] = [
  '35mm anamorphic',
  'desaturated matte grade',
  'slow dolly push',
  'directional side light',
  'subtle analog film grain',
  'overcast atmospheric mist',
  'architectural framing',
  'deep obsidian shadows',
];

export const CURATED_VISUALS: CuratedVisual[] = [
  {
    id: 'brutalist-pavilion',
    title: 'Concrete Pavilion',
    subtitle: 'Blue hour architectural reflection',
    src: '/src/assets/images/studio_hero_architecture_1798612430023.jpg',
    naturalRatio: '16:9',
    keywords: ['architecture', 'concrete', 'building', 'pavilion', 'pool', 'shadow', 'brutalist', 'city', 'twilight', 'interior'],
  },
  {
    id: 'night-coupe',
    title: 'Rain Study 02',
    subtitle: 'Nocturnal asphalt & mist',
    src: '/src/assets/images/studio_night_coupe_1798612426544.jpg',
    naturalRatio: '16:9',
    keywords: ['car', 'coupe', 'night', 'rain', 'street', 'road', 'headlight', 'drive', 'automotive', 'dark', 'alley'],
  },
  {
    id: 'editorial-portrait',
    title: 'Studio Frame 07',
    subtitle: 'Directional window portrait',
    src: '/src/assets/images/studio_editorial_portrait_1798612431011.jpg',
    naturalRatio: '9:16',
    keywords: ['portrait', 'person', 'woman', 'model', 'coat', 'fashion', 'studio', 'editorial', 'face', 'window'],
  },
  {
    id: 'basalt-monolith',
    title: 'Black Sand Monolith',
    subtitle: 'Dawn fog over basalt spire',
    src: '/src/assets/images/studio_desert_monolith_1798612429689.jpg',
    naturalRatio: '1:1',
    keywords: ['rock', 'monolith', 'desert', 'fog', 'mist', 'dawn', 'sand', 'volcanic', 'minimal', 'mountain'],
  },
  {
    id: 'coastal-horizon',
    title: 'North Swell',
    subtitle: 'Volcanic cliffs in overcast mist',
    src: '/src/assets/images/studio_coastal_horizon_1798612429162.jpg',
    naturalRatio: '21:9',
    keywords: ['ocean', 'sea', 'cliff', 'coast', 'wave', 'storm', 'water', 'nature', 'landscape', 'horizon'],
  },
  {
    id: 'scifi-corridor',
    title: 'Orbital Corridor',
    subtitle: 'Brutalist concrete station passage',
    src: '/src/assets/images/cinema_scifi_corridor_1798633415544.jpg',
    naturalRatio: '9:16',
    keywords: ['sci-fi', 'scifi', 'space', 'astronaut', 'corridor', 'future', 'station', 'orbital'],
  },
  {
    id: 'noir-overpass',
    title: 'Midnight Overpass',
    subtitle: 'Detective beneath sodium streetlamp',
    src: '/src/assets/images/cinema_noir_street_1798633415937.jpg',
    naturalRatio: '9:16',
    keywords: ['noir', 'detective', 'rain', 'overpass', 'streetlamp', 'mystery', 'thriller'],
  },
  {
    id: 'silhouette-door',
    title: 'Doorway Silhouette',
    subtitle: 'Backlit figure in haze',
    src: '/src/assets/images/cinema_silhouette_light_1798633415302.jpg',
    naturalRatio: '9:16',
    keywords: ['silhouette', 'door', 'backlight', 'drama', 'figure', 'shadow', 'haze'],
  },
  {
    id: 'golden-loft',
    title: 'Golden Window Study',
    subtitle: 'Late sun across industrial concrete',
    src: '/src/assets/images/cinema_golden_window_1798633417565.jpg',
    naturalRatio: '16:9',
    keywords: ['golden', 'window', 'sun', 'amber', 'chair', 'loft', 'warm', 'afternoon'],
  },
];

export function selectCuratedVisual(
  prompt: string,
  aspectRatio: AspectRatio,
  currentId: string,
  cycleDifferent: boolean,
): CuratedVisual {
  const lower = prompt.toLowerCase().trim();

  if (lower.length > 0) {
    const scored = CURATED_VISUALS.map((item) => {
      let score = 0;
      for (const kw of item.keywords) {
        if (lower.includes(kw)) score += 3;
      }
      if (aspectRatio !== 'auto' && item.naturalRatio === aspectRatio) score += 2;
      if (cycleDifferent && item.id === currentId) score -= 2;
      return {item, score};
    }).sort((a, b) => b.score - a.score);

    if (scored[0].score > 0) {
      return scored[0].item;
    }
  }

  if (aspectRatio !== 'auto') {
    const ratioMatches = CURATED_VISUALS.filter((v) => v.naturalRatio === aspectRatio);
    if (ratioMatches.length > 0) {
      const next = ratioMatches.find((v) => v.id !== currentId) ?? ratioMatches[0];
      if (!cycleDifferent || next.id !== currentId) {
        return next;
      }
    }
  }

  const currentIndex = CURATED_VISUALS.findIndex((v) => v.id === currentId);
  const nextIndex = currentIndex >= 0 ? (currentIndex + 1) % CURATED_VISUALS.length : 0;
  return CURATED_VISUALS[nextIndex];
}
