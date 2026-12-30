import {
  ColorPalettePreset,
  LightingPreset,
  StudioElement,
} from '../types/studio';

export const CINEMA_IMAGES = {
  architecture: '/src/assets/images/studio_hero_architecture_1798612430023.jpg',
  coupe: '/src/assets/images/studio_night_coupe_1798612426544.jpg',
  portrait: '/src/assets/images/studio_editorial_portrait_1798612431011.jpg',
  monolith: '/src/assets/images/studio_desert_monolith_1798612429689.jpg',
  coastal: '/src/assets/images/studio_coastal_horizon_1798612429162.jpg',
  silhouette: '/src/assets/images/cinema_silhouette_light_1798633415302.jpg',
  scifi: '/src/assets/images/cinema_scifi_corridor_1798633415544.jpg',
  noir: '/src/assets/images/cinema_noir_street_1798633415937.jpg',
  goldenWindow: '/src/assets/images/cinema_golden_window_1798633417565.jpg',
};

export const PRO_VIDEO_MODELS = [
  'Wan 2.1 (14B)',
  'Wan 2.1 (1.3B)',
  'HunyuanVideo',
  'LTX-Video',
  'CogVideoX-5B',
  'CogVideoX-2B',
  'Mochi 1 Preview',
  'Pyramid Flow',
  'Allegro',
  'SkyReels V1',
  'Step-Video-T2V',
  'Stable Video Diffusion XT',
  'AnimateDiff Lightning',
  'Open-Sora 1.2',
  'Open-Sora Plan v1.3',
  'LivePortrait',
  'ModelScope T2V',
];

export const PRO_IMAGE_MODELS = [
  'Soul Cinema',
  'Flux.1 Editorial',
  'SDXL Cinema Still',
];

export const PRO_VIDEO_RESOLUTIONS = ['480p', '720p', '1080p'];
export const PRO_IMAGE_RESOLUTIONS = ['1K', '2K', '4K'];
export const PRO_ASPECT_RATIOS = ['16:9', '21:9', '9:16', '1:1'];
export const PRO_VIDEO_DURATIONS = ['5s', '10s'];

export const INITIAL_ELEMENTS: StudioElement[] = [
  {
    id: 'el-elena',
    name: 'Elena',
    tag: 'Elena',
    category: 'characters',
    thumbnail: CINEMA_IMAGES.portrait,
    description: 'Editorial lead in structured charcoal wool trench coat.',
    source: 'preset',
    isLiked: true,
    traits: {
      emotion: 'Composed',
      hair: 'Dark Bob',
      build: 'Slender',
      outfit: 'Wool Trench',
    },
  },
  {
    id: 'el-marcus',
    name: 'DetectiveVance',
    tag: 'DetectiveVance',
    category: 'characters',
    thumbnail: CINEMA_IMAGES.noir,
    description: 'Weathered investigator under rain-soaked overpass light.',
    source: 'preset',
    traits: {
      emotion: 'Stoic',
      hair: 'Short Crop',
      build: 'Broad',
      outfit: 'Noir Coat',
    },
  },
  {
    id: 'el-orbital',
    name: 'OrbitalHall',
    tag: 'OrbitalHall',
    category: 'locations',
    thumbnail: CINEMA_IMAGES.scifi,
    description: 'Symmetrical concrete corridor with slit skylight illumination.',
    source: 'preset',
  },
  {
    id: 'el-pavilion',
    name: 'ConcretePavilion',
    tag: 'ConcretePavilion',
    category: 'locations',
    thumbnail: CINEMA_IMAGES.architecture,
    description: 'Brutalist twilight pavilion flanked by dark reflecting water.',
    source: 'preset',
    isLiked: true,
  },
  {
    id: 'el-coupe',
    name: 'VintageCoupe',
    tag: 'VintageCoupe',
    category: 'props',
    thumbnail: CINEMA_IMAGES.coupe,
    description: 'Matte obsidian classic sports coupe with warm tungsten lamps.',
    source: 'preset',
  },
  {
    id: 'el-monolith',
    name: 'BasaltSpire',
    tag: 'BasaltSpire',
    category: 'locations',
    thumbnail: CINEMA_IMAGES.monolith,
    description: 'Minimalist dark volcanic spire surrounded by pale dawn mist.',
    source: 'preset',
  },
];

