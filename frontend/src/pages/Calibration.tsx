import { useState, useEffect } from "react";
import Header from "@/components/landing/Header";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { CalibrationDots } from "@/components/calibration/CalibrationDots";
import { Progress } from "@/components/ui/progress";
import { CheckCircle, Eye, ArrowRight } from "lucide-react";
import { hasLocalStorage } from "@/utils/imageStorage";

const Calibration = () => {
  const navigate = useNavigate();
  const [currentStep, setCurrentStep] = useState(0);
  const [isCalibrating, setIsCalibrating] = useState(false);
  const [calibrationComplete, setCalibrationComplete] = useState(false);
  const [calibrationData, setCalibrationData] = useState<any[]>([]);

  const calibrationSteps = [
    { id: 1, name: "Center", position: { x: 50, y: 50 } },
    { id: 2, name: "Top Left", position: { x: 20, y: 20 } },
    { id: 3, name: "Top Right", position: { x: 80, y: 20 } },
    { id: 4, name: "Bottom Left", position: { x: 20, y: 80 } },
    { id: 5, name: "Bottom Right", position: { x: 80, y: 80 } },
  ];

  // Ensure WebGazer is initialized during calibration so we can sample predictions
  useEffect(() => {
    let cancelled = false;

    async function initWg() {
      try {
        const mod: any = await import('webgazer');
        const wg: any = (window as any).webgazer || mod?.default || mod;
        if (!wg || cancelled) return;

        // Configure and hide default overlays
        try { wg.setRegression?.('ridge'); } catch {}
        try { wg.setTracker?.('clmtrackr'); } catch {}
        try { wg.showVideo?.(false); } catch {}
        try { wg.showGazeDot?.(false); } catch {}
        try { wg.showPredictionPoints?.(false); } catch {}

        await wg.begin();
      } catch (e) {
        console.warn('[Calibration] WebGazer initialization failed:', e);
      }
    }

    initWg();

    return () => {
      cancelled = true;
      try {
        const wg: any = (window as any).webgazer;
        wg?.end?.();
      } catch {}
    };
  }, []);

  const handleCalibrationPoint = (pointData: any) => {
    const newCalibrationData = [...calibrationData, pointData];
    setCalibrationData(newCalibrationData);

    if (currentStep < calibrationSteps.length - 1) {
      setCurrentStep((prev) => prev + 1);
      return;
    }

    // Final step completed
    setCalibrationComplete(true);

    // Build absolute target pixel positions and measured averages
    type Pt = { x: number; y: number };
    const toPixel = (posPct: { x: number; y: number }): Pt => ({
      x: (window.innerWidth * posPct.x) / 100,
      y: (window.innerHeight * posPct.y) / 100,
    });

    const measured: Pt[] = [];
    const target: Pt[] = [];

    for (const p of newCalibrationData) {
      const t = toPixel(p.positionPercent ?? p.position ?? p?.position ?? { x: 50, y: 50 });
      const m = p.measured as (Pt & { confidenceAvg?: number; count?: number }) | null;
      if (m && Number.isFinite(m.x) && Number.isFinite(m.y)) {
        measured.push({ x: m.x, y: m.y });
        target.push(t);
      }
    }

    // Minimum of 3 points required to estimate a 2D affine transform
    let transform: { a: number; b: number; c: number; d: number; tx: number; ty: number } | null = null;

    if (measured.length >= 3) {
      // Solve least-squares affine transform from measured -> target
      // x' = a x + b y + tx
      // y' = c x + d y + ty
      const solveAffine = (meas: Pt[], targ: Pt[]) => {
        const n = meas.length;
        // Build normal equations M (6x6) and v (6)
        const M: number[][] = Array.from({ length: 6 }, () => Array(6).fill(0));
        const v: number[] = Array(6).fill(0);

        for (let i = 0; i < n; i++) {
          const x = meas[i].x, y = meas[i].y;
          const xt = targ[i].x, yt = targ[i].y;

          const r1 = [x, y, 0, 0, 1, 0]; // for xt
          const r2 = [0, 0, x, y, 0, 1]; // for yt

          for (let r = 0; r < 6; r++) {
            v[r] += r1[r] * xt + r2[r] * yt;
            for (let c = 0; c < 6; c++) {
              M[r][c] += r1[r] * r1[c] + r2[r] * r2[c];
            }
          }
        }

        // Gaussian elimination with partial pivoting to solve M p = v
        const A = M.map((row, i) => [...row, v[i]]);
        const dim = 6;

        for (let i = 0; i < dim; i++) {
          // pivot
          let piv = i;
          let max = Math.abs(A[i][i]);
          for (let r = i + 1; r < dim; r++) {
            const val = Math.abs(A[r][i]);
            if (val > max) {
              max = val;
              piv = r;
            }
          }
          if (max < 1e-8) return null; // singular

          if (piv !== i) {
            const tmp = A[i];
            A[i] = A[piv];
            A[piv] = tmp;
          }

          // normalize row
          const diag = A[i][i];
          for (let c = i; c <= dim; c++) A[i][c] /= diag;

          // eliminate others
          for (let r = 0; r < dim; r++) {
            if (r === i) continue;
            const f = A[r][i];
            if (f === 0) continue;
            for (let c = i; c <= dim; c++) {
              A[r][c] -= f * A[i][c];
            }
          }
        }

        const p = A.map((row) => row[dim]);
        if (!p || p.length !== 6) return null;
        const [a, b, c, d, tx, ty] = p;
        return { a, b, c, d, tx, ty };
      };

      transform = solveAffine(measured, target);
    }

    // Derive center fallback: prefer measured center if available, else percent center
    const centerStep = newCalibrationData.find((s) => s.name === "Center") ?? newCalibrationData[0];
    const centerTarget = toPixel(centerStep?.positionPercent ?? centerStep?.position ?? { x: 50, y: 50 });
    const centerMeasured = centerStep?.measured && Number.isFinite(centerStep.measured.x) && Number.isFinite(centerStep.measured.y)
      ? { x: centerStep.measured.x, y: centerStep.measured.y }
      : null;

    const centerX = centerMeasured?.x ?? centerTarget.x;
    const centerY = centerMeasured?.y ?? centerTarget.y;

    const calibrationConfig: any = {
      centerX,
      centerY,
      threshold: 100,
      transform: transform || null,
      points: newCalibrationData,
      timestamp: Date.now(),
    };

    try {
      if (hasLocalStorage()) {
        window.localStorage.setItem("blinkSpeechCalibration", JSON.stringify(calibrationConfig));
        console.log("Calibration saved:", calibrationConfig);
      } else {
        console.warn("Local storage unavailable; calibration not persisted");
      }
    } catch {
      console.warn("Local storage blocked; calibration not persisted");
    }
  };

  const startSession = () => {
    navigate('/session');
  };

  const progress = ((currentStep + 1) / calibrationSteps.length) * 100;

  return (
    <div className="min-h-screen bg-gradient-gentle flex flex-col">
      <Header />
      <main className="flex-1 flex flex-col items-center justify-center p-6 pt-24">
        <div className="max-w-4xl mx-auto w-full">
          {!calibrationComplete ? (
            <>
              <div className="mb-8">
                <div className="flex items-center justify-center mb-4">
                  <Eye className="w-8 h-8 text-primary mr-3" />
                  <span className="text-xl font-medium">
                    Step {currentStep + 1} of {calibrationSteps.length}: 
                    Look at {calibrationSteps[currentStep].name}
                  </span>
                </div>
                <Progress value={progress} className="w-full max-w-md mx-auto" />
              </div>

              <div className="relative w-full h-96 bg-card rounded-lg border shadow-soft overflow-hidden">
                <CalibrationDots
                  currentStep={currentStep}
                  calibrationSteps={calibrationSteps}
                  onCalibrationPoint={handleCalibrationPoint}
                  isCalibrating={isCalibrating}
                />
              </div>

              <div className="mt-8 text-center">
                <p className="text-muted-foreground">
                  Position yourself comfortably and look directly at the highlighted dot
                </p>
              </div>
            </>
          ) : (
            <div className="text-center">
              <div className="mb-6">
                <CheckCircle className="w-16 h-16 text-green-500 mx-auto mb-4" />
                <h2 className="text-2xl font-bold text-foreground mb-2">
                  Calibration Complete!
                </h2>
                <p className="text-muted-foreground">
                  Your gaze tracking has been successfully calibrated
                </p>
              </div>

              <Button 
                size="lg" 
                variant="default"
                onClick={startSession}
                className="gap-2"
              >
                Start Session
                <ArrowRight className="w-5 h-5" />
              </Button>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default Calibration;