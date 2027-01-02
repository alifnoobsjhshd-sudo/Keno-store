export type NavCategory = 'Home' | 'Men' | 'Women' | 'Kids' | 'Sale';
export type SizeOption = 'XS' | 'S' | 'M' | 'L' | 'XL';

export interface HeroEdition {
  id: string;
  name: string;
  shortName: string;
  dropLabel: string;
  categoryLabel: string;
  wordLeft: string;
  wordRight: string;
  price: number;
  compareAtPrice?: number;
  fabricHex: string;
  collarHex: string;
  accentHex: string;
  secondaryAccentHex: string;
  printInkHex: string;
  shardHex: string;
  swatchBodyHex: string;
  swatchTrimHex: string;
  inspiration: string;
  fabricWeight: string;
  image: string;
  fit: string;
}

export interface ProductItem {
  id: string;
  name: string;
  category: Exclude<NavCategory, 'Home'>;
  subtitle: string;
  price: number;
  compareAtPrice?: number;
  material: string;
  fit: string;
  description: string;
  image: string;
  imageFilter?: string;
  tag?: string;
  colors: { name: string; hex: string }[];
  sizes: SizeOption[];
}

export interface CartItem {
  key: string;
  productId: string;
  name: string;
  colorName: string;
  colorHex: string;
  size: SizeOption;
  price: number;
  image: string;
  quantity: number;
}

export const KENO_LOGO_URL = '/assets/aistudio/KenoStores__2__40bad606.webp';

export const HERO_DUAL_IMAGES = {
  night: '/assets/aistudio/Gemini_Generated_Image_0287161e89e1ec56_8ea81c02.jpeg',
  day: '/assets/aistudio/Gemini_Generated_Image_899ab9bff79e48cf_dd7d915a.jpeg',
};

export const HERO_FEATURED_SHIRT: ProductItem = {
  id: 'keno-varsity-k-shirt',
  name: 'Keno Varsity K Shirt',
  category: 'Men',
  subtitle: 'Relaxed Cotton-Linen',
  price: 84,
  material: '65% Organic Cotton, 35% Breathable Linen',
  fit: 'Relaxed Drop Shoulder',
  description:
    'Crisp pearl-white coastal button-up finished with an oversized collegiate K back emblem. Tailored for easy layering from bright daylight horizons through twilight.',
  image: HERO_DUAL_IMAGES.day,
  tag: 'Drop 01',
  colors: [
    { name: 'Pearl White', hex: '#f8f8fb' },
    { name: 'Twilight Slate', hex: '#2e2938' },
  ],
  sizes: ['XS', 'S', 'M', 'L', 'XL'],
};

export interface ClothModelSpec {
  id: string;
  name: string;
  category: string;
  price: number;
  summary: string;
  modelUrl: string;
  sizeLabel: string;
  colorName: string;
  colorHex: string;
  image: string;
}

