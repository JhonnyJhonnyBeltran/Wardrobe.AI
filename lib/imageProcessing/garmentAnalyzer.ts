/**
 * Garment Quality & Broken Mask Analyzer
 * Diagnoses segmentation failures, protects light-colored garments,
 * and repairs internal transparent holes ("prendas rotas").
 */

export interface GarmentPreAnalysis {
  garmentLuminance: number;       // 0-255 average center brightness
  backgroundLuminance: number;    // 0-255 average border brightness
  contrastDelta: number;          // Absolute difference
  isLightGarment: boolean;        // True if clothing is white/beige/light pastel
  isDarkGarment: boolean;         // True if clothing is black/navy/dark charcoal
  riskLevel: 'low' | 'medium' | 'high';
  recommendation: string;
}

export interface GarmentMaskAnalysis {
  isBroken: boolean;
  isLightGarment: boolean;
  solidPixels: number;
  internalHolesCount: number;
  internalHolesRatio: number;     // Percentage of garment area with holes
  retainedAreaRatio: number;      // Garment area relative to total image
  status: 'pristine' | 'repaired' | 'severely_broken_fallback';
  diagnosticMessage: string;
}

export interface GarmentProcessOutput {
  blob: Blob;
  analysis: GarmentMaskAnalysis;
}

/**
 * Calculates perceived luminance of an RGB pixel (ITU-R BT.601)
 */
function getLuminance(r: number, g: number, b: number): number {
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

/**
 * Analyzes the input image before segmentation to evaluate light garment risk
 */
export async function analyzeGarmentInput(imageSource: CanvasImageSource | Blob): Promise<GarmentPreAnalysis> {
  let imgElement: HTMLImageElement;
  let objectUrlToRevoke: string | null = null;

  if (imageSource instanceof Blob) {
    imgElement = new Image();
    objectUrlToRevoke = URL.createObjectURL(imageSource);
    imgElement.src = objectUrlToRevoke;
    await new Promise((res, rej) => {
      imgElement.onload = res;
      imgElement.onerror = rej;
    });
  } else {
    imgElement = imageSource as HTMLImageElement;
  }

  // Fast analysis canvas (200x200 downscale for instant speed <5ms)
  const W = 200;
  const H = 200;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  if (!ctx) {
    if (objectUrlToRevoke) URL.revokeObjectURL(objectUrlToRevoke);
    return {
      garmentLuminance: 128,
      backgroundLuminance: 128,
      contrastDelta: 50,
      isLightGarment: false,
      isDarkGarment: false,
      riskLevel: 'low',
      recommendation: 'Normal segmentation',
    };
  }

  ctx.drawImage(imgElement, 0, 0, W, H);
  const imgData = ctx.getImageData(0, 0, W, H);
  const data = imgData.data;

  // 1. Sample border pixels (background)
  let bgLumSum = 0;
  let bgCount = 0;
  const borderMargin = Math.floor(W * 0.08); // 8% border

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const isBorder = x < borderMargin || x >= W - borderMargin || y < borderMargin || y >= H - borderMargin;
      if (isBorder) {
        const idx = (y * W + x) * 4;
        bgLumSum += getLuminance(data[idx], data[idx + 1], data[idx + 2]);
        bgCount++;
      }
    }
  }

  // 2. Sample center pixels (clothing candidate area)
  let centerLumSum = 0;
  let centerCount = 0;
  const cXStart = Math.floor(W * 0.25);
  const cXEnd = Math.floor(W * 0.75);
  const cYStart = Math.floor(W * 0.25);
  const cYEnd = Math.floor(W * 0.75);

  for (let y = cYStart; y < cYEnd; y++) {
    for (let x = cXStart; x < cXEnd; x++) {
      const idx = (y * W + x) * 4;
      centerLumSum += getLuminance(data[idx], data[idx + 1], data[idx + 2]);
      centerCount++;
    }
  }

  if (objectUrlToRevoke) URL.revokeObjectURL(objectUrlToRevoke);

  const bgLum = bgCount > 0 ? bgLumSum / bgCount : 128;
  const centerLum = centerCount > 0 ? centerLumSum / centerCount : 128;
  const contrastDelta = Math.abs(centerLum - bgLum);
  const isLightGarment = centerLum > 175;
  const isDarkGarment = centerLum < 82;

  let riskLevel: 'low' | 'medium' | 'high' = 'low';
  let recommendation = 'Segmentación estándar adecuada.';

  if ((isLightGarment || isDarkGarment) && contrastDelta < 45) {
    riskLevel = 'high';
    recommendation = isDarkGarment
      ? 'Riesgo alto: prenda oscura sobre fondo oscuro. Se aplica realce adaptativo de sombras.'
      : 'Riesgo alto: prenda clara sobre fondo claro. Se aplica contraste inteligente y refuerzo de máscara.';
  } else if (isLightGarment || isDarkGarment || contrastDelta < 42) {
    riskLevel = 'medium';
    recommendation = 'Riesgo moderado: detección de bordes asistida y verificación de huecos activada.';
  }

  return {
    garmentLuminance: Math.round(centerLum),
    backgroundLuminance: Math.round(bgLum),
    contrastDelta: Math.round(contrastDelta),
    isLightGarment,
    isDarkGarment,
    riskLevel,
    recommendation,
  };
}

