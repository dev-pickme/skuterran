export type ShareCardTheme = "dark" | "light" | "sticker";

export const SHARE_CANVAS_W = 1080;
export const SHARE_CANVAS_H = 1350;

export interface ShareCardPalette {
  isLight: boolean;
  isSticker: boolean;
  textPrimary: string;
  textSecondary: string;
  cardBg: string;
  cardBorder: string;
  highlightBg: string;
}

export function getShareCardPalette(theme: ShareCardTheme): ShareCardPalette {
  const isLight = theme === "light";
  const isSticker = theme === "sticker";
  return {
    isLight,
    isSticker,
    textPrimary: isLight ? "#1C1C1E" : "#FFFFFF",
    textSecondary: isLight ? "#64748B" : "rgba(255, 255, 255, 0.72)",
    cardBg: isLight
      ? "#FFFFFF"
      : isSticker
        ? "rgba(20, 24, 22, 0.62)"
        : "rgba(255, 255, 255, 0.06)",
    cardBorder: isLight
      ? "#E6EAEF"
      : isSticker
        ? "rgba(255, 255, 255, 0.22)"
        : "rgba(255, 255, 255, 0.11)",
    highlightBg: isLight ? "#ECFDF3" : "rgba(55, 189, 107, 0.18)",
  };
}

export function paintShareCardBackground(
  ctx: CanvasRenderingContext2D,
  theme: ShareCardTheme,
  width = SHARE_CANVAS_W,
  height = SHARE_CANVAS_H
) {
  ctx.clearRect(0, 0, width, height);

  if (theme === "dark") {
    const bg = ctx.createLinearGradient(0, 0, width, height);
    bg.addColorStop(0, "#0F1B15");
    bg.addColorStop(0.45, "#15231C");
    bg.addColorStop(1, "#0B110E");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    const glow = ctx.createRadialGradient(width / 2, 140, 20, width / 2, 140, 620);
    glow.addColorStop(0, "rgba(55, 189, 107, 0.24)");
    glow.addColorStop(1, "rgba(55, 189, 107, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
  } else if (theme === "light") {
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, "#FFFFFF");
    bg.addColorStop(1, "#EEF3F0");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    const glow = ctx.createRadialGradient(width / 2, 100, 20, width / 2, 100, 560);
    glow.addColorStop(0, "rgba(55, 189, 107, 0.14)");
    glow.addColorStop(1, "rgba(55, 189, 107, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
  }
}

export function loadTintedLogo(color: string): Promise<HTMLCanvasElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = img.naturalWidth || 128;
      c.height = img.naturalHeight || 128;
      const ctx = c.getContext("2d");
      if (!ctx) {
        resolve(null);
        return;
      }
      ctx.drawImage(img, 0, 0, c.width, c.height);
      ctx.globalCompositeOperation = "source-in";
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, c.width, c.height);
      resolve(c);
    };
    img.onerror = () => resolve(null);
    img.src = "/logo.png";
  });
}

export function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export function truncateCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(`${out}...`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}...`;
}

export function drawShareBrandFooter(
  ctx: CanvasRenderingContext2D,
  textPrimary: string,
  isSticker: boolean,
  logo: HTMLCanvasElement | null,
  width = SHARE_CANVAS_W,
  height = SHARE_CANVAS_H
) {
  ctx.save();
  if (isSticker) {
    ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
    ctx.shadowBlur = 14;
  }
  const brandText = "skuterran.";
  ctx.font = "800 36px Inter, system-ui, sans-serif";
  const textWidth = ctx.measureText(brandText).width;
  const logoH = 44;
  const logoW = logo ? Math.round((logo.width / logo.height) * logoH) : 0;
  const gap = logo ? 14 : 0;
  const totalW = logoW + gap + textWidth;
  const startX = (width - totalW) / 2;
  const brandY = height - 64;

  if (logo) {
    ctx.drawImage(logo, startX, brandY - logoH + 8, logoW, logoH);
  }
  ctx.textAlign = "left";
  ctx.fillStyle = textPrimary;
  ctx.fillText(brandText, startX + logoW + gap, brandY);
  ctx.restore();
}