export const CLOTH_3D_MODELS: ClothModelSpec[] = [
  {
    id: 'studio-tee',
    name: 'Studio Tee',
    category: 'T-Shirt',
    price: 58,
    summary: 'Classic structured cotton jersey tee with subtle textured surface finish.',
    modelUrl: '/assets/models/studio_tee.glb',
    sizeLabel: '240gsm Cotton',
    colorName: 'Studio Slate',
    colorHex: '#64748b',
    image: '/src/assets/images/keno_tee_pearl_white_1798602948218.jpg',
  },
  {
    id: 'azure-polo',
    name: 'Azure Polo',
    category: 'Polo Shirt',
    price: 72,
    summary: 'Short-sleeve collared polo with sky-blue trim, placket buttons, and crisp cuffs.',
    modelUrl: '/assets/models/azure_polo.glb',
    sizeLabel: '220gsm Pique',
    colorName: 'Sky Azure',
    colorHex: '#4496d4',
    image: HERO_DUAL_IMAGES.day,
  },
  {
    id: 'knit-hoodie',
    name: 'Studio Knit Hoodie',
    category: 'Hoodie',
    price: 124,
    summary: 'Textured heavyweight knit pullover hoodie with structured hood and relaxed drop shoulders.',
    modelUrl: '/assets/models/hoodie.glb',
    sizeLabel: '440gsm Knit Fleece',
    colorName: 'Studio Knit',
    colorHex: '#475569',
    image: '/src/assets/images/keno_hoodie_blush_1798602949957.jpg',
  },
  {
    id: 'contour-tee',
    name: 'Contour Tee',
    category: 'Athletic Tee',
    price: 62,
    summary: 'Clean sculpted silhouette engineered for effortless movement and breathability.',
    modelUrl: '/assets/models/contour_tee.glb',
    sizeLabel: '200gsm Knit',
    colorName: 'Pearl Mist',
    colorHex: '#cbd5e1',
    image: '/src/assets/images/keno_tee_rose_editorial_1798602950048.jpg',
  },
  {
    id: 'heavyweight-tee',
    name: 'Heavyweight Tee',
    category: 'Oversized Tee',
    price: 68,
    summary: 'High-detail boxy tee draped in soft heavyweight cotton with thick collar ribbing.',
    modelUrl: '/assets/models/heavyweight_tee.glb',
    sizeLabel: '280gsm Organic',
    colorName: 'Alabaster',
    colorHex: '#e5e7eb',
    image: '/src/assets/images/keno_tee_pearl_white_1798602948218.jpg',
  },
];

export const ATELIER_IMAGE_URL =
  '/src/assets/images/keno_atelier_fabric_1798602950071.jpg';

const IMG_ROSE_TEE =
  '/src/assets/images/keno_tee_rose_editorial_1798602950048.jpg';
const IMG_PEARL_TEE =
  '/src/assets/images/keno_tee_pearl_white_1798602948218.jpg';
const IMG_BLUSH_HOODIE =
  '/src/assets/images/keno_hoodie_blush_1798602949957.jpg';
const IMG_BERRY_CREW =
  '/src/assets/images/keno_crewneck_berry_1798602951710.jpg';

