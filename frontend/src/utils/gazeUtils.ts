interface GazeData {
  x: number;
  y: number;
  confidence: number;
}

/**
 * Legacy center-threshold calibration (fallback)
 */
let calibrationData: { centerX: number; centerY: number; threshold: number } | null = null;

export function setCalibrationData(centerX: number, centerY: number, threshold: number = 100) {
  calibrationData = { centerX, centerY, threshold };
}

/**
 * Affine 2D transform for calibrated gaze correction:
 *   [x']   [ a  b  tx ] [x]
 *   [y'] = [ c  d  ty ] [y]
 *                      [1]
 */
export type Affine2D = { a: number; b: number; c: number; d: number; tx: number; ty: number };
let calibrationTransform: Affine2D | null = null;

export function setCalibrationTransform(t: Affine2D | null) {
  calibrationTransform = t;
}

export function getCalibrationTransform(): Affine2D | null {
  return calibrationTransform;
}

function canUseLocalStorage(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const k = '__blink_calib__';
    window.localStorage.setItem(k, '1');
    window.localStorage.removeItem(k);
    return true;
  } catch {
    return false;
  }
}

/**
 * Load calibration from localStorage.
 * Supports payloads containing:
 *  - transform: Affine2D
 *  - centerX/centerY/threshold (legacy)
 */
export function loadCalibrationFromStorage(): void {
  try {
    if (!canUseLocalStorage()) return;
    const raw = window.localStorage.getItem('blinkSpeechCalibration');
    if (!raw) return;
    const parsed = JSON.parse(raw);

    if (parsed && parsed.transform &&
        typeof parsed.transform.a === 'number' &&
        typeof parsed.transform.b === 'number' &&
        typeof parsed.transform.c === 'number' &&
        typeof parsed.transform.d === 'number' &&
        typeof parsed.transform.tx === 'number' &&
        typeof parsed.transform.ty === 'number') {
      setCalibrationTransform(parsed.transform as Affine2D);
    }

    if (typeof parsed.centerX === 'number' && typeof parsed.centerY === 'number') {
      const thr = typeof parsed.threshold === 'number' ? parsed.threshold : 100;
      setCalibrationData(parsed.centerX, parsed.centerY, thr);
    }
  } catch {
    // ignore
  }
}

/**
 * Apply the current affine transform (if present)
 */
export function applyCalibrationTransform(x: number, y: number): { x: number; y: number } {
  const t = calibrationTransform;
  if (!t) return { x, y };
  return {
    x: t.a * x + t.b * y + t.tx,
    y: t.c * x + t.d * y + t.ty,
  };
}

/**
 * Direction helper (still supported for legacy/other usages)
 */
export function getGazeDirection(x?: number, y?: number): string {
  // If no coordinates provided, try to get from WebGazer
  if (x === undefined || y === undefined) {
    const gazeData = getWebGazerData();
    if (gazeData) {
      x = gazeData.x;
      y = gazeData.y;
    } else {
      return 'center'; // Default if no gaze data available
    }
  }

  // Use calibration data if available, otherwise use screen center
  const centerX = calibrationData?.centerX ?? window.innerWidth / 2;
  const centerY = calibrationData?.centerY ?? window.innerHeight / 2;
  const threshold = calibrationData?.threshold ?? 100;
  
  const deltaX = x - centerX;
  const deltaY = y - centerY;
  
  // Check if gaze is within threshold of center
  if (Math.abs(deltaX) < threshold && Math.abs(deltaY) < threshold) {
    return 'center';
  }
  
  // Determine primary direction
  if (Math.abs(deltaX) > Math.abs(deltaY)) {
    return deltaX > 0 ? 'lookRight' : 'lookLeft';
  } else {
    return deltaY > 0 ? 'lookDown' : 'lookUp';
  }
}

function getWebGazerData(): GazeData | null {
  // @ts-ignore - WebGazer types
  if (typeof window !== 'undefined' && (window as any).webgazer) {
    // Guard: ensure the hidden WebGazer video element is ready (non-zero intrinsic size)
    const videoEl = document.getElementById('webgazerVideoFeed') as HTMLVideoElement | null;
    if (!videoEl || videoEl.videoWidth === 0 || videoEl.videoHeight === 0) {
      return null;
    }

    // @ts-ignore
    const data = (window as any).webgazer.getCurrentPrediction?.();
    if (data && data.x !== null && data.y !== null) {
      const x = data.x as number;
      const y = data.y as number;
      const { x: cx, y: cy } = applyCalibrationTransform(x, y);
      return {
        x: cx,
        y: cy,
        confidence: (data.confidence as number) || 0
      };
    }
  }
  return null;
}

export function getGazeConfidence(): number {
  const data = getWebGazerData();
  return data?.confidence ?? 0;
}