export const CHARACTER_TRAIT_OPTIONS = {
  emotion: ['Composed', 'Stoic', 'Intense', 'Vulnerable', 'Determined', 'Wistful'],
  hair: ['Dark Bob', 'Short Crop', 'Slicked Back', 'Tousled', 'Braided', 'Shaved'],
  build: ['Slender', 'Athletic', 'Broad', 'Compact', 'Tall'],
  outfit: ['Wool Trench', 'Noir Coat', 'Flight Suit', 'Leather Jacket', 'Tailored Suit', 'Minimal Knit'],
};

export const FILM_GENRES = [
  {
    id: 'General',
    title: 'General',
    subtitle: 'Balanced cinematic storytelling',
    image: CINEMA_IMAGES.architecture,
  },
  {
    id: 'Sci-Fi',
    title: 'Sci-Fi',
    subtitle: 'Architectural futurism & scale',
    image: CINEMA_IMAGES.scifi,
  },
  {
    id: 'Noir',
    title: 'Noir',
    subtitle: 'Chiaroscuro shadows & wet streets',
    image: CINEMA_IMAGES.noir,
  },
  {
    id: 'Action',
    title: 'Action',
    subtitle: 'Kinetic night tracking & momentum',
    image: CINEMA_IMAGES.coupe,
  },
  {
    id: 'Drama',
    title: 'Drama',
    subtitle: 'Intimate pacing & natural light',
    image: CINEMA_IMAGES.goldenWindow,
  },
  {
    id: 'Horror',
    title: 'Horror',
    subtitle: 'Negative space & oppressive fog',
    image: CINEMA_IMAGES.silhouette,
  },
];

export const FILM_ERAS = ['Auto', '1960s', '1970s', '1990s', 'Contemporary', 'Near Future'];
export const FILM_TEMPOS = ['Auto', 'Contemplative', 'Measured', 'Urgent', 'Relentless'];

export const CAMERA_BODIES = [
  'Auto',
  '8mm Film',
  'DV Camcorder',
  '35mm Cinema',
  'IMAX 70mm',
];

export const CAMERA_LENSES = [
  'Auto',
  'Clean Sharp',
  'Anamorphic',
  'Vintage Anamorphic',
  'Fisheye',
];

export const CAMERA_APERTURES = [
  'Auto',
  'f/1.4 Shallow',
  'f/4 Moderate',
  'f/11 Deep Focus',
];

