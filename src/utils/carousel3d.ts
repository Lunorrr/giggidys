export interface InvertedGlobeInput {
  /** Normalized offset from viewport center: -1 = left edge, 0 = center, +1 = right edge */
  normalizedOffset: number;
  isHovered?: boolean;
  isActive?: boolean;
  reducedMotion?: boolean;
  /** Curvature intensity multiplier (default 1) */
  strength?: number;
}

export interface InvertedGlobeTransform {
  rotateYDeg: number;
  translateZPx: number;
  translateYPx: number;
  scale: number;
  opacity: number;
  zIndex: number;
  cssTransform: string;
}

export interface ConcaveBowlCellInput {
  /** Column index (0-based) */
  col: number;
  /** Row index (0-based) */
  row: number;
  /** Total columns in grid */
  cols: number;
  /** Total rows in grid */
  rows: number;
  /** Horizontal pan offset in grid column units (positive shifts content right) */
  panCols?: number;
  /** Vertical pan offset in grid row units (positive shifts content down) */
  panRows?: number;
  /** Card pitch in pixels horizontally */
  cellSpacingX?: number;
  /** Card pitch in pixels vertically */
  cellSpacingY?: number;
  /** How deeply the center of the bowl is pushed inward in Z-space (positive number -> negative center Z) */
  bowlDepthPx?: number;
  /** Max inward yaw angle (deg) at outer left/right edges */
  maxYawDeg?: number;
  /** Max inward pitch angle (deg) at outer top/bottom edges */
  maxPitchDeg?: number;
  isHovered?: boolean;
  isSelected?: boolean;
  reducedMotion?: boolean;
}

export interface ConcaveBowlCellTransform {
  translateXPx: number;
  translateYPx: number;
  translateZPx: number;
  rotateXDeg: number;
  rotateYDeg: number;
  scale: number;
  opacity: number;
  zIndex: number;
  radialDistance: number;
  cssTransform: string;
}

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

/**
 * Computes 2D spherical concave / inverted-dome grid transform.
 * Cards near the center are pushed deep inward (-Z), while outer top/bottom/left/right
 * edges rise forward (+Z) toward the camera and angle inward toward the center.
 */
export function computeConcaveBowlCellTransform(
  input: ConcaveBowlCellInput,
): ConcaveBowlCellTransform {
  const {
    col,
    row,
    cols,
    rows,
    panCols = 0,
    panRows = 0,
    cellSpacingX = 188,
    cellSpacingY = 266,
    bowlDepthPx = 310,
    maxYawDeg = 28,
    maxPitchDeg = 22,
    isHovered = false,
    isSelected = false,
    reducedMotion = false,
  } = input;

  const safeCols = Math.max(1, cols);
  const safeRows = Math.max(1, rows);
  const centerCol = (safeCols - 1) / 2;
  const centerRow = (safeRows - 1) / 2;

  const halfSpanX = Math.max(1.5, safeCols / 2);
  const halfSpanY = Math.max(1.25, safeRows / 2);

  // Relative grid coordinates shifted by active drag/pan
  const dxCols = col - centerCol + panCols;
  const dyRows = row - centerRow + panRows;

  // Normalized [-1..1] coordinates from camera optical center
  const u = clampNumber(dxCols / halfSpanX, -1.6, 1.6);
  const v = clampNumber(dyRows / halfSpanY, -1.6, 1.6);

  if (reducedMotion) {
    const translateXPx = Number((dxCols * cellSpacingX).toFixed(2));
    const translateYPx = Number((dyRows * cellSpacingY).toFixed(2));
    const scale = isHovered || isSelected ? 1.03 : 1;
    const zIndex = isHovered ? 80 : isSelected ? 60 : 10;
    return {
      translateXPx,
      translateYPx,
      translateZPx: 0,
      rotateXDeg: 0,
      rotateYDeg: 0,
      scale,
      opacity: 1,
      zIndex,
      radialDistance: 0,
      cssTransform: `translate3d(${translateXPx}px, ${translateYPx}px, 0px) scale(${scale})`,
    };
  }

  // Spherical / paraboloid concave surface: r2 = u^2 + v^2
  // At center (r=0): pushed deep back (-bowlDepthPx).
  // Toward edges (r=1..sqrt(2)): curves forward (+Z) and compresses laterally slightly for true bowl perspective.
  const r2 = Math.min(2.1, u * u + v * v);
  const radialDistance = Number(Math.sqrt(r2).toFixed(3));

  // Center is negative Z (-bowlDepthPx); rim rises forward above 0
  const baseZ = -bowlDepthPx + Math.pow(r2, 0.92) * (bowlDepthPx * 1.08);
  const hoverLiftZ = isHovered ? 125 : isSelected ? 65 : 0;
  const translateZPx = Number((baseZ + hoverLiftZ).toFixed(2));

  // Subtle inward perspective compression near outer sphere boundary
  const foreshorten = 1 - Math.min(0.12, r2 * 0.055);
  const translateXPx = Number((dxCols * cellSpacingX * foreshorten).toFixed(2));
  const translateYPx = Number((dyRows * cellSpacingY * foreshorten).toFixed(2));

  // Left (u<0) rotates +Y (faces inward right); Right (u>0) rotates -Y (faces inward left)
  const rotateYDeg = Number((-u * maxYawDeg * (isHovered ? 0.35 : 1)).toFixed(2));
  // Top (v<0) rotates -X (faces inward down); Bottom (v>0) rotates +X (faces inward up)
  const rotateXDeg = Number((v * maxPitchDeg * (isHovered ? 0.35 : 1)).toFixed(2));

  const hoverScale = isHovered ? 0.11 : isSelected ? 0.04 : 0;
  const edgeScaleBoost = Math.min(0.08, r2 * 0.035);
  const scale = Number(clampNumber(0.95 + edgeScaleBoost + hoverScale, 0.9, 1.16).toFixed(3));

  const opacity = Number(
    clampNumber(1 - Math.max(0, radialDistance - 1.28) * 0.45, 0.45, 1).toFixed(3),
  );

  const zIndex = isHovered
    ? 120
    : isSelected
      ? 90
      : Math.max(1, Math.round(40 + r2 * 25));

  const cssTransform = `translate3d(${translateXPx}px, ${translateYPx}px, ${translateZPx}px) rotateY(${rotateYDeg}deg) rotateX(${rotateXDeg}deg) scale(${scale})`;

  return {
    translateXPx,
    translateYPx,
    translateZPx,
    rotateXDeg,
    rotateYDeg,
    scale,
    opacity,
    zIndex,
    radialDistance,
    cssTransform,
  };
}

