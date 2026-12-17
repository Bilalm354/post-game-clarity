'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Flame, MapPinOff, Route } from 'lucide-react';
import { HIGH_INTENSITY_SPEED_KMH, SPRINT_SPEED_KMH } from '@/lib/constants';
import type { GpsPoint, PitchFootprint } from '@/lib/types';

interface PitchCanvasProps {
  hasGps: boolean;
  gpsTrack: GpsPoint[];
  spikesFiltered: number;
  pitchFootprint?: PitchFootprint;
}

type PitchMode = 'trace' | 'heat';
type PitchHalfFilter = 'all' | 1 | 2;

interface NormalizedPoint {
  nx: number;
  ny: number;
  speedKmh: number;
  half?: 1 | 2;
  offPitch?: boolean;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.floor((sorted.length - 1) * p))
  );
  return sorted[idx];
}

function normalizePitchTrack(gpsTrack: GpsPoint[]): NormalizedPoint[] {
  if (gpsTrack.length < 2) return [];

  if (gpsTrack.length < 20) {
    const meanLat =
      gpsTrack.reduce((acc, pt) => acc + pt.lat, 0) / gpsTrack.length;
    const lonScale = Math.cos((meanLat * Math.PI) / 180) || 1;
    const xs = gpsTrack.map((pt) => pt.lon * lonScale);
    const ys = gpsTrack.map((pt) => pt.lat);
    const sortedX = [...xs].sort((a, b) => a - b);
    const sortedY = [...ys].sort((a, b) => a - b);
    const minX = percentile(sortedX, 0.02);
    const maxX = percentile(sortedX, 0.98);
    const minY = percentile(sortedY, 0.02);
    const maxY = percentile(sortedY, 0.98);
    const spanX = Math.max(1e-7, maxX - minX);
    const spanY = Math.max(1e-7, maxY - minY);
    const swapAxes = spanY > spanX;
    return gpsTrack.map((pt, i) => {
      const clampedX = Math.min(1.04, Math.max(-0.04, (xs[i] - minX) / spanX));
      const clampedY = Math.min(1.04, Math.max(-0.04, 1 - (ys[i] - minY) / spanY));
      return {
        nx: swapAxes ? clampedY : clampedX,
        ny: swapAxes ? clampedX : clampedY,
        speedKmh: pt.speedKmh,
        ...(pt.half ? { half: pt.half } : {}),
      };
    });
  }

  const active = gpsTrack.filter((pt) => pt.speedKmh >= 4.5);
  const src = active.length >= 40 ? active : gpsTrack;

  const srcLats = src.map((p) => p.lat).sort((a, b) => a - b);
  const srcLons = src.map((p) => p.lon).sort((a, b) => a - b);
  const lat0 = percentile(srcLats, 0.5);
  const lon0 = percentile(srcLons, 0.5);
  const cosLat = Math.cos((lat0 * Math.PI) / 180) || 1;

  const toLocalMeters = (pt: GpsPoint): [number, number] => [
    (pt.lon - lon0) * 111_320 * cosLat,
    (pt.lat - lat0) * 111_320,
  ];

  const srcXY = src.map(toLocalMeters);
  const radii = srcXY.map(([x, y]) => Math.hypot(x, y)).sort((a, b) => a - b);
  const rCap = Math.max(45, percentile(radii, 0.8) * 2.2);
  const filteredInField = srcXY.filter(([x, y]) => Math.hypot(x, y) <= rCap);
  const inField = filteredInField.length >= 10 ? filteredInField : srcXY;

  const mx = inField.reduce((s, p) => s + p[0], 0) / inField.length;
  const my = inField.reduce((s, p) => s + p[1], 0) / inField.length;

  let cxx = 0;
  let cxy = 0;
  let cyy = 0;
  for (const [x, y] of inField) {
    const dx = x - mx;
    const dy = y - my;
    cxx += dx * dx;
    cxy += dx * dy;
    cyy += dy * dy;
  }

  const theta = 0.5 * Math.atan2(2 * cxy, cxx - cyy);
  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);

  const rotatePoint = ([x, y]: [number, number]): [number, number] => [
    (x - mx) * cosT + (y - my) * sinT,
    -(x - mx) * sinT + (y - my) * cosT,
  ];

  const rotatedInField = inField.map(rotatePoint);
  const sortedU = rotatedInField.map(([u]) => u).sort((a, b) => a - b);
  const sortedV = rotatedInField.map(([, v]) => v).sort((a, b) => a - b);

  const minU = percentile(sortedU, 0.04);
  const maxU = percentile(sortedU, 0.96);
  const minV = percentile(sortedV, 0.04);
  const maxV = percentile(sortedV, 0.96);

  const spanU = Math.max(1e-3, maxU - minU);
  const spanV = Math.max(1e-3, maxV - minV);
  const swapAxes = spanV > spanU;

  return gpsTrack.map((pt) => {
    const [u, v] = rotatePoint(toLocalMeters(pt));
    const rawX = swapAxes ? (v - minV) / spanV : (u - minU) / spanU;
    const rawY = swapAxes
      ? 1 - (u - minU) / spanU
      : 1 - (v - minV) / spanV;
    const offPitch =
      rawX < -0.18 || rawX > 1.18 || rawY < -0.18 || rawY > 1.18;

    return {
      nx: Math.min(1.04, Math.max(-0.04, rawX)),
      ny: Math.min(1.04, Math.max(-0.04, rawY)),
      speedKmh: pt.speedKmh,
      ...(pt.half ? { half: pt.half } : {}),
      offPitch,
    };
  });
}