export const CAMERA_MOVEMENTS = [
  {id: 'Snorricam', label: 'Snorricam', note: 'Body-mounted lock', image: CINEMA_IMAGES.portrait},
  {id: 'Robot arm', label: 'Robot arm', note: 'Precision arc sweep', image: CINEMA_IMAGES.coupe},
  {id: 'Tilt up', label: 'Tilt up', note: 'Vertical reveal', image: CINEMA_IMAGES.scifi},
  {id: 'Rack focus', label: 'Rack focus', note: 'Depth plane shift', image: CINEMA_IMAGES.goldenWindow},
  {id: 'Tilt down', label: 'Tilt down', note: 'Top-to-subject drop', image: CINEMA_IMAGES.architecture},
  {id: 'POV', label: 'POV', note: 'First-person lens', image: CINEMA_IMAGES.noir},
  {id: 'Pan left', label: 'Pan left', note: 'Horizontal sweep left', image: CINEMA_IMAGES.coastal},
  {id: 'Crane up', label: 'Crane up', note: 'Rising wide scale', image: CINEMA_IMAGES.monolith},
  {id: 'Pan right', label: 'Pan right', note: 'Horizontal sweep right', image: CINEMA_IMAGES.silhouette},
  {id: 'Crane down', label: 'Crane down', note: 'Descending boom drop', image: CINEMA_IMAGES.portrait},
  {id: 'Side tracking', label: 'Side tracking', note: 'Parallel profile follow', image: CINEMA_IMAGES.coupe},
  {id: 'Pedestal up', label: 'Pedestal up', note: 'Vertical lift on axis', image: CINEMA_IMAGES.scifi},
  {id: 'Pedestal down', label: 'Pedestal down', note: 'Vertical drop on axis', image: CINEMA_IMAGES.goldenWindow},
  {id: 'Handheld', label: 'Handheld', note: 'Organic operator sway', image: CINEMA_IMAGES.architecture},
  {id: 'Tracking', label: 'Tracking', note: 'Continuous subject follow', image: CINEMA_IMAGES.noir},
  {id: 'Drone orbit', label: 'Drone orbit', note: 'Sweeping aerial circle', image: CINEMA_IMAGES.coastal},
  {id: 'Dolly zoom', label: 'Dolly zoom', note: 'Counter-zoom perspective warp', image: CINEMA_IMAGES.monolith},
  {id: 'Aerial pullback', label: 'Aerial pullback', note: 'High wide retreat', image: CINEMA_IMAGES.silhouette},
  {id: 'Static shot', label: 'Static shot', note: 'Locked-off tripod frame', image: CINEMA_IMAGES.portrait},
  {id: 'Bullet time', label: 'Bullet time', note: 'Frozen speed-ramp orbit', image: CINEMA_IMAGES.coupe},
  {id: 'Whip pan', label: 'Whip pan', note: 'High-speed blur snap', image: CINEMA_IMAGES.scifi},
  {id: 'Slow zoom in', label: 'Slow zoom in', note: 'Gradual optical push', image: CINEMA_IMAGES.goldenWindow},
  {id: 'Arc left', label: 'Arc left', note: 'Curved orbit left', image: CINEMA_IMAGES.architecture},
  {id: 'Slow zoom out', label: 'Slow zoom out', note: 'Gradual optical pull', image: CINEMA_IMAGES.noir},
  {id: 'Arc right', label: 'Arc right', note: 'Curved orbit right', image: CINEMA_IMAGES.coastal},
  {id: 'Truck right', label: 'Truck right', note: 'Lateral dolly right', image: CINEMA_IMAGES.monolith},
  {id: 'Dolly in', label: 'Dolly in', note: 'Smooth forward approach', image: CINEMA_IMAGES.silhouette},
  {id: 'Truck left', label: 'Truck left', note: 'Lateral dolly left', image: CINEMA_IMAGES.portrait},
  {id: 'Dolly out', label: 'Dolly out', note: 'Smooth backward retreat', image: CINEMA_IMAGES.coupe},
  {id: 'Slider right', label: 'Slider right', note: 'Short rail glide right', image: CINEMA_IMAGES.scifi},
  {id: 'Crash zoom', label: 'Crash zoom', note: 'Rapid punch-in snap', image: CINEMA_IMAGES.goldenWindow},
  {id: 'Slider left', label: 'Slider left', note: 'Short rail glide left', image: CINEMA_IMAGES.architecture},
  {id: 'Helicopter shot', label: 'Helicopter shot', note: 'High banking aerial glide', image: CINEMA_IMAGES.coastal},
];