/**
 * Pre-processes high-risk light OR dark low-contrast garments by applying adaptive
 * contrast/gamma enhancement ONLY on the temporary segmentation copy (original RGB
 * is restored in analyzeAndRepairGarment so garment colors stay 100% true).
 */
export async function enhanceLightGarmentForSegmentation(
  blob: Blob,
  mode: 'light' | 'dark' = 'light'
): Promise<Blob> {
  try {
    const img = new Image();
    const url = URL.createObjectURL(blob);
    img.src = url;
    await new Promise((res, rej) => {
      img.onload = res;
      img.onerror = rej;
    });

    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || img.width;
    canvas.height = img.naturalHeight || img.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      URL.revokeObjectURL(url);
      return blob;
    }

    ctx.drawImage(img, 0, 0);
    URL.revokeObjectURL(url);

    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imgData.data;
    const len = data.length;

    if (mode === 'dark') {
      // Lift shadows via gamma < 1 + gentle contrast stretch so black garments pop off dark backgrounds
      for (let i = 0; i < len; i += 4) {
        data[i] = Math.min(255, Math.round(Math.pow(data[i] / 255, 0.72) * 255));
        data[i + 1] = Math.min(255, Math.round(Math.pow(data[i + 1] / 255, 0.72) * 255));
        data[i + 2] = Math.min(255, Math.round(Math.pow(data[i + 2] / 255, 0.72) * 255));
      }
    } else {
      // Subtle adaptive contrast curve (S-curve) to accentuate light fabric borders
      for (let i = 0; i < len; i += 4) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;

        if (lum > 135 && lum < 245) {
          const factor = 0.90;
          data[i] = Math.max(0, Math.min(255, r * factor));
          data[i + 1] = Math.max(0, Math.min(255, g * factor));
          data[i + 2] = Math.max(0, Math.min(255, b * factor));
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);

    return new Promise((resolve) => {
      canvas.toBlob((enhancedBlob) => {
        resolve(enhancedBlob || blob);
      }, 'image/png');
    });
  } catch (err) {
    console.warn('[GarmentAnalyzer] Preprocessing skipped due to error:', err);
    return blob;
  }
}

/**
 * Analyzes and REPAIRS segmented garment masks:
 * - Detects broken garments ("prendas rotas") with transparent interior voids
 * - Uses flood-fill from edges to distinguish true background from internal holes
 * - Restores original fabric colors into interior holes, saving white/light garments!
 */
