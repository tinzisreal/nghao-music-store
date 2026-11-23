import React, { useEffect, useRef } from "react";
import { SnowflakeIcon } from "lucide-react";

interface Snowflake {
  x: number;
  y: number;
  radius: number;
  speedY: number;
  wind: number;
  opacity: number;
  swayOffset: number;
  swaySpeed: number;
  isCrystal: boolean;
  angle: number;
  spin: number;
}

const rand = (min: number, max: number) => min + Math.random() * (max - min);

const BULB_COLORS = [
  { fill: "#fb7185", glow: "rgba(251, 113, 133, 0.85)" }, // festive red-rose
  { fill: "#34d399", glow: "rgba(52, 211, 153, 0.85)" },  // pine emerald
  { fill: "#fcd34d", glow: "rgba(252, 211, 77, 0.9)" },   // warm gold
  { fill: "#7dd3fc", glow: "rgba(125, 211, 252, 0.85)" }  // ice blue
];

function drawCrystalSnowflake(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  angle: number,
  opacity: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.strokeStyle = `rgba(240, 249, 255, ${opacity})`;
  ctx.lineWidth = Math.max(0.9, r * 0.16);
  ctx.lineCap = "round";

  for (let arm = 0; arm < 6; arm++) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -r);
    // Small side branches on each crystal arm
    ctx.moveTo(0, -r * 0.55);
    ctx.lineTo(-r * 0.24, -r * 0.78);
    ctx.moveTo(0, -r * 0.55);
    ctx.lineTo(r * 0.24, -r * 0.78);
    ctx.stroke();
  }
  ctx.restore();
}

