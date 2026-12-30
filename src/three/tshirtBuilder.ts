import * as THREE from 'three';
import type { HeroEdition } from '../data/catalog';

export interface TShirtRig {
  root: THREE.Group;
  garmentGroup: THREE.Group;
  shardsGroup: THREE.Group;
  shadowMesh: THREE.Mesh;
  fabricMaterial: THREE.MeshPhysicalMaterial;
  collarMaterial: THREE.MeshPhysicalMaterial;
  hemMaterial: THREE.MeshPhysicalMaterial;
  interiorMaterial: THREE.MeshStandardMaterial;
  frontPrintMaterial: THREE.MeshStandardMaterial;
  backPrintMaterial: THREE.MeshStandardMaterial;
  shardMaterials: THREE.MeshPhysicalMaterial[];
  updateArtwork: (edition: HeroEdition, maxAnisotropy: number) => void;
  setTargetColors: (edition: HeroEdition) => void;
  stepColorLerp: (alpha: number) => boolean;
  dispose: () => void;
}

/**
 * Generates a subtle procedural cotton jersey knit normal/bump & roughness texture.
 * All data maps remain in linear color space (NoColorSpace).
 */
function createCottonWeaveTextures(maxAnisotropy: number): {
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  ribBumpMap: THREE.CanvasTexture;
} {
  const size = 256;

  // Jersey knit bump map
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  const imgData = bCtx.getImageData(0, 0, size, size);
  const d = imgData.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Subtle jersey V-loop pattern + fine yarn grain
      const u = (x % 4) / 4;
      const v = (y % 6) / 6;
      const chevron = Math.sin((u + (y % 2 === 0 ? v : 1 - v)) * Math.PI * 2) * 14;
      const micro = Math.sin(x * 1.57) * Math.cos(y * 1.04) * 10;
      const grain = (Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
      const val = THREE.MathUtils.clamp(128 + chevron + micro + (grain - 0.5) * 14, 0, 255);
      const idx = (y * size + x) * 4;
      d[idx] = val;
      d[idx + 1] = val;
      d[idx + 2] = val;
      d[idx + 3] = 255;
    }
  }
  bCtx.putImageData(imgData, 0, 0);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(6, 7);
  bumpMap.anisotropy = maxAnisotropy;

  // Soft roughness variation map
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  rCtx.fillStyle = '#e5e5e5';
  rCtx.fillRect(0, 0, size, size);
  const rData = rCtx.getImageData(0, 0, size, size);
  const rd = rData.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const weave = 225 + Math.sin(x * 0.9) * Math.cos(y * 0.7) * 14;
      const val = THREE.MathUtils.clamp(weave, 195, 250);
      rd[idx] = val;
      rd[idx + 1] = val;
      rd[idx + 2] = val;
      rd[idx + 3] = 255;
    }
  }
  rCtx.putImageData(rData, 0, 0);
  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(6, 7);
  roughnessMap.anisotropy = maxAnisotropy;

  // Vertical rib knit bump map for crewneck collar & cuffs
  const ribCanvas = document.createElement('canvas');
  ribCanvas.width = 128;
  ribCanvas.height = 64;
  const ribCtx = ribCanvas.getContext('2d')!;
  for (let x = 0; x < 128; x++) {
    const shade = Math.round(128 + Math.sin((x / 128) * Math.PI * 2 * 24) * 70);
    ribCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ribCtx.fillRect(x, 0, 1, 64);
  }
  const ribBumpMap = new THREE.CanvasTexture(ribCanvas);
  ribBumpMap.wrapS = THREE.RepeatWrapping;
  ribBumpMap.wrapT = THREE.RepeatWrapping;
  ribBumpMap.repeat.set(4, 1);
  ribBumpMap.anisotropy = maxAnisotropy;

  return { bumpMap, roughnessMap, ribBumpMap };
}

/**
 * Generates a soft radial ground shadow texture beneath the floating garment.
 */
function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 8, 128, 128, 120);
  grad.addColorStop(0, 'rgba(131, 24, 67, 0.24)');
  grad.addColorStop(0.45, 'rgba(24, 24, 27, 0.10)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Draws a crisp stylized overlapping Keno "K" ribbon emblem (inspired by the user's logo)
 * onto a Canvas2D context.
 */