export const HERO_EDITIONS: HeroEdition[] = [
  {
    id: 'keno-rose-bloom',
    name: 'Keno Rose Bloom Tee',
    shortName: 'Rose Bloom',
    dropLabel: '2026 Drop',
    categoryLabel: 'Heavyweight Cotton Tee',
    wordLeft: 'Keno',
    wordRight: 'Wear',
    price: 64,
    fabricHex: '#f6d1de',
    collarHex: '#ecbdd0',
    accentHex: '#e11d74',
    secondaryAccentHex: '#8b2fc9',
    printInkHex: '#18181b',
    shardHex: '#e11d74',
    swatchBodyHex: '#f3bfd2',
    swatchTrimHex: '#e11d74',
    inspiration:
      'Cut from 280gsm combed organic cotton with a structured drop shoulder and pigment-dyed blush finish built to soften with every wear.',
    fabricWeight: '280gsm Organic Cotton',
    image: IMG_ROSE_TEE,
    fit: 'Relaxed Boxy Fit',
  },
  {
    id: 'keno-pearl-white',
    name: 'Keno Pearl Studio Tee',
    shortName: 'Pearl White',
    dropLabel: 'Signature Core',
    categoryLabel: 'Essential Jersey Tee',
    wordLeft: 'Keno',
    wordRight: 'Pure',
    price: 58,
    fabricHex: '#fbf8fa',
    collarHex: '#f3eaef',
    accentHex: '#e11d74',
    secondaryAccentHex: '#a855f7',
    printInkHex: '#18181b',
    shardHex: '#f472b6',
    swatchBodyHex: '#ffffff',
    swatchTrimHex: '#e11d74',
    inspiration:
      'Crisp optical pearl white balanced with a subtle rose-stitched neck seam. Pre-shrunk knit holds its architectural drape wash after wash.',
    fabricWeight: '260gsm Combed Jersey',
    image: IMG_PEARL_TEE,
    fit: 'Tailored Relaxed Fit',
  },
  {
    id: 'keno-petal-magenta',
    name: 'Keno Berry Pulse Tee',
    shortName: 'Berry Pulse',
    dropLabel: 'Limited Run',
    categoryLabel: 'Heavyweight Cotton Tee',
    wordLeft: 'Keno',
    wordRight: 'Edge',
    price: 68,
    compareAtPrice: 82,
    fabricHex: '#d64180',
    collarHex: '#be316d',
    accentHex: '#fdf2f8',
    secondaryAccentHex: '#f9a8d4',
    printInkHex: '#ffffff',
    shardHex: '#9333ea',
    swatchBodyHex: '#d64180',
    swatchTrimHex: '#701a75',
    inspiration:
      'Bold berry-magenta pigment bath paired with luminous pearl embroidery. Engineered with reinforced double-needle hems for everyday structure.',
    fabricWeight: '280gsm Heavy Jersey',
    image: IMG_BERRY_CREW,
    fit: 'Relaxed Boxy Fit',
  },
  {
    id: 'keno-orchid-mist',
    name: 'Keno Orchid Mist Tee',
    shortName: 'Orchid Mist',
    dropLabel: 'Atelier Series',
    categoryLabel: 'Washed Soft Tee',
    wordLeft: 'Keno',
    wordRight: 'Soft',
    price: 62,
    fabricHex: '#dfd0ef',
    collarHex: '#cbb5e4',
    accentHex: '#9333ea',
    secondaryAccentHex: '#ec4899',
    printInkHex: '#2e1065',
    shardHex: '#c026d3',
    swatchBodyHex: '#d7c2ec',
    swatchTrimHex: '#9333ea',
    inspiration:
      'Inspired by the translucent violet ribbon of the Keno monogram. Enzyme-washed for a velvety hand feel without sacrificing weight.',
    fabricWeight: '265gsm Enzyme Cotton',
    image: IMG_ROSE_TEE,
    fit: 'Dropped Shoulder Fit',
  },
  {
    id: 'keno-obsidian-rose',
    name: 'Keno Noir Rose Tee',
    shortName: 'Noir Rose',
    dropLabel: 'Night Capsule',
    categoryLabel: 'Graphic Studio Tee',
    wordLeft: 'Keno',
    wordRight: 'Noir',
    price: 72,
    fabricHex: '#27242a',
    collarHex: '#1b181e',
    accentHex: '#f472b6',
    secondaryAccentHex: '#c084fc',
    printInkHex: '#fdf2f8',
    shardHex: '#ec4899',
    swatchBodyHex: '#27242a',
    swatchTrimHex: '#f472b6',
    inspiration:
      'Deep obsidian charcoal lit up by neon-rose Keno chest artwork. A sharp evening anchor designed to pair with crisp denim or soft fleece.',
    fabricWeight: '300gsm Heavy Cotton',
    image: IMG_BLUSH_HOODIE,
    fit: 'Oversized Boxy Fit',
  },
];