export const INITIAL_COLOR_PALETTES: ColorPalettePreset[] = [
  // Classic Film Stocks & Blockbuster Looks
  {
    id: 'teal-and-orange',
    name: 'Teal & Orange',
    description: 'Classic film · Warm amber skin tones and highlights against deep cyan/teal shadows',
    swatches: ['#0B3954', '#087E8B', '#D97706', '#F59E0B'],
    thumbnail: CINEMA_IMAGES.coupe,
  },
  {
    id: 'kodak-2383',
    name: 'Kodak 2383',
    description: 'Classic film · Theatrical 35mm print look with rich neutral blacks, warm skin tones, and subtle cyan shadows',
    swatches: ['#14181F', '#2B4C59', '#C88A5B', '#F2D7B6'],
    thumbnail: CINEMA_IMAGES.goldenWindow,
  },
  {
    id: 'fuji-eterna-250d',
    name: 'Fuji Eterna 250D',
    description: 'Classic film · Soft contrast, muted pastel greens, and natural, slightly cool highlights',
    swatches: ['#1E2623', '#4A6B5D', '#9DB3A4', '#E8E4D9'],
    thumbnail: CINEMA_IMAGES.coastal,
  },
  {
    id: 'technicolor-3-strip',
    name: 'Technicolor 3-Strip',
    description: 'Classic film · Hyper-saturated, painterly primary reds, emerald greens, and cobalt blues',
    swatches: ['#8B1E24', '#1E5631', '#1B4965', '#E9B44C'],
    thumbnail: CINEMA_IMAGES.portrait,
  },
  {
    id: 'bleach-bypass',
    name: 'Bleach Bypass',
    description: 'Classic film · High-contrast, desaturated, gritty silver-retained look used in thrillers and war films',
    swatches: ['#121417', '#3A3F47', '#7A8085', '#C5C8C6'],
    thumbnail: CINEMA_IMAGES.architecture,
  },
  {
    id: 'vintage-70s-warmth',
    name: 'Vintage 70s Warmth',
    description: 'Classic film · Faded mustard yellows, burnt sienna, olive greens, and milky lifted blacks',
    swatches: ['#2A241E', '#5C6134', '#C27D38', '#E6C280'],
    thumbnail: CINEMA_IMAGES.goldenWindow,
  },
  // Sci-Fi, Cyberpunk & Night Looks
  {
    id: 'cyberpunk-neon',
    name: 'Cyberpunk Neon',
    description: 'Sci-Fi & Night · Deep midnight blacks with electric magenta, cyan, and acid-violet accents',
    swatches: ['#090A14', '#19183B', '#00F0FF', '#FF007F'],
    thumbnail: CINEMA_IMAGES.scifi,
  },
  {
    id: 'matrix-green',
    name: 'Matrix Green',
    description: 'Sci-Fi & Night · Sickly phosphor greens and deep charcoal blacks for tech/dystopian moods',
    swatches: ['#080F0A', '#13331F', '#2D7A47', '#8CF0A8'],
    thumbnail: CINEMA_IMAGES.scifi,
  },
  {
    id: 'moonlight-indigo',
    name: 'Moonlight Indigo',
    description: 'Sci-Fi & Night · Deep cobalt and navy shadows with crisp silver-blue rim highlights',
    swatches: ['#0A1128', '#1C315E', '#5C7AEA', '#D6E4F0'],
    thumbnail: CINEMA_IMAGES.silhouette,
  },
  {
    id: 'neon-noir',
    name: 'Neon Noir',
    description: 'Sci-Fi & Night · Pitch-black shadows pierced by crimson neon reds and wet asphalt blues',
    swatches: ['#0D0D12', '#1F2A44', '#A31621', '#FF2A54'],
    thumbnail: CINEMA_IMAGES.noir,
  },
  // Moody, Thriller & Indie Aesthetics
  {
    id: 'nordic-noir',
    name: 'Nordic Noir',
    description: 'Moody & Indie · Cold steel blues, slate greys, and muted overcast greens',
    swatches: ['#161B22', '#303D47', '#60727D', '#B8C4CC'],
    thumbnail: CINEMA_IMAGES.coastal,
  },
  {
    id: 'pastel-symmetry',
    name: 'Pastel Symmetry',
    description: 'Wes Anderson · Whimsical, soft-saturated pinks, butter yellows, and mint greens',
    swatches: ['#F2B5D4', '#F7D6E0', '#B2F7EF', '#F4D35E'],
    thumbnail: CINEMA_IMAGES.portrait,
  },
  {
    id: 'monochrome-high-contrast',
    name: 'Monochrome High-Contrast',
    description: 'Moody & Indie · Pure black-and-white with crushed shadows and stark silver highlights',
    swatches: ['#050505', '#2E2E2E', '#8C8C8C', '#F5F5F5'],
    thumbnail: CINEMA_IMAGES.silhouette,
  },
  {
    id: 'gothic-chiaroscuro',
    name: 'Gothic Chiaroscuro',
    description: 'Moody & Indie · Deep charcoal shadows, blood burgundy, and candlelit gold',
    swatches: ['#0E0A0C', '#4A121C', '#8C2F39', '#D4A373'],
    thumbnail: CINEMA_IMAGES.noir,
  },
  {
    id: 'overcast-indie',
    name: 'Overcast Indie',
    description: 'Moody & Indie · Flat, natural daylight with muted sage, dusty denim, and soft grey',
    swatches: ['#2B3033', '#5B6D6A', '#8D99AE', '#DCE1DE'],
    thumbnail: CINEMA_IMAGES.monolith,
  },
  // Natural, Warm & Atmospheric
  {
    id: 'golden-hour-glow',
    name: 'Golden Hour Glow',
    description: 'Natural & Warm · Warm honey, amber, and soft peach tones for sunset exteriors',
    swatches: ['#3D1E14', '#9E4725', '#E08E45', '#F9D5A7'],
    thumbnail: CINEMA_IMAGES.goldenWindow,
  },
  {
    id: 'desert-sepia',
    name: 'Desert Sepia',
    description: 'Natural & Warm · Dusty terracotta, bleached sand, and scorched ochre',
    swatches: ['#3B2618', '#8C532B', '#C99663', '#E8D5B7'],
    thumbnail: CINEMA_IMAGES.monolith,
  },
  {
    id: 'emerald-forest',
    name: 'Emerald Forest',
    description: 'Natural & Warm · Deep moss greens, damp bark browns, and cool misty highlights',
    swatches: ['#0F1F16', '#244732', '#4F775A', '#C8D6CE'],
    thumbnail: CINEMA_IMAGES.coastal,
  },
  {
    id: 'mediterranean-summer',
    name: 'Mediterranean Summer',
    description: 'Natural & Warm · Sun-drenched azure blues, terracotta orange, and crisp chalk white',
    swatches: ['#1D4E89', '#00B2CA', '#F79256', '#FBD1A2'],
    thumbnail: CINEMA_IMAGES.architecture,
  },
  {
    id: 'autumn-melancholy',
    name: 'Autumn Melancholy',
    description: 'Natural & Warm · Burnt rust, muted ochre, deep pine, and soft fog grey',
    swatches: ['#261C15', '#7F3B1F', '#C47B2B', '#B8B5AD'],
    thumbnail: CINEMA_IMAGES.coupe,
  },
];