export async function analyzeAndRepairGarment(
  segmentedBlob: Blob,
  originalBlob: Blob,
  isLightGarmentHint: boolean = false
): Promise<GarmentProcessOutput> {
  const [segImg, origImg] = await Promise.all([
    createImageFromBlob(segmentedBlob),
    createImageFromBlob(originalBlob),
  ]);

  const W = segImg.naturalWidth || segImg.width;
  const H = segImg.naturalHeight || segImg.height;

  const segCanvas = document.createElement('canvas');
  segCanvas.width = W;
  segCanvas.height = H;
  const segCtx = segCanvas.getContext('2d', { willReadFrequently: true });

  const origCanvas = document.createElement('canvas');
  origCanvas.width = W;
  origCanvas.height = H;
  const origCtx = origCanvas.getContext('2d', { willReadFrequently: true });

  if (!segCtx || !origCtx) {
    return {
      blob: segmentedBlob,
      analysis: {
        isBroken: false,
        isLightGarment: isLightGarmentHint,
        solidPixels: 0,
        internalHolesCount: 0,
        internalHolesRatio: 0,
        retainedAreaRatio: 0.5,
        status: 'pristine',
        diagnosticMessage: 'Canvas no disponible para diagnóstico.',
      },
    };
  }

  segCtx.drawImage(segImg, 0, 0);
  origCtx.drawImage(origImg, 0, 0, W, H);

  const segData = segCtx.getImageData(0, 0, W, H);
  const origData = origCtx.getImageData(0, 0, W, H);
  const sPixels = segData.data;
  const oPixels = origData.data;

  const totalPixels = W * H;

  // 0. Sample outer border background color from the original image for anti-halo decontamination
  let bgRSum = 0, bgGSum = 0, bgBSum = 0, bgSamples = 0;
  const edgeBand = Math.max(2, Math.floor(Math.min(W, H) * 0.03));
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (x < edgeBand || x >= W - edgeBand || y < edgeBand || y >= H - edgeBand) {
        const p = (y * W + x) * 4;
        bgRSum += oPixels[p];
        bgGSum += oPixels[p + 1];
        bgBSum += oPixels[p + 2];
        bgSamples++;
      }
    }
  }
  const bgR = bgSamples > 0 ? bgRSum / bgSamples : 245;
  const bgG = bgSamples > 0 ? bgGSum / bgSamples : 245;
  const bgB = bgSamples > 0 ? bgBSum / bgSamples : 245;

  // 1. Preserve smooth anti-aliased garment edges, gently decontaminate fringe only on non-light garments, and restore 100% original RGB
  const ALPHA_LOW = 18;
  const ALPHA_HIGH = 225;
  const ALPHA_SPAN = ALPHA_HIGH - ALPHA_LOW;
  const isSolid = new Uint8Array(totalPixels);
  let solidCount = 0;

  for (let i = 0; i < totalPixels; i++) {
    const p = i * 4;
    let alpha = sPixels[p + 3];

    if (alpha < ALPHA_LOW) {
      alpha = 0;
    } else if (alpha < ALPHA_HIGH) {
      alpha = Math.round(((alpha - ALPHA_LOW) / ALPHA_SPAN) * 255);
      // Anti-halo: only tighten fringe matching background on darker garments so white/cream edges are never chewed
      if (!isLightGarmentHint && alpha < 140) {
        const dr = oPixels[p] - bgR;
        const dg = oPixels[p + 1] - bgG;
        const db = oPixels[p + 2] - bgB;
        const bgDist = Math.sqrt(dr * dr + dg * dg + db * db);
        if (bgDist < 26) {
          alpha = Math.round(alpha * 0.55);
        }
      }
    } else {
      alpha = 255;
    }

    // Restore original unedited RGB colors under the smooth alpha matte
    sPixels[p] = oPixels[p];
    sPixels[p + 1] = oPixels[p + 1];
    sPixels[p + 2] = oPixels[p + 2];
    sPixels[p + 3] = alpha;

    if (alpha >= 64) {
      isSolid[i] = 1;
      solidCount++;
    }
  }

  // 1.5. Remove tiny detached floating background islands (< 1.8% of largest component)
  const compIds = new Int32Array(totalPixels);
  const compSizes: number[] = [0]; // 1-indexed
  let nextComp = 1;
  const compQueue = new Int32Array(totalPixels);

  for (let i = 0; i < totalPixels; i++) {
    if (isSolid[i] === 1 && compIds[i] === 0) {
      const cid = nextComp++;
      let qHead = 0;
      let qTail = 0;
      compIds[i] = cid;
      compQueue[qTail++] = i;
      while (qHead < qTail) {
        const cur = compQueue[qHead++];
        const cx = cur % W;
        const cy = (cur - cx) / W;
        if (cx > 0) {
          const n = cur - 1;
          if (isSolid[n] === 1 && compIds[n] === 0) { compIds[n] = cid; compQueue[qTail++] = n; }
        }
        if (cx < W - 1) {
          const n = cur + 1;
          if (isSolid[n] === 1 && compIds[n] === 0) { compIds[n] = cid; compQueue[qTail++] = n; }
        }
        if (cy > 0) {
          const n = cur - W;
          if (isSolid[n] === 1 && compIds[n] === 0) { compIds[n] = cid; compQueue[qTail++] = n; }
        }
        if (cy < H - 1) {
          const n = cur + W;
          if (isSolid[n] === 1 && compIds[n] === 0) { compIds[n] = cid; compQueue[qTail++] = n; }
        }
      }
      compSizes.push(qTail);
    }
  }

  let largestCompSize = 0;
  for (let c = 1; c < compSizes.length; c++) {
    if (compSizes[c] > largestCompSize) largestCompSize = compSizes[c];
  }
  const minKeepSize = Math.max(24, Math.floor(largestCompSize * 0.018));

  if (largestCompSize > 0) {
    for (let i = 0; i < totalPixels; i++) {
      const cid = compIds[i];
      if (cid > 0 && compSizes[cid] < minKeepSize) {
        isSolid[i] = 0;
        sPixels[i * 4 + 3] = 0;
        solidCount--;
      }
    }
  }

  // 2. Flood-fill from borders to discover genuine outer background
  // 0 = unvisited transparent, 1 = solid garment, 2 = confirmed outer background
  const maskType = new Uint8Array(totalPixels);
  for (let i = 0; i < totalPixels; i++) {
    if (isSolid[i] === 1) maskType[i] = 1;
  }

  // Queue for BFS flood fill
  // Use typed array or standard array for queue
  const queue: number[] = [];

  // Seed borders
  for (let x = 0; x < W; x++) {
    const topIdx = x;
    const botIdx = (H - 1) * W + x;
    if (maskType[topIdx] === 0) { maskType[topIdx] = 2; queue.push(topIdx); }
    if (maskType[botIdx] === 0) { maskType[botIdx] = 2; queue.push(botIdx); }
  }
  for (let y = 0; y < H; y++) {
    const leftIdx = y * W;
    const rightIdx = y * W + (W - 1);
    if (maskType[leftIdx] === 0) { maskType[leftIdx] = 2; queue.push(leftIdx); }
    if (maskType[rightIdx] === 0) { maskType[rightIdx] = 2; queue.push(rightIdx); }
  }

  // 4-way flood fill
  let head = 0;
  while (head < queue.length) {
    const idx = queue[head++];
    const x = idx % W;
    const y = Math.floor(idx / W);

    // Neighbors
    if (x > 0) {
      const n = idx - 1;
      if (maskType[n] === 0) { maskType[n] = 2; queue.push(n); }
    }
    if (x < W - 1) {
      const n = idx + 1;
      if (maskType[n] === 0) { maskType[n] = 2; queue.push(n); }
    }
    if (y > 0) {
      const n = idx - W;
      if (maskType[n] === 0) { maskType[n] = 2; queue.push(n); }
    }
    if (y < H - 1) {
      const n = idx + W;
      if (maskType[n] === 0) { maskType[n] = 2; queue.push(n); }
    }
  }

  // 3. Smart internal hole repair: only fill small broken-fabric voids (<= 3.5% of garment area)
  // so real cutouts (pant leg gaps, bag handles) stay transparent!
  const holeIds = new Int32Array(totalPixels);
  const holeSizes: number[] = [0];
  let nextHole = 1;
  let internalHolesCount = 0;
  const maxRepairHolePixels = Math.max(120, Math.floor(solidCount * 0.035));

  for (let i = 0; i < totalPixels; i++) {
    if (maskType[i] === 0 && holeIds[i] === 0) {
      const hid = nextHole++;
      let qHead = 0;
      let qTail = 0;
      holeIds[i] = hid;
      compQueue[qTail++] = i;
      while (qHead < qTail) {
        const cur = compQueue[qHead++];
        const cx = cur % W;
        const cy = (cur - cx) / W;
        if (cx > 0) {
          const n = cur - 1;
          if (maskType[n] === 0 && holeIds[n] === 0) { holeIds[n] = hid; compQueue[qTail++] = n; }
        }
        if (cx < W - 1) {
          const n = cur + 1;
          if (maskType[n] === 0 && holeIds[n] === 0) { holeIds[n] = hid; compQueue[qTail++] = n; }
        }
        if (cy > 0) {
          const n = cur - W;
          if (maskType[n] === 0 && holeIds[n] === 0) { holeIds[n] = hid; compQueue[qTail++] = n; }
        }
        if (cy < H - 1) {
          const n = cur + W;
          if (maskType[n] === 0 && holeIds[n] === 0) { holeIds[n] = hid; compQueue[qTail++] = n; }
        }
      }
      holeSizes.push(qTail);
    }
  }

  for (let i = 0; i < totalPixels; i++) {
    const hid = holeIds[i];
    if (hid > 0 && holeSizes[hid] <= maxRepairHolePixels) {
      const pIdx = i * 4;
      sPixels[pIdx] = oPixels[pIdx];
      sPixels[pIdx + 1] = oPixels[pIdx + 1];
      sPixels[pIdx + 2] = oPixels[pIdx + 2];
      sPixels[pIdx + 3] = 255;
      internalHolesCount++;
    }
  }

  segCtx.putImageData(segData, 0, 0);

  const garmentArea = solidCount + internalHolesCount;
  const internalHolesRatio = garmentArea > 0 ? (internalHolesCount / garmentArea) * 100 : 0;
  const retainedAreaRatio = solidCount / totalPixels;

  const isBroken = internalHolesRatio > 2.5 || retainedAreaRatio < 0.08;

  let status: GarmentMaskAnalysis['status'] = 'pristine';
  let diagnosticMessage = 'Prenda segmentada limpiamente con estructura intacta.';

  if (internalHolesCount > 0) {
    status = 'repaired';
    diagnosticMessage = `Se detectaron ${internalHolesCount} píxeles de agujeros internos en la prenda (${internalHolesRatio.toFixed(1)}% del área). Se han restaurado automáticamente protegiendo el tejido original.`;
  } else if (retainedAreaRatio < 0.08) {
    status = 'severely_broken_fallback';
    diagnosticMessage = 'El borrador eliminó más del 92% de la prenda debido a bajo contraste con el fondo.';
  }

  const analysis: GarmentMaskAnalysis = {
    isBroken,
    isLightGarment: isLightGarmentHint,
    solidPixels: solidCount,
    internalHolesCount,
    internalHolesRatio: Number(internalHolesRatio.toFixed(2)),
    retainedAreaRatio: Number(retainedAreaRatio.toFixed(2)),
    status,
    diagnosticMessage,
  };

  const finalBlob = await new Promise<Blob>((resolve) => {
    segCanvas.toBlob((b) => resolve(b || segmentedBlob), 'image/png');
  });

  return {
    blob: finalBlob,
    analysis,
  };
}

function createImageFromBlob(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(blob);
    img.src = url;
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (e) => {
      URL.revokeObjectURL(url);
      reject(e);
    };
  });
}