function drawPitchMarkings(
  ctx: CanvasRenderingContext2D,
  left: number,
  top: number,
  width: number,
  height: number
) {
  // Subtle pitch turf alternating stripes
  const stripeCount = 8;
  const stripeW = width / stripeCount;
  for (let i = 0; i < stripeCount; i += 1) {
    ctx.fillStyle =
      i % 2 === 0 ? 'rgba(16, 185, 129, 0.055)' : 'rgba(15, 23, 42, 0.35)';
    ctx.fillRect(left + i * stripeW, top, stripeW, height);
  }

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.45)';
  ctx.lineWidth = 1.35;

  // Outer touchline & goal lines
  ctx.strokeRect(left, top, width, height);

  // Halfway line
  const midX = left + width / 2;
  const midY = top + height / 2;
  ctx.beginPath();
  ctx.moveTo(midX, top);
  ctx.lineTo(midX, top + height);
  ctx.stroke();

  // Center circle & spot
  const circleR = Math.min(width, height) * 0.16;
  ctx.beginPath();
  ctx.arc(midX, midY, circleR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(226, 232, 240, 0.65)';
  ctx.beginPath();
  ctx.arc(midX, midY, 2.5, 0, Math.PI * 2);
  ctx.fill();

  // Penalty boxes & 6-yard boxes
  const penW = width * 0.16;
  const penH = height * 0.52;
  const sixW = width * 0.06;
  const sixH = height * 0.24;

  ctx.strokeRect(left, midY - penH / 2, penW, penH);
  ctx.strokeRect(left, midY - sixH / 2, sixW, sixH);

  ctx.strokeRect(left + width - penW, midY - penH / 2, penW, penH);
  ctx.strokeRect(left + width - sixW, midY - sixH / 2, sixW, sixH);
}

function drawHeatmap(
  ctx: CanvasRenderingContext2D,
  points: NormalizedPoint[],
  left: number,
  top: number,
  width: number,
  height: number
) {
  const cols = 64;
  const rows = 40;
  const grid = new Float32Array(cols * rows);
  const sigma = 2.1;
  const radiusCells = 5;

  for (const pt of points) {
    if (pt.offPitch) continue;
    const cx = pt.nx * (cols - 1);
    const cy = pt.ny * (rows - 1);
    const x0 = Math.max(0, Math.floor(cx - radiusCells));
    const x1 = Math.min(cols - 1, Math.ceil(cx + radiusCells));
    const y0 = Math.max(0, Math.floor(cy - radiusCells));
    const y1 = Math.min(rows - 1, Math.ceil(cy + radiusCells));

    const speedBoost =
      pt.speedKmh > SPRINT_SPEED_KMH
        ? 1.55
        : pt.speedKmh > HIGH_INTENSITY_SPEED_KMH
        ? 1.25
        : 1.0;

    for (let gy = y0; gy <= y1; gy += 1) {
      for (let gx = x0; gx <= x1; gx += 1) {
        const d2 = (gx - cx) * (gx - cx) + (gy - cy) * (gy - cy);
        grid[gy * cols + gx] +=
          Math.exp(-d2 / (2 * sigma * sigma)) * speedBoost;
      }
    }
  }

  let maxVal = 0;
  for (let i = 0; i < grid.length; i += 1) {
    if (grid[i] > maxVal) maxVal = grid[i];
  }
  if (maxVal <= 0) return;

  const offscreen = document.createElement('canvas');
  offscreen.width = cols;
  offscreen.height = rows;
  const octx = offscreen.getContext('2d');
  if (!octx) return;

  const img = octx.createImageData(cols, rows);
  for (let i = 0; i < grid.length; i += 1) {
    const norm = Math.pow(grid[i] / maxVal, 0.72);
    if (norm < 0.04) continue;

    // Athletic thermal LUT: Deep Cobalt -> Electric Cyan -> Emerald -> Amber -> Crimson
    let r = 37;
    let g = 99;
    let b = 235;
    if (norm < 0.3) {
      const t = norm / 0.3;
      r = Math.round(37 + (56 - 37) * t);
      g = Math.round(99 + (189 - 99) * t);
      b = Math.round(235 + (248 - 235) * t);
    } else if (norm < 0.6) {
      const t = (norm - 0.3) / 0.3;
      r = Math.round(56 + (16 - 56) * t);
      g = Math.round(189 + (185 - 189) * t);
      b = Math.round(248 + (129 - 248) * t);
    } else if (norm < 0.82) {
      const t = (norm - 0.6) / 0.22;
      r = Math.round(16 + (245 - 16) * t);
      g = Math.round(185 + (158 - 185) * t);
      b = Math.round(129 + (11 - 129) * t);
    } else {
      const t = (norm - 0.82) / 0.18;
      r = Math.round(245 + (239 - 245) * t);
      g = Math.round(158 + (68 - 158) * t);
      b = Math.round(11 + (68 - 11) * t);
    }

    const idx = i * 4;
    img.data[idx] = r;
    img.data[idx + 1] = g;
    img.data[idx + 2] = b;
    img.data[idx + 3] = Math.round(Math.min(235, norm * 235));
  }
  octx.putImageData(img, 0, 0);

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(offscreen, left, top, width, height);
  ctx.restore();
}