function drawKenoMonogram(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  primaryHex: string,
  secondaryHex: string,
  strokeHex: string
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.globalAlpha = 0.96;

  // Vertical left petal pill
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(-36, 0, 20, 74, -0.04, 0, Math.PI * 2);
  ctx.fillStyle = primaryHex;
  ctx.globalAlpha = 0.9;
  ctx.fill();
  ctx.lineWidth = 3.2;
  ctx.strokeStyle = strokeHex;
  ctx.globalAlpha = 0.4;
  ctx.stroke();
  ctx.restore();

  // Upper diagonal violet/rose wing
  ctx.save();
  ctx.translate(14, -22);
  ctx.rotate(0.76);
  ctx.beginPath();
  ctx.ellipse(0, 0, 20, 62, 0, 0, Math.PI * 2);
  ctx.fillStyle = secondaryHex;
  ctx.globalAlpha = 0.85;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = strokeHex;
  ctx.globalAlpha = 0.35;
  ctx.stroke();
  ctx.restore();

  // Lower diagonal overlapping wing
  ctx.save();
  ctx.translate(18, 28);
  ctx.rotate(-0.74);
  ctx.beginPath();
  ctx.ellipse(0, 0, 19, 60, 0, 0, Math.PI * 2);
  ctx.fillStyle = secondaryHex;
  ctx.globalAlpha = 0.72;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = strokeHex;
  ctx.globalAlpha = 0.3;
  ctx.stroke();
  ctx.restore();

  // Specular highlight streak on left ribbon
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(-41, -18, 5.5, 28, -0.04, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.globalAlpha = 0.32;
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

/**
 * Generates front chest graphic artwork CanvasTexture tailored to the selected edition.
 */
function createFrontPrintTexture(edition: HeroEdition, maxAnisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  // Subtle horizontal fine architectural rule
  ctx.strokeStyle = edition.printInkHex;
  ctx.globalAlpha = 0.16;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(220, 210);
  ctx.lineTo(804, 210);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Stylized Keno ribbon monogram
  drawKenoMonogram(
    ctx,
    512,
    430,
    2.15,
    edition.accentHex,
    edition.secondaryAccentHex,
    edition.printInkHex
  );

  // Bold minimal wordmark
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = edition.printInkHex;
  ctx.font = 'italic 900 108px "Archivo", sans-serif';
  ctx.fillText('KENO', 512, 675);

  // Clean subtitle & edition descriptor
  ctx.font = '600 28px "Plus Jakarta Sans", sans-serif';
  ctx.globalAlpha = 0.85;
  ctx.fillText('STUDIO · 2026 DROP', 512, 745);

  // Crisp accent bar
  ctx.globalAlpha = 1;
  ctx.fillStyle = edition.accentHex;
  ctx.fillRect(442, 785, 140, 8);

  // Subtle micro line
  ctx.fillStyle = edition.printInkHex;
  ctx.globalAlpha = 0.55;
  ctx.font = '500 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(edition.shortName.toUpperCase() + ' EDITION', 512, 835);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates back-neck crisp monogram graphic artwork.
 */
function createBackPrintTexture(edition: HeroEdition, maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  drawKenoMonogram(
    ctx,
    256,
    205,
    1.05,
    edition.accentHex,
    edition.secondaryAccentHex,
    edition.printInkHex
  );

  ctx.textAlign = 'center';
  ctx.fillStyle = edition.printInkHex;
  ctx.font = '700 32px "Plus Jakarta Sans", sans-serif';
  ctx.globalAlpha = 0.8;
  ctx.fillText('KENO STORE', 256, 338);

  ctx.font = '500 20px "Plus Jakarta Sans", sans-serif';
  ctx.globalAlpha = 0.5;
  ctx.fillText('280 GSM ORGANIC COTTON', 256, 376);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates woven interior neck size label texture.
 */
function createNeckLabelTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fcf6f8';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#f2bfd3';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 240, 112);

  ctx.fillStyle = '#18181b';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'italic 800 38px "Archivo", sans-serif';
  ctx.fillText('KENO', 128, 52);

  ctx.fillStyle = '#e11d74';
  ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('STUDIO · M', 128, 90);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Shared torso surface evaluator so torso, collar, hem, and chest prints stay seamlessly aligned.
 */
function evalTorsoPoint(u: number, v: number, target: THREE.Vector3, radialOffset = 0): void {
  // u in [0, 1] maps to theta in [0, 2pi]; theta = 0 is front center (+Z)
  const theta = u * Math.PI * 2;
  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta);

  // Smooth boxy streetwear silhouette widths & depths
  const bottomY = -1.16;
  const shoulderBaseY = 1.06;

  // Width profile: gentle boxy flare at chest, subtle waist taper, structured hem
  const waistTaper = Math.exp(-Math.pow((v - 0.38) / 0.28, 2)) * 0.055;
  const chestFullness = Math.exp(-Math.pow((v - 0.72) / 0.24, 2)) * 0.06;
  const shoulderFlare = Math.pow(Math.max(0, v - 0.62) / 0.38, 1.4) * 0.085;
  let halfWidth = 0.74 - waistTaper + chestFullness + shoulderFlare;

  // Smooth narrowing right at top neck opening when v approaches 1
  const neckBlend = Math.pow(Math.max(0, v - 0.85) / 0.15, 1.7);
  halfWidth = THREE.MathUtils.lerp(halfWidth, 0.305, neckBlend);

  // Depth profile: natural athletic chest fullness, flatter back waist
  const bustCurve = Math.exp(-Math.pow((v - 0.68) / 0.26, 2)) * 0.085 * Math.max(0, cosT);
  const upperBackCurve = Math.exp(-Math.pow((v - 0.74) / 0.26, 2)) * 0.045 * Math.max(0, -cosT);
  let halfDepth = 0.275 + bustCurve + upperBackCurve;
  // Slightly flatten belly & hem profile while keeping organic volume
  halfDepth = THREE.MathUtils.lerp(halfDepth, 0.225, neckBlend);

  // Superellipse cross-section for crisp tailored front/back planes & soft rounded side seams
  const shapeExp = THREE.MathUtils.lerp(0.76, 0.96, neckBlend);
  const xBase = Math.sign(sinT) * Math.pow(Math.abs(sinT), shapeExp) * halfWidth;
  const zBase = Math.sign(cosT) * Math.pow(Math.abs(cosT), shapeExp) * halfDepth;

  // Height curve with sloped shoulders & sculpted front/back crewneck cutout
  let yTop = shoulderBaseY;
  const shoulderSlope = Math.abs(sinT) * 0.11;
  // Neck dip only opens smoothly inside the neck collar region
  const frontNeckDip = Math.pow(Math.max(0, cosT), 1.7) * 0.22;
  const backNeckDip = Math.pow(Math.max(0, -cosT), 2.1) * 0.065;
  yTop = shoulderBaseY - (shoulderSlope * (1 - neckBlend * 0.8)) - (frontNeckDip + backNeckDip) * Math.pow(v, 5);

  // Natural subtle hem curve (very slight downward dip front/back like real cut tee)
  const yBottom = bottomY - Math.pow(Math.abs(cosT), 2) * 0.025;
  const y = THREE.MathUtils.lerp(yBottom, yTop, v);

  // Subtle natural heavyweight cotton drape folds (stronger near bottom hem)
  const foldStrength = Math.pow(1 - v, 1.35) * 0.028 + Math.exp(-Math.pow((v - 0.42) / 0.22, 2)) * 0.011;
  const fold =
    Math.sin(theta * 5.0 + v * 1.4) * foldStrength * 0.65 +
    Math.cos(theta * 3.0 - v * 2.1) * foldStrength * 0.5 +
    Math.sin(theta * 8.0 + 0.6) * foldStrength * 0.22;

  const outwardX = sinT;
  const outwardZ = cosT;

  target.set(
    xBase + outwardX * (fold + radialOffset),
    y,
    zBase + outwardZ * (fold + radialOffset)
  );
}

/**
 * Evaluates a point along the outer/inner neckline contour for the ribbed collar band.
 */
function evalNecklinePoint(u: number, target: THREE.Vector3): void {
  evalTorsoPoint(u, 1.0, target, 0);
}

/**
 * Builds the parametric torso BufferGeometry with outer & clean inward thickness lip.
 */
function buildTorsoGeometry(): THREE.BufferGeometry {
  const segU = 84;
  const segV = 48;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const p = new THREE.Vector3();

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      evalTorsoPoint(u, v, p, 0);
      positions.push(p.x, p.y, p.z);
      uvs.push(u, v);
    }
  }

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * (segU + 1) + iu;
      const b = a + 1;
      const c = (iv + 1) * (segU + 1) + iu;
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a slightly recessed shoulder yoke / chest cap filling the smooth transition between
 * neck opening and sleeve armholes so there are zero visual gaps from any top angle.
 */
function buildInnerTorsoShell(): THREE.BufferGeometry {
  const segU = 60;
  const segV = 24;
  const positions: number[] = [];
  const indices: number[] = [];
  const p = new THREE.Vector3();

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      evalTorsoPoint(u, v, p, -0.022);
      positions.push(p.x, p.y, p.z);
    }
  }

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * (segU + 1) + iu;
      const b = a + 1;
      const c = (iv + 1) * (segU + 1) + iu;
      const d = c + 1;
      // Flip winding for inside surface visibility
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a sculpted curved crewneck ribbed collar tracing the exact torso neckline.
 */