export const COLLECTION_PRODUCTS: ProductItem[] = [
  {
    id: 'prod-rose-tee',
    name: 'Sculpt Heavyweight Tee',
    category: 'Women',
    subtitle: '280gsm Organic Cotton',
    price: 64,
    material: '100% Combed Organic Cotton',
    fit: 'Relaxed Drop Shoulder',
    description:
      'Our flagship boxy silhouette finished in a soft blush pigment dye with a thick 2.8cm ribbed crewneck collar that never loses tension.',
    image: IMG_ROSE_TEE,
    tag: 'Bestseller',
    colors: [
      { name: 'Rose Bloom', hex: '#f2c1d1' },
      { name: 'Pearl White', hex: '#f8f5f6' },
      { name: 'Noir Rose', hex: '#27242a' },
    ],
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
  },
  {
    id: 'prod-pearl-tee',
    name: 'Pearl Seam Core Tee',
    category: 'Men',
    subtitle: '260gsm Combed Jersey',
    price: 58,
    material: '100% Long-Staple Cotton',
    fit: 'Tailored Relaxed',
    description:
      'Pure alabaster jersey accented with a delicate blush-pink interior neck tape and subtle twin-needle topstitching across the shoulders.',
    image: IMG_PEARL_TEE,
    colors: [
      { name: 'Pearl White', hex: '#f8f5f6' },
      { name: 'Rose Bloom', hex: '#f2c1d1' },
      { name: 'Orchid Mist', hex: '#d7c2ec' },
    ],
    sizes: ['S', 'M', 'L', 'XL'],
  },
  {
    id: 'prod-blush-hoodie',
    name: 'Atelier Fleece Hoodie',
    category: 'Women',
    subtitle: '420gsm Brushed Fleece',
    price: 118,
    material: '85% Organic Cotton, 15% Recycled Poly',
    fit: 'Oversized Structured',
    description:
      'Double-lined hood without bulky hardware, matte metal cord tips, and a deep front pocket engineered to hold crisp proportions.',
    image: IMG_BLUSH_HOODIE,
    tag: 'New Arrival',
    colors: [
      { name: 'Dusty Rose', hex: '#d48d9b' },
      { name: 'Pearl White', hex: '#f8f5f6' },
      { name: 'Berry Pulse', hex: '#a8446c' },
    ],
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
  },
  {
    id: 'prod-berry-crew',
    name: 'Berry Garment-Dyed Crew',
    category: 'Men',
    subtitle: '400gsm Loopback Terry',
    price: 94,
    compareAtPrice: 115,
    material: '100% French Terry Cotton',
    fit: 'Relaxed Boxy',
    description:
      'Deep berry magenta sweatshirt washed for nuanced highs and lows along the rib seams. Built for effortless layering between seasons.',
    image: IMG_BERRY_CREW,
    tag: 'Sale',
    colors: [
      { name: 'Berry Pulse', hex: '#9e4167' },
      { name: 'Orchid Mist', hex: '#cbb5e4' },
    ],
    sizes: ['S', 'M', 'L', 'XL'],
  },
  {
    id: 'prod-mini-pearl-tee',
    name: 'Junior Pearl Studio Tee',
    category: 'Kids',
    subtitle: '220gsm Soft Jersey',
    price: 38,
    material: '100% Organic Soft-Touch Cotton',
    fit: 'Easy Everyday Fit',
    description:
      'Scaled-down edition of our signature pearl white tee with tagless printed neck care details and extra-soft brushed cotton jersey.',
    image: IMG_PEARL_TEE,
    imageFilter: 'brightness(1.03) saturate(1.06)',
    colors: [
      { name: 'Pearl White', hex: '#f8f5f6' },
      { name: 'Petal Pink', hex: '#f5c2d7' },
    ],
    sizes: ['XS', 'S', 'M', 'L'],
  },
  {
    id: 'prod-sale-rose-crew',
    name: 'Studio Reserve Pullover',
    category: 'Sale',
    subtitle: '380gsm Midweight Fleece',
    price: 76,
    compareAtPrice: 108,
    material: '100% Combed Cotton Fleece',
    fit: 'Relaxed Cropped',
    description:
      'Last-batch archive coloring of our signature relaxed crewneck featuring extra-wide ribbed cuffs and gentle drop shoulders.',
    image: IMG_ROSE_TEE,
    imageFilter: 'saturate(1.16) contrast(1.02)',
    tag: '30% Off',
    colors: [
      { name: 'Rose Bloom', hex: '#f2c1d1' },
      { name: 'Berry Pulse', hex: '#a8446c' },
    ],
    sizes: ['XS', 'S', 'M', 'L'],
  },
];

export const FREE_SHIPPING_THRESHOLD = 120;