export const INITIAL_LIGHTING_PRESETS: LightingPreset[] = [
  {
    id: 'auto',
    name: 'Auto',
    description: 'Model chooses balanced natural lighting',
    thumbnail: CINEMA_IMAGES.architecture,
  },
  {
    id: 'silhouette',
    name: 'Silhouette',
    description: 'Strong backlight carving crisp dark outlines',
    thumbnail: CINEMA_IMAGES.silhouette,
  },
  {
    id: 'practicals',
    name: 'Practicals',
    description: 'Motivated streetlamps & in-frame tungsten',
    thumbnail: CINEMA_IMAGES.coupe,
  },
  {
    id: 'window',
    name: 'Window',
    description: 'Directional side shafts through frame panes',
    thumbnail: CINEMA_IMAGES.portrait,
  },
  {
    id: 'overhead-fall',
    name: 'Overhead fall',
    description: 'Dramatic skylight pooling from directly above',
    thumbnail: CINEMA_IMAGES.scifi,
  },
  {
    id: 'golden-hour',
    name: 'Golden Hour',
    description: 'Low amber afternoon rays across shadow dust',
    thumbnail: CINEMA_IMAGES.goldenWindow,
  },
];

export const HERO_SHOWCASE_CARDS = [
  {
    src: CINEMA_IMAGES.noir,
    title: 'Midnight Study',
    meta: 'Noir · 35mm Anamorphic',
  },
  {
    src: CINEMA_IMAGES.goldenWindow,
    title: 'Golden Window',
    meta: 'Drama · f/1.4 Shallow',
  },
  {
    src: CINEMA_IMAGES.scifi,
    title: 'Orbital Corridor',
    meta: 'Sci-Fi · IMAX 70mm',
  },
];