function buildRibbedCollarGeometry(): THREE.BufferGeometry {
  const segU = 72;
  const segRing = 18;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const center = new THREE.Vector3();

  for (let iu = 0; iu <= segU; iu++) {
    const u = iu / segU;
    const theta = u * Math.PI * 2;
    evalNecklinePoint(u, center);

    const outDir = new THREE.Vector3(Math.sin(theta), 0.14, Math.cos(theta)).normalize();
    const upDir = new THREE.Vector3(0, 1, 0);

    for (let ir = 0; ir <= segRing; ir++) {
      const rv = ir / segRing;
      const phi = rv * Math.PI * 2;
      // Thick upright rib band profile (taller vertically than thick radially)
      const radOut = Math.cos(phi) * 0.036;
      const radUp = Math.sin(phi) * 0.072;

      const x = center.x + outDir.x * radOut;
      const y = center.y + 0.038 + upDir.y * radUp + outDir.y * radOut;
      const z = center.z + outDir.z * radOut;

      positions.push(x, y, z);
      uvs.push(u * 4, rv);
    }
  }

  for (let iu = 0; iu < segU; iu++) {
    for (let ir = 0; ir < segRing; ir++) {
      const a = iu * (segRing + 1) + ir;
      const b = (iu + 1) * (segRing + 1) + ir;
      const c = iu * (segRing + 1) + (ir + 1);
      const d = (iu + 1) * (segRing + 1) + (ir + 1);
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a subtle double-needle bottom hem band tracing the exact bottom curve of the torso.
 */
function buildBottomHemGeometry(): THREE.BufferGeometry {
  const segU = 72;
  const segRing = 12;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const center = new THREE.Vector3();

  for (let iu = 0; iu <= segU; iu++) {
    const u = iu / segU;
    const theta = u * Math.PI * 2;
    evalTorsoPoint(u, 0.025, center, 0.008);
    const outDir = new THREE.Vector3(Math.sin(theta), 0, Math.cos(theta)).normalize();

    for (let ir = 0; ir <= segRing; ir++) {
      const rv = ir / segRing;
      const phi = rv * Math.PI * 2;
      const rOut = Math.cos(phi) * 0.015;
      const rUp = Math.sin(phi) * 0.044;
      positions.push(center.x + outDir.x * rOut, center.y + rUp, center.z + outDir.z * rOut);
      uvs.push(u * 4, rv);
    }
  }

  for (let iu = 0; iu < segU; iu++) {
    for (let ir = 0; ir < segRing; ir++) {
      const a = iu * (segRing + 1) + ir;
      const b = (iu + 1) * (segRing + 1) + ir;
      const c = iu * (segRing + 1) + (ir + 1);
      const d = (iu + 1) * (segRing + 1) + (ir + 1);
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds one sculpted drop-shoulder short sleeve seamlessly nested into the torso shoulder.
 */
function buildSleeveGeometry(side: -1 | 1): {
  outer: THREE.BufferGeometry;
  cuff: THREE.BufferGeometry;
  innerCap: THREE.BufferGeometry;
} {
  const segLen = 28;
  const segRad = 44;

  // Spine path curving gently outward and downward like a relaxed heavyweight tee sleeve
  const spine = new THREE.CatmullRomCurve3([
    new THREE.Vector3(side * 0.56, 0.72, 0.0),
    new THREE.Vector3(side * 0.80, 0.65, 0.01),
    new THREE.Vector3(side * 1.06, 0.45, 0.025),
    new THREE.Vector3(side * 1.24, 0.24, 0.03),
  ]);

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const tangent = new THREE.Vector3();
  const upRef = new THREE.Vector3(0, 1, 0);
  const binormal = new THREE.Vector3();
  const normal = new THREE.Vector3();

  for (let il = 0; il <= segLen; il++) {
    const t = il / segLen;
    const pt = spine.getPoint(t);
    spine.getTangent(t, tangent).normalize();

    binormal.crossVectors(tangent, upRef).normalize();
    normal.crossVectors(binormal, tangent).normalize();

    // Slightly taller elliptical shoulder socket tapering cleanly to relaxed sleeve opening
    const rVert = THREE.MathUtils.lerp(0.285, 0.235, Math.pow(t, 0.85));
    const rDepth = THREE.MathUtils.lerp(0.235, 0.215, t);

    for (let ir = 0; ir <= segRad; ir++) {
      const u = ir / segRad;
      const phi = u * Math.PI * 2;
      const fold = Math.sin(phi * 4 + t * 2.5) * 0.012 * t;
      const x =
        pt.x +
        normal.x * (Math.cos(phi) * (rVert + fold)) +
        binormal.x * (Math.sin(phi) * (rDepth + fold));
      const y =
        pt.y +
        normal.y * (Math.cos(phi) * (rVert + fold)) +
        binormal.y * (Math.sin(phi) * (rDepth + fold));
      const z =
        pt.z +
        normal.z * (Math.cos(phi) * (rVert + fold)) +
        binormal.z * (Math.sin(phi) * (rDepth + fold));
      positions.push(x, y, z);
      uvs.push(u * 2, t);
    }
  }

  for (let il = 0; il < segLen; il++) {
    for (let ir = 0; ir < segRad; ir++) {
      const a = il * (segRad + 1) + ir;
      const b = a + 1;
      const c = (il + 1) * (segRad + 1) + ir;
      const d = c + 1;
      if (side === 1) {
        indices.push(a, c, b);
        indices.push(b, c, d);
      } else {
        indices.push(a, b, c);
        indices.push(b, d, c);
      }
    }
  }

  const outer = new THREE.BufferGeometry();
  outer.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  outer.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  outer.setIndex(indices);
  outer.computeVertexNormals();

  // Rolled double-stitched cuff band at the sleeve opening (t = 0.96)
  const endPt = spine.getPoint(0.96);
  spine.getTangent(0.96, tangent).normalize();
  binormal.crossVectors(tangent, upRef).normalize();
  normal.crossVectors(binormal, tangent).normalize();

  const cuffPositions: number[] = [];
  const cuffUvs: number[] = [];
  const cuffIndices: number[] = [];
  const cSegU = 44;
  const cSegR = 12;

  for (let iu = 0; iu <= cSegU; iu++) {
    const u = iu / cSegU;
    const phi = u * Math.PI * 2;
    const fold = Math.sin(phi * 4 + 2.4) * 0.011;
    const cx =
      endPt.x +
      normal.x * (Math.cos(phi) * (0.236 + fold)) +
      binormal.x * (Math.sin(phi) * (0.216 + fold));
    const cy =
      endPt.y +
      normal.y * (Math.cos(phi) * (0.236 + fold)) +
      binormal.y * (Math.sin(phi) * (0.216 + fold));
    const cz =
      endPt.z +
      normal.z * (Math.cos(phi) * (0.236 + fold)) +
      binormal.z * (Math.sin(phi) * (0.216 + fold));
    const outRad = new THREE.Vector3(
      normal.x * Math.cos(phi) + binormal.x * Math.sin(phi),
      normal.y * Math.cos(phi) + binormal.y * Math.sin(phi),
      normal.z * Math.cos(phi) + binormal.z * Math.sin(phi)
    ).normalize();

    for (let ir = 0; ir <= cSegR; ir++) {
      const rv = ir / cSegR;
      const theta = rv * Math.PI * 2;
      const rOut = Math.cos(theta) * 0.014;
      const rLen = Math.sin(theta) * 0.042;
      cuffPositions.push(
        cx + outRad.x * rOut + tangent.x * rLen,
        cy + outRad.y * rOut + tangent.y * rLen,
        cz + outRad.z * rOut + tangent.z * rLen
      );
      cuffUvs.push(u * 2, rv);
    }
  }

  for (let iu = 0; iu < cSegU; iu++) {
    for (let ir = 0; ir < cSegR; ir++) {
      const a = iu * (cSegR + 1) + ir;
      const b = (iu + 1) * (cSegR + 1) + ir;
      const c = iu * (cSegR + 1) + (ir + 1);
      const d = (iu + 1) * (cSegR + 1) + (ir + 1);
      cuffIndices.push(a, b, c);
      cuffIndices.push(b, d, c);
    }
  }

  const cuff = new THREE.BufferGeometry();
  cuff.setAttribute('position', new THREE.Float32BufferAttribute(cuffPositions, 3));
  cuff.setAttribute('uv', new THREE.Float32BufferAttribute(cuffUvs, 2));
  cuff.setIndex(cuffIndices);
  cuff.computeVertexNormals();

  // Recessed shadow cap inside sleeve end so peering inside shows realistic dark fabric depth
  const capPositions: number[] = [];
  const capIndices: number[] = [];
  const capCenter = spine.getPoint(0.76);
  capPositions.push(capCenter.x, capCenter.y, capCenter.z);
  const rimPt = spine.getPoint(0.92);
  for (let ir = 0; ir <= 24; ir++) {
    const phi = (ir / 24) * Math.PI * 2;
    capPositions.push(
      rimPt.x + normal.x * Math.cos(phi) * 0.225 + binormal.x * Math.sin(phi) * 0.205,
      rimPt.y + normal.y * Math.cos(phi) * 0.225 + binormal.y * Math.sin(phi) * 0.205,
      rimPt.z + normal.z * Math.cos(phi) * 0.225 + binormal.z * Math.sin(phi) * 0.205
    );
  }
  for (let ir = 1; ir <= 24; ir++) {
    capIndices.push(0, ir, ir + 1);
  }
  const innerCap = new THREE.BufferGeometry();
  innerCap.setAttribute('position', new THREE.Float32BufferAttribute(capPositions, 3));
  innerCap.setIndex(capIndices);
  innerCap.computeVertexNormals();

  return { outer, cuff, innerCap };
}

/**
 * Builds a curved decal patch conforming precisely to the torso front or back surface.
 */
function buildCurvedPrintPatch(
  uStart: number,
  uEnd: number,
  vStart: number,
  vEnd: number,
  offset = 0.009
): THREE.BufferGeometry {
  const segU = 28;
  const segV = 24;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const p = new THREE.Vector3();

  for (let iv = 0; iv <= segV; iv++) {
    const tv = iv / segV;
    const v = THREE.MathUtils.lerp(vStart, vEnd, tv);
    for (let iu = 0; iu <= segU; iu++) {
      const tu = iu / segU;
      const u = THREE.MathUtils.lerp(uStart, uEnd, tu);
      // Wrap negative u cleanly into [0, 1]
      const wrappedU = ((u % 1) + 1) % 1;
      evalTorsoPoint(wrappedU, v, p, offset);
      positions.push(p.x, p.y, p.z);
      uvs.push(tu, tv);
    }
  }

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * (segU + 1) + iu;
      const b = a + 1;
      const c = (iv + 1) * (segU + 1) + iu;
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Constructs the complete multi-part interactive 3D Keno T-Shirt assembly.
 */
export function buildTShirtRig(
  initialEdition: HeroEdition,
  maxAnisotropy: number,
  isSoftwareGl: boolean
): TShirtRig {
  const root = new THREE.Group();
  const garmentGroup = new THREE.Group();
  root.add(garmentGroup);

  const { bumpMap, roughnessMap, ribBumpMap } = createCottonWeaveTextures(maxAnisotropy);
  const shadowTex = createContactShadowTexture();
  const neckLabelTex = createNeckLabelTexture(maxAnisotropy);

  // Target color trackers for silky smooth lerp transitions
  const targetFabricColor = new THREE.Color(initialEdition.fabricHex);
  const targetCollarColor = new THREE.Color(initialEdition.collarHex);
  const targetInteriorColor = new THREE.Color(initialEdition.fabricHex).multiplyScalar(0.56);
  const targetShardColor = new THREE.Color(initialEdition.shardHex);
  const targetAccentColor = new THREE.Color(initialEdition.accentHex);

  // Physically-based heavyweight cotton jersey material
  const fabricMaterial = new THREE.MeshPhysicalMaterial({
    color: targetFabricColor.clone(),
    roughness: 0.9,
    metalness: 0.0,
    sheen: 0.65,
    sheenRoughness: 0.78,
    sheenColor: new THREE.Color('#fff1f6'),
    bumpMap,
    bumpScale: 0.012,
    roughnessMap,
    side: THREE.FrontSide,
  });

  // Slightly deeper ribbed knit collar & cuff trim material
  const collarMaterial = new THREE.MeshPhysicalMaterial({
    color: targetCollarColor.clone(),
    roughness: 0.88,
    metalness: 0.0,
    sheen: 0.55,
    sheenRoughness: 0.8,
    sheenColor: new THREE.Color('#ffffff'),
    bumpMap: ribBumpMap,
    bumpScale: 0.022,
  });

  // Subtle double-stitched hem material
  const hemMaterial = new THREE.MeshPhysicalMaterial({
    color: targetCollarColor.clone(),
    roughness: 0.86,
    metalness: 0.0,
    bumpMap,
    bumpScale: 0.016,
  });

  // Recessed interior shadow material inside neck & sleeve openings
  const interiorMaterial = new THREE.MeshStandardMaterial({
    color: targetInteriorColor.clone(),
    roughness: 0.98,
    metalness: 0.0,
    side: THREE.FrontSide,
  });

  // Front chest dynamic print overlay (zero Z-fighting via polygonOffset)
  let currentFrontTex = createFrontPrintTexture(initialEdition, maxAnisotropy);
  const frontPrintMaterial = new THREE.MeshStandardMaterial({
    map: currentFrontTex,
    transparent: true,
    roughness: 0.82,
    metalness: 0.04,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  // Back neck dynamic monogram print overlay
  let currentBackTex = createBackPrintTexture(initialEdition, maxAnisotropy);
  const backPrintMaterial = new THREE.MeshStandardMaterial({
    map: currentBackTex,
    transparent: true,
    roughness: 0.82,
    metalness: 0.04,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  // Interior woven neck label material
  const labelMaterial = new THREE.MeshStandardMaterial({
    map: neckLabelTex,
    roughness: 0.85,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  // Geometries
  const torsoGeo = buildTorsoGeometry();
  const innerTorsoGeo = buildInnerTorsoShell();
  const collarGeo = buildRibbedCollarGeometry();
  const hemGeo = buildBottomHemGeometry();
  const leftSleeve = buildSleeveGeometry(-1);
  const rightSleeve = buildSleeveGeometry(1);
  const frontPrintGeo = buildCurvedPrintPatch(-0.145, 0.145, 0.30, 0.80, 0.010);
  const backPrintGeo = buildCurvedPrintPatch(0.41, 0.59, 0.62, 0.88, 0.010);
  const labelGeo = new THREE.PlaneGeometry(0.22, 0.11);

  // Assemble Garment Meshes
  const torsoMesh = new THREE.Mesh(torsoGeo, fabricMaterial);
  torsoMesh.castShadow = !isSoftwareGl;
  torsoMesh.receiveShadow = !isSoftwareGl;
  garmentGroup.add(torsoMesh);

  const innerTorsoMesh = new THREE.Mesh(innerTorsoGeo, interiorMaterial);
  garmentGroup.add(innerTorsoMesh);

  const collarMesh = new THREE.Mesh(collarGeo, collarMaterial);
  collarMesh.castShadow = !isSoftwareGl;
  garmentGroup.add(collarMesh);

  const hemMesh = new THREE.Mesh(hemGeo, hemMaterial);
  garmentGroup.add(hemMesh);

  const leftSleeveMesh = new THREE.Mesh(leftSleeve.outer, fabricMaterial);
  leftSleeveMesh.castShadow = !isSoftwareGl;
  garmentGroup.add(leftSleeveMesh);

  const leftCuffMesh = new THREE.Mesh(leftSleeve.cuff, collarMaterial);
  garmentGroup.add(leftCuffMesh);

  const leftCapMesh = new THREE.Mesh(leftSleeve.innerCap, interiorMaterial);
  leftCapMesh.material = interiorMaterial.clone();
  (leftCapMesh.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  garmentGroup.add(leftCapMesh);

  const rightSleeveMesh = new THREE.Mesh(rightSleeve.outer, fabricMaterial);
  rightSleeveMesh.castShadow = !isSoftwareGl;
  garmentGroup.add(rightSleeveMesh);

  const rightCuffMesh = new THREE.Mesh(rightSleeve.cuff, collarMaterial);
  garmentGroup.add(rightCuffMesh);

  const rightCapMesh = new THREE.Mesh(rightSleeve.innerCap, interiorMaterial);
  rightCapMesh.material = interiorMaterial.clone();
  (rightCapMesh.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  garmentGroup.add(rightCapMesh);

  // Front chest print & back neck print
  const frontPrintMesh = new THREE.Mesh(frontPrintGeo, frontPrintMaterial);
  garmentGroup.add(frontPrintMesh);

  const backPrintMesh = new THREE.Mesh(backPrintGeo, backPrintMaterial);
  garmentGroup.add(backPrintMesh);

  // Interior woven neck label visible inside back collar
  const labelMesh = new THREE.Mesh(labelGeo, labelMaterial);
  labelMesh.position.set(0, 0.90, -0.185);
  labelMesh.rotation.x = 0.08;
  garmentGroup.add(labelMesh);

  // Slight dynamic hero fashion tilt (echoing the angled sneaker poise in the reference layout)
  garmentGroup.rotation.set(0.06, -0.14, -0.09);

  // Sculpted floating geometric rose-pink shards (echoing reference red triangle shards)
  const shardsGroup = new THREE.Group();
  const shardGeoA = new THREE.TetrahedronGeometry(0.14, 0);
  const shardGeoB = new THREE.OctahedronGeometry(0.095, 0);
  const shardGeoC = new THREE.ConeGeometry(0.09, 0.22, 3);

  const shardPrimaryMat = new THREE.MeshPhysicalMaterial({
    color: targetShardColor.clone(),
    roughness: 0.22,
    metalness: 0.15,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1,
  });
  const shardGlassMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ffffff'),
    roughness: 0.12,
    metalness: 0.05,
    transmission: isSoftwareGl ? 0 : 0.72,
    transparent: true,
    opacity: isSoftwareGl ? 0.55 : 1,
    ior: 1.5,
    thickness: 0.4,
    clearcoat: 1.0,
  });
  const shardAccentMat = new THREE.MeshPhysicalMaterial({
    color: targetAccentColor.clone(),
    roughness: 0.28,
    metalness: 0.25,
    clearcoat: 0.7,
  });
  const shardMaterials = [shardPrimaryMat, shardGlassMat, shardAccentMat];

  const shardSpecs = [
    { geo: shardGeoA, mat: shardPrimaryMat, pos: [1.34, 0.84, -0.12], rot: [0.6, 0.8, -0.4], scale: 1.15 },
    { geo: shardGeoC, mat: shardAccentMat, pos: [1.56, 0.58, 0.16], rot: [0.2, 0.5, -1.2], scale: 0.82 },
    { geo: shardGeoB, mat: shardGlassMat, pos: [1.22, 1.06, 0.34], rot: [0.3, 1.1, 0.2], scale: 0.85 },
    { geo: shardGeoA, mat: shardPrimaryMat, pos: [-1.42, -0.78, 0.24], rot: [-0.4, 1.3, 0.5], scale: 0.78 },
    { geo: shardGeoB, mat: shardGlassMat, pos: [-1.28, 0.94, -0.26], rot: [0.9, 0.3, 0.7], scale: 0.72 },
  ] as const;

  shardSpecs.forEach((spec, idx) => {
    const mesh = new THREE.Mesh(spec.geo, spec.mat);
    mesh.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
    mesh.rotation.set(spec.rot[0], spec.rot[1], spec.rot[2]);
    mesh.scale.setScalar(spec.scale);
    mesh.userData.basePos = new THREE.Vector3(spec.pos[0], spec.pos[1], spec.pos[2]);
    mesh.userData.phase = idx * 1.45;
    shardsGroup.add(mesh);
  });
  root.add(shardsGroup);

  // Soft radial contact shadow plane directly beneath garment
  const shadowGeo = new THREE.PlaneGeometry(3.2, 1.5);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.82,
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.set(0, -1.52, 0);
  root.add(shadowMesh);

  function updateArtwork(edition: HeroEdition, anisotropy: number) {
    const nextFront = createFrontPrintTexture(edition, anisotropy);
    const nextBack = createBackPrintTexture(edition, anisotropy);
    frontPrintMaterial.map = nextFront;
    frontPrintMaterial.needsUpdate = true;
    backPrintMaterial.map = nextBack;
    backPrintMaterial.needsUpdate = true;
    currentFrontTex.dispose();
    currentBackTex.dispose();
    currentFrontTex = nextFront;
    currentBackTex = nextBack;
  }

  function setTargetColors(edition: HeroEdition) {
    targetFabricColor.set(edition.fabricHex);
    targetCollarColor.set(edition.collarHex);
    targetInteriorColor.set(edition.fabricHex).multiplyScalar(0.56);
    targetShardColor.set(edition.shardHex);
    targetAccentColor.set(edition.accentHex);
  }

  function stepColorLerp(alpha: number): boolean {
    fabricMaterial.color.lerp(targetFabricColor, alpha);
    collarMaterial.color.lerp(targetCollarColor, alpha);
    hemMaterial.color.lerp(targetCollarColor, alpha);
    interiorMaterial.color.lerp(targetInteriorColor, alpha);
    (leftCapMesh.material as THREE.MeshStandardMaterial).color.copy(interiorMaterial.color);
    (rightCapMesh.material as THREE.MeshStandardMaterial).color.copy(interiorMaterial.color);
    shardPrimaryMat.color.lerp(targetShardColor, alpha);
    shardAccentMat.color.lerp(targetAccentColor, alpha);

    const diff =
      Math.abs(fabricMaterial.color.r - targetFabricColor.r) +
      Math.abs(fabricMaterial.color.g - targetFabricColor.g) +
      Math.abs(fabricMaterial.color.b - targetFabricColor.b);
    return diff > 0.002;
  }

  function dispose() {
    torsoGeo.dispose();
    innerTorsoGeo.dispose();
    collarGeo.dispose();
    hemGeo.dispose();
    leftSleeve.outer.dispose();
    leftSleeve.cuff.dispose();
    leftSleeve.innerCap.dispose();
    rightSleeve.outer.dispose();
    rightSleeve.cuff.dispose();
    rightSleeve.innerCap.dispose();
    frontPrintGeo.dispose();
    backPrintGeo.dispose();
    labelGeo.dispose();
    shardGeoA.dispose();
    shardGeoB.dispose();
    shardGeoC.dispose();
    shadowGeo.dispose();

    bumpMap.dispose();
    roughnessMap.dispose();
    ribBumpMap.dispose();
    shadowTex.dispose();
    neckLabelTex.dispose();
    currentFrontTex.dispose();
    currentBackTex.dispose();

    fabricMaterial.dispose();
    collarMaterial.dispose();
    hemMaterial.dispose();
    interiorMaterial.dispose();
    (leftCapMesh.material as THREE.MeshStandardMaterial).dispose();
    (rightCapMesh.material as THREE.MeshStandardMaterial).dispose();
    frontPrintMaterial.dispose();
    backPrintMaterial.dispose();
    labelMaterial.dispose();
    shardMaterials.forEach((m) => m.dispose());
    shadowMat.dispose();
  }

  return {
    root,
    garmentGroup,
    shardsGroup,
    shadowMesh,
    fabricMaterial,
    collarMaterial,
    hemMaterial,
    interiorMaterial,
    frontPrintMaterial,
    backPrintMaterial,
    shardMaterials,
    updateArtwork,
    setTargetColors,
    stepColorLerp,
    dispose,
  };
}
