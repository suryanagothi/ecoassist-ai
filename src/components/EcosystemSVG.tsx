import { forwardRef, useImperativeHandle, useRef } from 'react';
import type { EcosystemPart } from '../types';

export interface EcosystemProgress {
  river: number; // 0 to 1
  solar: number;
  trees: number;
  streets: number;
  sky: number;
}

export interface EcosystemHandle {
  captureSnapshot: () => Promise<string | null>;
}

interface EcosystemSVGProps {
  progress: EcosystemProgress;
  lastPulsePart: EcosystemPart | null;
  pulseKey: number;
  reducedMotion: boolean;
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

function lerpColor(hexA: string, hexB: string, t: number): string {
  const c = Math.max(0, Math.min(1, t));
  const a = parseInt(hexA.slice(1), 16);
  const b = parseInt(hexB.slice(1), 16);
  const r = Math.round(lerp((a >> 16) & 255, (b >> 16) & 255, c));
  const g = Math.round(lerp((a >> 8) & 255, (b >> 8) & 255, c));
  const bl = Math.round(lerp(a & 255, b & 255, c));
  return `#${((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1)}`;
}

export const EcosystemSVG = forwardRef<EcosystemHandle, EcosystemSVGProps>(
  function EcosystemSVG({ progress, lastPulsePart, pulseKey, reducedMotion }, ref) {
    const svgRef = useRef<SVGSVGElement | null>(null);

    useImperativeHandle(ref, () => ({
      async captureSnapshot(): Promise<string | null> {
        const svg = svgRef.current;
        if (!svg) return null;
        const serializer = new XMLSerializer();
        const svgString = serializer.serializeToString(svg);
        const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        try {
          const img = new Image();
          await new Promise<void>((resolve, reject) => {
            img.onload = () => resolve();
            img.onerror = () => reject(new Error('SVG snapshot failed'));
            img.src = url;
          });
          const canvas = document.createElement('canvas');
          canvas.width = 1280;
          canvas.height = 720;
          const ctx = canvas.getContext('2d');
          if (!ctx) return null;
          ctx.fillStyle = '#F6F4EE';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          return canvas.toDataURL('image/png');
        } finally {
          URL.revokeObjectURL(url);
        }
      },
    }));

    // Dynamic palette strictly driven by real session action completion
    const skyTop = lerpColor('#B7BDC1', '#5FA9D6', progress.sky);
    const skyBottom = lerpColor('#E3E4DF', '#DFF2F7', progress.sky);
    const hazeOpacity = lerp(0.55, 0, progress.sky);
    const sunOpacity = lerp(0.35, 1, progress.sky);
    const sunY = lerp(138, 92, progress.sky);

    const hillFar = lerpColor('#8D9A8F', '#6DA37F', (progress.trees + progress.sky) / 2);
    const hillMid = lerpColor('#7B8C7B', '#4A8962', (progress.trees + progress.river) / 2);
    const groundColor = lerpColor('#A7AD9B', '#7DB37C', (progress.streets + progress.trees) / 2);

    const riverDeep = lerpColor('#6D7A6E', '#1F7A94', progress.river);
    const riverLight = lerpColor('#8A9486', '#56B6CC', progress.river);
    const shimmerOpacity = lerp(0.08, 0.9, progress.river);

    const treeScale1 = lerp(0.58, 1.08, progress.trees);
    const treeScale2 = lerp(0.52, 1.05, progress.trees);
    const treeCanopy = lerpColor('#7B846B', '#2F7A52', progress.trees);
    const treeCanopyLight = lerpColor('#90987C', '#56A36D', progress.trees);
    const blossomOpacity = progress.trees > 0.3 ? lerp(0, 0.95, (progress.trees - 0.3) / 0.7) : 0;

    const panelFill = lerpColor('#4D555A', '#1E4F7A', progress.solar);
    const panelGlow = lerp(0, 0.75, progress.solar);
    const houseWall = lerpColor('#CFC9BC', '#F5EFE2', progress.solar);
    const windowGlow = lerpColor('#78807D', '#FFD466', progress.solar);

    const roadColor = lerpColor('#8C8B84', '#B9B8AE', progress.streets);
    const litterCountVisible = Math.round((1 - progress.streets) * 6);
    const binOpacity = lerp(0.45, 1, progress.streets);
    const flowerOpacity = lerp(0.08, 1, progress.streets);
    const lampGlow = lerp(0.05, 0.75, (progress.solar + progress.streets) / 2);

    const motionClass = (cls: string) => (reducedMotion ? '' : cls);

    const overall =
      (progress.river + progress.solar + progress.trees + progress.streets + progress.sky) / 5;

    return (
      <div className="relative w-full overflow-hidden rounded-2xl border border-[#D4E0D4] bg-[#E8F1EC]">
        <svg
          ref={svgRef}
          viewBox="0 0 960 440"
          role="img"
          aria-label={`Living ecosystem illustration: Sky ${Math.round(progress.sky * 100)}%, Solar Panels ${Math.round(progress.solar * 100)}%, Trees ${Math.round(progress.trees * 100)}%, River ${Math.round(progress.river * 100)}%, Clean Streets ${Math.round(progress.streets * 100)}%`}
          className="block h-auto w-full"
        >
          <defs>
            <linearGradient id="ecoSkyGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={skyTop} className="eco-transition" />
              <stop offset="100%" stopColor={skyBottom} className="eco-transition" />
            </linearGradient>
            <linearGradient id="ecoRiverGrad" x1="0" y1="0" x2="1" y2="0.4">
              <stop offset="0%" stopColor={riverLight} className="eco-transition" />
              <stop offset="55%" stopColor={riverDeep} className="eco-transition" />
              <stop offset="100%" stopColor={riverLight} className="eco-transition" />
            </linearGradient>
            <radialGradient id="ecoSunGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FFE58F" stopOpacity="0.95" />
              <stop offset="55%" stopColor="#FFD166" stopOpacity="0.3" />
              <stop offset="100%" stopColor="#FFD166" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="ecoSolarHalo" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#F5B942" stopOpacity="0.65" />
              <stop offset="100%" stopColor="#F5B942" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* 1. SKY */}
          <g id="layer-sky">
            <rect x="0" y="0" width="960" height="440" fill="url(#ecoSkyGrad)" />
            {/* Haze layer fades as climate/sky actions grow */}
            <rect
              x="0"
              y="0"
              width="960"
              height="270"
              fill="#B9B8AE"
              opacity={hazeOpacity}
              className="eco-transition"
            />
            {/* Sun & rays */}
            <g className="eco-transition" style={{ transform: `translateY(${sunY - 92}px)` }}>
              <circle
                cx="780"
                cy="92"
                r={lerp(42, 74, progress.sky)}
                fill="url(#ecoSunGlow)"
                opacity={sunOpacity}
                className="eco-transition"
              />
              <circle
                cx="780"
                cy="92"
                r="29"
                fill={lerpColor('#DFD9C7', '#FFE07A', progress.sky)}
                className="eco-transition"
              />
            </g>

            {/* Drifting clouds */}
            <g className={motionClass('eco-anim-cloud')} opacity={lerp(0.55, 0.96, progress.sky)}>
              <path
                d="M150 96 C150 82 165 72 182 74 C191 58 219 56 230 72 C249 71 262 82 262 96 Z"
                fill={lerpColor('#CBD0CC', '#FFFFFF', progress.sky)}
                className="eco-transition"
              />
            </g>
            <g
              className={motionClass('eco-anim-cloud-slow')}
              opacity={lerp(0.45, 0.92, progress.sky)}
            >
              <path
                d="M470 76 C470 65 482 57 495 58 C504 45 528 45 537 59 C552 58 564 66 564 76 Z"
                fill={lerpColor('#C9CECA', '#FFFFFF', progress.sky)}
                className="eco-transition"
              />
            </g>

            {/* Birds appear as sky clears */}
            {progress.sky >= 0.16 && (
              <g
                className={motionClass('eco-anim-bird')}
                stroke="#2C4E5A"
                strokeWidth="2.2"
                fill="none"
                strokeLinecap="round"
                opacity={lerp(0.3, 0.95, progress.sky)}
              >
                <path d="M590 120 Q598 111 606 120 Q614 111 622 120" />
                {progress.sky >= 0.45 && (
                  <path d="M640 100 Q646 93 652 100 Q658 93 664 100" />
                )}
                {progress.sky >= 0.75 && (
                  <path d="M350 104 Q356 97 362 104 Q368 97 374 104" />
                )}
              </g>
            )}
          </g>

          {/* Distant rolling hills */}
          <path
            d="M0 245 Q180 165 390 218 T760 202 T960 228 L960 440 L0 440 Z"
            fill={hillFar}
            className="eco-transition"
          />
          <path
            d="M0 272 Q210 212 450 258 T960 232 L960 440 L0 440 Z"
            fill={hillMid}
            className="eco-transition"
          />
          <rect
            x="0"
            y="290"
            width="960"
            height="150"
            fill={groundColor}
            className="eco-transition"
          />

          {/* 2. TREES & CANOPY */}
          <g id="layer-trees">
            {/* Left cluster */}
            {[
              { x: 90, y: 295, s: treeScale1, h: 68 },
              { x: 155, y: 282, s: treeScale2, h: 58 },
              { x: 225, y: 300, s: treeScale1 * 0.9, h: 60 },
              { x: 405, y: 266, s: treeScale2 * 0.85, h: 48 },
            ].map((t, idx) => (
              <g
                key={idx}
                className={`${motionClass('eco-anim-leaf')} eco-transition`}
                style={{
                  transformOrigin: `${t.x}px ${t.y}px`,
                  transform: `scale(${t.s})`,
                  animationDelay: `${idx * 0.7}s`,
                }}
              >
                <rect x={t.x - 5} y={t.y - t.h * 0.55} width="10" height={t.h * 0.58} rx="3" fill="#6F4F38" />
                <circle cx={t.x} cy={t.y - t.h * 0.78} r="28" fill={treeCanopy} className="eco-transition" />
                <circle
                  cx={t.x - 14}
                  cy={t.y - t.h * 0.65}
                  r="18"
                  fill={treeCanopyLight}
                  className="eco-transition"
                />
                <circle
                  cx={t.x + 15}
                  cy={t.y - t.h * 0.68}
                  r="17"
                  fill={treeCanopy}
                  className="eco-transition"
                />
                {blossomOpacity > 0.05 && (
                  <g opacity={blossomOpacity} className="eco-transition">
                    <circle cx={t.x - 9} cy={t.y - t.h * 0.88} r="3.2" fill="#F8D2D8" />
                    <circle cx={t.x + 11} cy={t.y - t.h * 0.78} r="2.8" fill="#FDE6A6" />
                    <circle cx={t.x + 2} cy={t.y - t.h * 0.62} r="2.6" fill="#F8D2D8" />
                  </g>
                )}
              </g>
            ))}

            {/* Right background tree */}
            <g
              className={`${motionClass('eco-anim-leaf')} eco-transition`}
              style={{
                transformOrigin: `878px 282px`,
                transform: `scale(${treeScale1})`,
              }}
            >
              <rect x="873" y="240" width="10" height="44" rx="3" fill="#6F4F38" />
              <circle cx="878" cy="222" r="29" fill={treeCanopy} className="eco-transition" />
              <circle cx="862" cy="233" r="18" fill={treeCanopyLight} className="eco-transition" />
              {blossomOpacity > 0.05 && (
                <g opacity={blossomOpacity}>
                  <circle cx="886" cy="212" r="3" fill="#FDE6A6" />
                  <circle cx="866" cy="226" r="2.6" fill="#F8D2D8" />
                </g>
              )}
            </g>
          </g>

          {/* 3. SOLAR PANELS & ECO HOME/HOSTEL */}
          <g id="layer-solar">
            {/* Soft solar glow aura */}
            <ellipse
              cx="660"
              cy="252"
              rx="135"
              ry="74"
              fill="url(#ecoSolarHalo)"
              opacity={panelGlow}
              className="eco-transition"
            />

            {/* Student Eco-House / Hostel */}
            <g>
              <rect x="572" y="218" width="128" height="74" rx="4" fill={houseWall} className="eco-transition" />
              <polygon points="558,220 636,176 714,220" fill="#5D4D3F" />
              {/* Warm lit windows */}
              <rect x="590" y="236" width="24" height="22" rx="3" fill={windowGlow} className="eco-transition" />
              <rect x="658" y="236" width="24" height="22" rx="3" fill={windowGlow} className="eco-transition" />
              <rect x="625" y="252" width="22" height="40" rx="3" fill="#7D5E44" />
              {/* Rooftop solar array */}
              <g transform="rotate(-24 662 198)">
                <rect
                  x="634"
                  y="188"
                  width="54"
                  height="22"
                  rx="2"
                  fill={panelFill}
                  stroke="#DDE6ED"
                  strokeWidth="1.8"
                  className="eco-transition"
                />
                <line x1="652" y1="188" x2="652" y2="210" stroke="#A6C8E2" strokeWidth="1" />
                <line x1="670" y1="188" x2="670" y2="210" stroke="#A6C8E2" strokeWidth="1" />
                <line x1="634" y1="199" x2="688" y2="199" stroke="#A6C8E2" strokeWidth="1" />
              </g>
            </g>

            {/* Standalone Ground Solar Array */}
            <g>
              <rect x="742" y="266" width="5" height="28" fill="#4B555B" />
              <rect x="804" y="266" width="5" height="28" fill="#4B555B" />
              <polygon
                points="726,272 820,272 830,240 738,240"
                fill={panelFill}
                stroke="#D8E5EE"
                strokeWidth="2"
                className="eco-transition"
              />
              <line x1="756" y1="240" x2="746" y2="272" stroke="#99C2DE" strokeWidth="1.1" />
              <line x1="784" y1="240" x2="774" y2="272" stroke="#99C2DE" strokeWidth="1.1" />
              <line x1="808" y1="240" x2="798" y2="272" stroke="#99C2DE" strokeWidth="1.1" />
              <line x1="732" y1="256" x2="825" y2="256" stroke="#99C2DE" strokeWidth="1.1" />
              {/* Gleam streaks */}
              <polygon
                points="742,240 755,240 744,272 732,272"
                fill="#FFFFFF"
                opacity={panelGlow * 0.45}
                className={motionClass('eco-anim-solar')}
              />
            </g>

            {/* Subtle energy indicator sparks */}
            {progress.solar >= 0.3 && (
              <g fill="#F5B942" className={motionClass('eco-anim-float')} opacity={lerp(0.3, 1, progress.solar)}>
                <circle cx="718" cy="218" r="3" />
                <circle cx="755" cy="224" r="2.5" />
                <circle cx="792" cy="214" r="3.2" />
              </g>
            )}
          </g>

          {/* 4. RIVER */}
          <g id="layer-river">
            <path
              d="M0 364 C160 330 295 344 435 370 C595 398 765 374 960 350 L960 440 L0 440 Z"
              fill="url(#ecoRiverGrad)"
              className="eco-transition"
            />
            {/* Water bank highlight */}
            <path
              d="M0 364 C160 330 295 344 435 370 C595 398 765 374 960 350"
              fill="none"
              stroke={lerpColor('#A7AD9B', '#98DDE8', progress.river)}
              strokeWidth="4"
              className="eco-transition"
            />

            {/* Animated water ripples */}
            <g
              stroke="#E6FAFD"
              strokeWidth="2.4"
              strokeLinecap="round"
              fill="none"
              opacity={shimmerOpacity}
              className={motionClass('eco-anim-river')}
            >
              <path d="M55 384 Q88 377 120 384" />
              <path d="M210 374 Q245 367 278 374" />
              <path d="M415 398 Q455 390 494 398" />
              <path d="M625 404 Q662 396 696 404" />
              <path d="M800 386 Q836 379 874 386" />
            </g>

            {/* Jumping/swimming fish silhouettes appear when river clears */}
            {progress.river >= 0.45 && (
              <g fill="#DDF8FC" opacity={lerp(0.25, 0.9, progress.river)} className={motionClass('eco-anim-float')}>
                <path d="M312 396 Q324 388 336 396 Q324 404 312 396 Z M336 396 L343 391 L343 401 Z" />
                {progress.river >= 0.78 && (
                  <path d="M742 396 Q753 389 764 396 Q753 403 742 396 Z M764 396 L770 392 L770 400 Z" />
                )}
              </g>
            )}

            {/* Reeds on river edge */}
            <g stroke={lerpColor('#767A68', '#2E7D54', progress.river)} strokeWidth="3" strokeLinecap="round">
              <path d="M138 350 Q135 330 130 318" />
              <path d="M146 349 Q149 327 153 314" />
              <path d="M518 380 Q514 360 510 348" />
              <path d="M526 381 Q530 361 535 352" />
            </g>
          </g>

          {/* 5. CLEAN STREETS & SORTED BINS */}
          <g id="layer-streets">
            {/* Winding pathway */}
            <path
              d="M0 326 Q240 298 480 322 T960 302 L960 330 Q720 348 480 348 T0 350 Z"
              fill={roadColor}
              className="eco-transition"
            />
            {/* Dashed path line */}
            <path
              d="M25 338 Q240 313 480 334 T940 316"
              fill="none"
              stroke="#E6E4DA"
              strokeWidth="2.5"
              strokeDasharray="10 14"
              opacity={lerp(0.25, 0.85, progress.streets)}
              className="eco-transition"
            />

            {/* Sorted recycling bins */}
            <g opacity={binOpacity} className="eco-transition">
              {/* Green wet bin */}
              <rect x="444" y="294" width="16" height="22" rx="3" fill="#2D6A4F" />
              <rect x="442" y="291" width="20" height="5" rx="2" fill="#1E4D38" />
              {/* Blue dry/recycle bin */}
              <rect x="466" y="294" width="16" height="22" rx="3" fill="#1D6F8A" />
              <rect x="464" y="291" width="20" height="5" rx="2" fill="#145166" />
              {/* Amber e-waste/haz bin */}
              <rect x="488" y="294" width="16" height="22" rx="3" fill="#D98B2B" />
              <rect x="486" y="291" width="20" height="5" rx="2" fill="#A66617" />
            </g>

            {/* Solar street lamp */}
            <g>
              <rect x="530" y="246" width="4" height="68" fill="#3B4942" />
              <circle cx="532" cy="244" r="7" fill="#FFF3B0" />
              <circle cx="532" cy="244" r="22" fill="#FFE066" opacity={lampGlow * 0.45} className="eco-transition" />
            </g>

            {/* Wildflowers appear as streets stay clean */}
            <g opacity={flowerOpacity} className="eco-transition">
              <circle cx="298" cy="336" r="3.4" fill="#F4A261" />
              <circle cx="312" cy="340" r="3" fill="#E9C46A" />
              <circle cx="326" cy="335" r="3.4" fill="#E76F51" />
              <circle cx="678" cy="328" r="3.4" fill="#F4A261" />
              <circle cx="694" cy="332" r="3" fill="#E9C46A" />
              <circle cx="848" cy="322" r="3.4" fill="#F8D2D8" />
            </g>

            {/* Litter pieces vanish one by one as street/waste actions are completed */}
            {litterCountVisible > 0 && (
              <g aria-hidden="true">
                {[
                  { x: 185, y: 334, r: 10 },
                  { x: 256, y: 325, r: -14 },
                  { x: 356, y: 338, r: 20 },
                  { x: 590, y: 335, r: -8 },
                  { x: 642, y: 328, r: 15 },
                  { x: 785, y: 320, r: -22 },
                ]
                  .slice(0, litterCountVisible)
                  .map((p, idx) => (
                    <rect
                      key={idx}
                      x={p.x}
                      y={p.y}
                      width="11"
                      height="6"
                      rx="1.5"
                      fill={idx % 2 === 0 ? '#D8D4C8' : '#C98A7A'}
                      transform={`rotate(${p.r} ${p.x + 5} ${p.y + 3})`}
                      className="eco-transition"
                    />
                  ))}
              </g>
            )}
          </g>

          {/* Celebration pulse ring on the exact ecosystem part just improved */}
          {lastPulsePart && !reducedMotion && (
            <g key={`${lastPulsePart}-${pulseKey}`} pointerEvents="none">
              {(() => {
                const coords: Record<EcosystemPart, { cx: number; cy: number; r: number; color: string }> = {
                  sky: { cx: 780, cy: 92, r: 78, color: '#4F89A6' },
                  solar: { cx: 750, cy: 250, r: 85, color: '#E5A812' },
                  trees: { cx: 155, cy: 250, r: 88, color: '#2D6A4F' },
                  streets: { cx: 474, cy: 306, r: 72, color: '#5B6E43' },
                  river: { cx: 460, cy: 392, r: 76, color: '#1D6F8A' },
                };
                const c = coords[lastPulsePart];
                return (
                  <circle
                    cx={c.cx}
                    cy={c.cy}
                    r={c.r}
                    fill="none"
                    stroke={c.color}
                    strokeWidth="5"
                    className="eco-pulse-ring"
                  />
                );
              })()}
            </g>
          )}
        </svg>

        {/* Subtle corner status chip showing honest overall action progress */}
        <div className="pointer-events-none absolute top-3 left-3 flex items-center gap-2 rounded-full border border-white/70 bg-white/85 px-3 py-1 text-xs font-medium text-[#1B3227] shadow-sm backdrop-blur-sm">
          <span
            className="inline-block h-2 w-2 rounded-full"
            style={{ backgroundColor: lerpColor('#9BA095', '#2D6A4F', overall) }}
          />
          <span>Ecosystem Health</span>
          <span className="font-mono-num font-semibold">{Math.round(overall * 100)}%</span>
        </div>
      </div>
    );
  }
);