export function ChristmasEffect({ enabled }: { enabled: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!enabled) return;
    if (typeof window === "undefined") return;

    const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    if (prefersReduced) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animationId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener("resize", resize);

    const count = width < 640 ? 85 : 160;
    const flakes: Snowflake[] = Array.from({ length: count }, (_, idx) => {
      const isCrystal = idx % 5 === 0; // 20% crystal 6-arm snowflakes, 80% crisp snow particles
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        radius: isCrystal ? rand(4.5, 8.5) : rand(1.1, 3.6),
        speedY: isCrystal ? rand(0.55, 1.45) : rand(0.65, 2.4),
        wind: rand(-0.4, 1.2),
        opacity: isCrystal ? rand(0.45, 0.85) : rand(0.3, 0.88),
        swayOffset: Math.random() * Math.PI * 2,
        swaySpeed: rand(0.01, 0.024),
        isCrystal,
        angle: rand(0, Math.PI * 2),
        spin: rand(-0.015, 0.015)
      };
    });

    let tick = 0;
    const render = () => {
      if (!document.hidden) {
        tick += 1;
        ctx.clearRect(0, 0, width, height);

        for (let i = 0; i < flakes.length; i++) {
          const f = flakes[i];
          f.y += f.speedY;
          f.x += f.wind * 0.42 + Math.sin(tick * f.swaySpeed + f.swayOffset) * 0.38;
          if (f.isCrystal) {
            f.angle += f.spin;
          }

          if (f.y > height + f.radius + 4) {
            f.y = -f.radius - 4;
            f.x = Math.random() * width;
          }
          if (f.x > width + f.radius + 4) f.x = -f.radius;
          if (f.x < -f.radius - 4) f.x = width + f.radius;

          if (f.isCrystal) {
            drawCrystalSnowflake(ctx, f.x, f.y, f.radius, f.angle, f.opacity);
          } else {
            ctx.beginPath();
            ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(255, 255, 255, ${f.opacity})`;
            ctx.fill();
          }
        }
      }
      animationId = window.requestAnimationFrame(render);
    };

    animationId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(animationId);
      window.removeEventListener("resize", resize);
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-20 overflow-hidden">
      {/* Subtle frost glow top & bottom */}
      <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-sky-200/[0.07] via-emerald-300/[0.02] to-transparent" />

      {/* Festive curved fairy-lights wire along top edge */}
      <svg
        viewBox="0 0 1200 36"
        preserveAspectRatio="none"
        className="absolute inset-x-0 top-0 h-7 w-full opacity-90"
      >
        <path
          d="M0,4 Q75,22 150,6 T300,6 T450,6 T600,6 T750,6 T900,6 T1050,6 T1200,4"
          fill="none"
          stroke="rgba(255,255,255,0.22)"
          strokeWidth="1.5"
        />
        {Array.from({ length: 16 }).map((_, idx) => {
          const cx = 38 + idx * 75;
          const cy = idx % 2 === 0 ? 13 : 10;
          const bulb = BULB_COLORS[idx % BULB_COLORS.length];
          return (
            <g key={idx}>
              <circle cx={cx} cy={cy} r="5.5" fill={bulb.glow} opacity="0.35" />
              <circle cx={cx} cy={cy} r="2.8" fill={bulb.fill} />
            </g>
          );
        })}
      </svg>

      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}

export function SantaHatBadge() {
  return (
    <svg
      viewBox="0 0 40 32"
      aria-hidden
      className="pointer-events-none absolute -left-2 -top-2.5 h-6 w-7 -rotate-12 drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]"
    >
      {/* Red cone */}
      <path d="M7 22 C10 8, 22 3, 32 10 C27 14, 26 18, 27 22 Z" fill="#dc2626" />
      <path d="M12 19 C15 9, 23 6, 30 10 C25 13, 24 16, 25 20 Z" fill="#ef4444" opacity="0.6" />
      {/* White fur brim */}
      <rect x="4" y="20" width="25" height="6" rx="3" fill="#f8fafc" />
      {/* White pom-pom */}
      <circle cx="33" cy="11" r="3.6" fill="#ffffff" />
    </svg>
  );
}

export function ChristmasRibbon() {
  return (
    <div className="relative z-10 w-full select-none overflow-visible" aria-label="Merry Christmas">
      {/* Desktop / Tablet wide arched hanging ribbon */}
      <svg
        viewBox="0 0 1200 154"
        className="hidden h-auto w-full overflow-visible sm:block"
        role="img"
        aria-label="Merry Christmas"
      >
        <defs>
          <linearGradient id="ribbonRedGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#ef4444" />
            <stop offset="50%" stopColor="#dc2626" />
            <stop offset="100%" stopColor="#991b1b" />
          </linearGradient>
          <linearGradient id="ribbonGoldGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#fde68a" stopOpacity="0.65" />
            <stop offset="50%" stopColor="#fef08a" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#fde68a" stopOpacity="0.65" />
          </linearGradient>
          <filter id="ribbonShadow" x="-10%" y="-20%" width="120%" height="160%">
            <feDropShadow dx="0" dy="10" stdDeviation="8" floodColor="#7f1d1d" floodOpacity="0.55" />
          </filter>
          <filter id="textShadow" x="-10%" y="-20%" width="120%" height="150%">
            <feDropShadow dx="0" dy="2" stdDeviation="2" floodColor="#450a0a" floodOpacity="0.8" />
          </filter>
          {/* Đường dẫn chữ nằm đúng tâm quang học giữa dải ruy băng */}
          <path id="christmas-ribbon-text-curve" d="M 48,34 Q 600,168 1152,34" />
        </defs>

        {/* Dây treo vàng gắn từ mép card trên xuống 2 ghim */}
        <line x1="48" y1="-10" x2="48" y2="22" stroke="rgba(253,224,71,0.8)" strokeWidth="2.4" />
        <line x1="1152" y1="-10" x2="1152" y2="22" stroke="rgba(253,224,71,0.8)" strokeWidth="2.4" />

        {/* Đuôi ruy băng gập 2 bên căn khít vuông góc theo độ nghiêng đầu ruy băng */}
        <path d="M 52,6 L 6,20 L 20,40 L 2,62 L 48,46 Z" fill="#7f1d1d" />
        <path d="M 48,46 L 60,36 L 44,34 Z" fill="#450a0a" />
        <path d="M 1148,6 L 1194,20 L 1180,40 L 1198,62 L 1152,46 Z" fill="#7f1d1d" />
        <path d="M 1152,46 L 1140,36 L 1156,34 Z" fill="#450a0a" />

        {/* Thân dải ruy băng đỏ uốn vòng cung đều 2 bên */}
        <g filter="url(#ribbonShadow)">
          <path
            d="M 48,22 Q 600,156 1152,22"
            fill="none"
            stroke="url(#ribbonGoldGrad)"
            strokeWidth="58"
            strokeLinecap="butt"
          />
          <path
            d="M 48,22 Q 600,156 1152,22"
            fill="none"
            stroke="url(#ribbonRedGrad)"
            strokeWidth="54"
            strokeLinecap="butt"
          />
          {/* Hai đường chỉ thêu vàng song song đều mép trên & mép dưới */}
          <path
            d="M 53,2 Q 600,136 1147,2"
            fill="none"
            stroke="rgba(254,240,138,0.55)"
            strokeWidth="1.5"
            strokeDasharray="6 5"
          />
          <path
            d="M 43,42 Q 600,176 1157,42"
            fill="none"
            stroke="rgba(254,240,138,0.55)"
            strokeWidth="1.5"
            strokeDasharray="6 5"
          />
        </g>

        {/* Đinh ghim vàng 2 đầu treo */}
        <circle cx="48" cy="22" r="5.5" fill="#fde047" stroke="#7f1d1d" strokeWidth="1.6" />
        <circle cx="1152" cy="22" r="5.5" fill="#fde047" stroke="#7f1d1d" strokeWidth="1.6" />

        {/* Chữ Merry Christmas uốn cong chạy dọc vòng cung ruy băng */}
        <text
          fill="#ffffff"
          fontSize="36"
          letterSpacing="4"
          className="font-christmas"
          filter="url(#textShadow)"
        >
          <textPath href="#christmas-ribbon-text-curve" startOffset="50%" textAnchor="middle">
            ✦  Merry Christmas  ✦
          </textPath>
        </text>
      </svg>

      {/* Mobile wide arched hanging ribbon */}
      <svg
        viewBox="0 0 540 120"
        className="block h-auto w-full overflow-visible sm:hidden"
        role="img"
        aria-label="Merry Christmas"
      >
        <defs>
          <path id="christmas-ribbon-text-curve-sm" d="M 32,27 Q 270,117 508,27" />
        </defs>

        <line x1="32" y1="-8" x2="32" y2="18" stroke="rgba(253,224,71,0.8)" strokeWidth="2" />
        <line x1="508" y1="-8" x2="508" y2="18" stroke="rgba(253,224,71,0.8)" strokeWidth="2" />

        <path d="M 34,6 L 4,16 L 14,32 L 2,48 L 32,36 Z" fill="#7f1d1d" />
        <path d="M 506,6 L 536,16 L 526,32 L 538,48 L 508,36 Z" fill="#7f1d1d" />

        <path d="M 32,18 Q 270,108 508,18" fill="none" stroke="rgba(253,224,71,0.6)" strokeWidth="44" />
        <path d="M 32,18 Q 270,108 508,18" fill="none" stroke="#dc2626" strokeWidth="40" />
        <path
          d="M 36,3 Q 270,93 504,3"
          fill="none"
          stroke="rgba(254,240,138,0.5)"
          strokeWidth="1.2"
          strokeDasharray="5 4"
        />
        <path
          d="M 28,33 Q 270,123 512,33"
          fill="none"
          stroke="rgba(254,240,138,0.5)"
          strokeWidth="1.2"
          strokeDasharray="5 4"
        />

        <circle cx="32" cy="18" r="4" fill="#fde047" stroke="#7f1d1d" strokeWidth="1.2" />
        <circle cx="508" cy="18" r="4" fill="#fde047" stroke="#7f1d1d" strokeWidth="1.2" />

        <text fill="#ffffff" fontSize="24" letterSpacing="2" className="font-christmas">
          <textPath href="#christmas-ribbon-text-curve-sm" startOffset="50%" textAnchor="middle">
            ✦ Merry Christmas ✦
          </textPath>
        </text>
      </svg>
    </div>
  );
}

export function ChristmasToggle({
  enabled,
  onToggle
}: {
  enabled: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      title={enabled ? "Tắt hiệu ứng Giáng sinh" : "Bật hiệu ứng Giáng sinh"}
      aria-label={enabled ? "Tắt hiệu ứng Giáng sinh" : "Bật hiệu ứng Giáng sinh"}
      aria-pressed={enabled}
      className={`liquid-glass flex h-9 w-9 items-center justify-center rounded-full transition-colors duration-150 ${
        enabled
          ? "text-sky-200 ring-1 ring-sky-300/40 hover:bg-white/15"
          : "text-white/55 hover:bg-white/10 hover:text-white"
      }`}
    >
      <SnowflakeIcon
        className={`h-4 w-4 ${enabled ? "animate-spin" : ""}`}
        style={{ animationDuration: "14s" }}
        aria-hidden
      />
    </button>
  );
}