export function PitchCanvas({
  hasGps,
  gpsTrack,
  spikesFiltered,
  pitchFootprint,
}: PitchCanvasProps) {
  const [mode, setMode] = useState<PitchMode>('trace');
  const [halfFilter, setHalfFilter] = useState<PitchHalfFilter>('all');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [boxSize, setBoxSize] = useState({ width: 0, height: 0 });

  const normalizedPoints = useMemo(
    () => (hasGps ? normalizePitchTrack(gpsTrack) : []),
    [hasGps, gpsTrack]
  );

  const hasHalfTags = useMemo(
    () =>
      normalizedPoints.some((p) => p.half === 1) &&
      normalizedPoints.some((p) => p.half === 2),
    [normalizedPoints]
  );

  const effectiveHalfFilter: PitchHalfFilter = hasHalfTags ? halfFilter : 'all';

  const displayPoints = useMemo(() => {
    if (effectiveHalfFilter === 'all') return normalizedPoints;
    return normalizedPoints.filter((p) => p.half === effectiveHalfFilter);
  }, [normalizedPoints, effectiveHalfFilter]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !hasGps || normalizedPoints.length < 2) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setBoxSize({
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        });
      }
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasGps, normalizedPoints.length]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (
      !canvas ||
      !hasGps ||
      normalizedPoints.length < 2 ||
      boxSize.width === 0 ||
      boxSize.height === 0
    ) {
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(boxSize.width * dpr);
    canvas.height = Math.round(boxSize.height * dpr);

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, boxSize.width, boxSize.height);

    // Background well
    ctx.fillStyle = '#0a111b';
    ctx.fillRect(0, 0, boxSize.width, boxSize.height);

    const padX = Math.max(18, boxSize.width * 0.045);
    const padY = Math.max(18, boxSize.height * 0.075);
    const pitchW = Math.max(40, boxSize.width - padX * 2);
    const pitchH = Math.max(40, boxSize.height - padY * 2);

    drawPitchMarkings(ctx, padX, padY, pitchW, pitchH);

    if (displayPoints.length < 2) {
      return;
    }

    if (mode === 'heat') {
      drawHeatmap(ctx, displayPoints, padX, padY, pitchW, pitchH);
    } else {
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      for (let i = 1; i < displayPoints.length; i += 1) {
        const a = displayPoints[i - 1];
        const b = displayPoints[i];
        if (a.offPitch || b.offPitch) continue;

        const x1 = padX + a.nx * pitchW;
        const y1 = padY + a.ny * pitchH;
        const x2 = padX + b.nx * pitchW;
        const y2 = padY + b.ny * pitchH;

        const segSpeed = Math.max(a.speedKmh, b.speedKmh);
        if (segSpeed > SPRINT_SPEED_KMH) {
          ctx.strokeStyle = '#f59e0b';
          ctx.lineWidth = 2.7;
        } else if (segSpeed > HIGH_INTENSITY_SPEED_KMH) {
          ctx.strokeStyle = '#22d3ee';
          ctx.lineWidth = 2.2;
        } else {
          ctx.strokeStyle = 'rgba(96, 165, 250, 0.78)';
          ctx.lineWidth = 1.55;
        }

        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }

      // Start & End markers (prefer on-pitch points)
      const inFieldPts = displayPoints.filter((p) => !p.offPitch);
      const markerPts = inFieldPts.length >= 2 ? inFieldPts : displayPoints;
      const first = markerPts[0];
      const last = markerPts[markerPts.length - 1];

      ctx.fillStyle = '#10b981';
      ctx.beginPath();
      ctx.arc(padX + first.nx * pitchW, padY + first.ny * pitchH, 4.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(padX + last.nx * pitchW, padY + last.ny * pitchH, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [hasGps, normalizedPoints.length, displayPoints, boxSize, mode]);

  // Auto-hidden with clean Indoor / No GPS notice when GPS is absent
  if (!hasGps || normalizedPoints.length < 2) {
    return (
      <section
        aria-label="Indoor session notice"
        className="surface-card rounded-2xl p-5 sm:p-6"
      >
        <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-amber-400/45 bg-amber-500/20 text-amber-200">
            <MapPinOff className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-white">
              Indoor / No-GPS Match
            </h2>
            <p className="mt-1 text-sm text-slate-200">
              No satellite track was recorded for this session, so the relative pitch canvas is hidden.
              Heart rate zones, Banister TRIMP workload, and post-match check-in remain fully tracked.
            </p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Pitch GPS movement map"
      className="surface-card rounded-2xl p-4 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-white">
              Where You Ran
            </h2>
            {pitchFootprint && (
              <span className="telemetry-num rounded-full border border-sky-400/45 bg-sky-500/20 px-2 py-0.5 font-mono text-[11px] font-medium text-sky-200">
                ~{pitchFootprint.lengthM}×{pitchFootprint.widthM}m
              </span>
            )}
          </div>
          <p className="text-xs text-slate-200 telemetry-num">
            GPS movement on the pitch (walk-offs filtered out
            {spikesFiltered > 0
              ? ` · ${spikesFiltered} GPS spike${spikesFiltered === 1 ? '' : 's'} >38 km/h removed`
              : ''}
            )
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasHalfTags && (
            <div
              role="group"
              aria-label="Match half filter"
              className="inline-flex rounded-xl border border-slate-300/30 bg-[#0a101b] p-1"
            >
              {(
                [
                  { value: 'all', label: 'Full' },
                  { value: 1, label: '1st Half' },
                  { value: 2, label: '2nd Half' },
                ] as const
              ).map((opt) => {
                const active = effectiveHalfFilter === opt.value;
                return (
                  <button
                    key={String(opt.value)}
                    type="button"
                    onClick={() => setHalfFilter(opt.value)}
                    aria-pressed={active}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'bg-sky-500/25 text-sky-100 ring-1 ring-sky-400/50'
                        : 'text-slate-200 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          )}

          <div
            role="group"
            aria-label="Pitch visualization mode"
            className="inline-flex rounded-xl border border-slate-300/30 bg-[#0a101b] p-1"
          >
            <button
              type="button"
              onClick={() => setMode('trace')}
              aria-pressed={mode === 'trace'}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                mode === 'trace'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-200 hover:text-white'
              }`}
            >
              <Route className="h-3.5 w-3.5" />
              <span>Run Path</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('heat')}
              aria-pressed={mode === 'heat'}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                mode === 'heat'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-200 hover:text-white'
              }`}
            >
              <Flame className="h-3.5 w-3.5" />
              <span>Heatmap</span>
            </button>
          </div>
        </div>
      </div>

      <div
        ref={containerRef}
        className="relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-slate-300/30 bg-[#080d16]"
      >
        <canvas
          ref={canvasRef}
          className="block h-full w-full"
          aria-label={
            mode === 'trace'
              ? 'GPS movement trace on relative pitch'
              : 'GPS positional heatmap on relative pitch'
          }
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-200">
        {mode === 'trace' ? (
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-4 rounded-full bg-blue-400" />
              Steady (≤15 km/h)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-4 rounded-full bg-cyan-400" />
              High-Intensity (&gt;15–18 km/h)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-4 rounded-full bg-amber-400" />
              Sprint (&gt;18 km/h)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              Start
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-red-400" />
              Finish
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <span>Low occupancy</span>
            <div className="h-2 w-28 rounded-full bg-gradient-to-r from-[#2563eb] via-[#10b981] via-[#f59e0b] to-[#ef4444]" />
            <span>High occupancy + intensity</span>
          </div>
        )}
      </div>
    </section>
  );
}