/**
 * Computes 3D concave / inverted-globe arc transforms for horizontal carousel cards.
 * Outer cards wrap forward (+Z) and angle inward toward the viewer, creating a sunken sphere theater wall.
 */
export function computeInvertedGlobeCardTransform(
  input: InvertedGlobeInput,
): InvertedGlobeTransform {
  const {
    normalizedOffset,
    isHovered = false,
    isActive = false,
    reducedMotion = false,
    strength = 1,
  } = input;

  if (reducedMotion) {
    const scale = isHovered || isActive ? 1.02 : 1;
    return {
      rotateYDeg: 0,
      translateZPx: 0,
      translateYPx: 0,
      scale,
      opacity: 1,
      zIndex: isHovered || isActive ? 20 : 1,
      cssTransform: `scale(${scale.toFixed(3)})`,
    };
  }

  const clamped = clampNumber(normalizedOffset, -1.25, 1.25);
  const absOffset = Math.abs(clamped);
  const safeStrength = clampNumber(strength, 0.25, 1.6);

  // Inverted globe math: outer wings angle inward toward center & pull closer on Z
  const rotateYDeg = Number((-clamped * 23 * safeStrength).toFixed(2));
  const translateZPx = Number(
    (Math.pow(absOffset, 1.8) * 135 * safeStrength + (isHovered ? 38 : 0)).toFixed(2),
  );
  const translateYPx = Number(
    (Math.pow(absOffset, 2) * 14 * safeStrength + (isHovered ? -8 : 0)).toFixed(2),
  );

  const hoverScale = isHovered ? 0.055 : isActive ? 0.025 : 0;
  const scale = Number(
    (clampNumber(1.0 - absOffset * 0.035 + hoverScale, 0.88, 1.09)).toFixed(3),
  );
  const opacity = Number(
    clampNumber(1 - Math.pow(absOffset, 2.2) * 0.24, 0.65, 1).toFixed(3),
  );
  const zIndex = isHovered
    ? 40
    : isActive
      ? 30
      : Math.max(1, Math.round(24 - absOffset * 16));

  const cssTransform = `translate3d(0px, ${translateYPx}px, ${translateZPx}px) rotateY(${rotateYDeg}deg) scale(${scale})`;

  return {
    rotateYDeg,
    translateZPx,
    translateYPx,
    scale,
    opacity,
    zIndex,
    cssTransform,
  };
}

export function computePointerTilt(
  relativeX: number,
  relativeY: number,
  maxDeg = 9,
): { rotateXDeg: number; rotateYDeg: number; spotXPercent: number; spotYPercent: number } {
  const rx = clampNumber(relativeX, -0.5, 0.5);
  const ry = clampNumber(relativeY, -0.5, 0.5);
  return {
    rotateXDeg: Number((-ry * 2 * maxDeg).toFixed(2)),
    rotateYDeg: Number((rx * 2 * maxDeg).toFixed(2)),
    spotXPercent: Number(((rx + 0.5) * 100).toFixed(1)),
    spotYPercent: Number(((ry + 0.5) * 100).toFixed(1)),
  };
}
