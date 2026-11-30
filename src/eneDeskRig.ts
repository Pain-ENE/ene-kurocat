export type Point = { x: number; y: number };
type Side = 'left' | 'right';
export type HandPose = 'rest' | 'type' | 'grip' | 'left' | 'right' | 'middle' | 'scroll';

export const portraitHeight = 357;
export const fingertips = { left: { x: 146, y: 348 }, right: { x: 238, y: 348 } };

// Landmarks in the 2172 × 724 transparent illustration. Each sprite includes
// its own cuff, fingers, highlights and fabric folds.
const typing = { x: 1140, w: 332, shoulder: { x: 1234, y: 176 } };
const gripping = { x: 1700, w: 340, shoulder: { x: 1945, y: 176 } };

export function drawDeskArm(ctx: CanvasRenderingContext2D, img: HTMLImageElement,
  side: Side, tip: Point, pose: HandPose, pressure: number, scroll: number) {
  const mouse = pose !== 'type' && pose !== 'rest';
  const sprite = mouse || pose === 'rest' ? gripping : typing;
  const anchor = sprite === typing ? { x: 1432, y: 644 }
    : { x: pose === 'right' || pose === 'middle' ? 1755 : 1780, y: 619 };
  // Both source poses show the back of her anatomical right hand, which
  // appears on the viewer's left. Mirror only its opposite-side partner.
  const sign = side === 'left' ? 1 : -1;
  const shoulder = { x: side === 'left' ? 151 : 233, y: 248 };
  const dx = (tip.x - shoulder.x) * sign, dy = tip.y - shoulder.y;
  const sx = anchor.x - sprite.shoulder.x, sy = anchor.y - sprite.shoulder.y;
  const rotation = Math.max(-.80, Math.min(.80, Math.atan2(dy, dx) - Math.atan2(sy, sx)));
  // The fingers retain their illustrated proportions. Only the fabric
  // between the pinned shoulder and the cuff takes up the change in reach.
  const scale = .243;
  const endY = pose === 'scroll' ? scroll : mouse && pose !== 'grip' ? -3 * (1 - pressure) : 0;
  const seam = 501;
  ctx.save();
  ctx.translate(tip.x, tip.y + endY);
  ctx.scale(sign, 1);
  ctx.rotate(rotation);
  ctx.translate(-anchor.x * scale, -anchor.y * scale);
  ctx.scale(scale, scale);
  ctx.drawImage(img, sprite.x, seam, sprite.w, 151, sprite.x, seam, sprite.w, 151);
  // In wrist-local coordinates, shear the sleeve to its shoulder pin.
  // This keeps an outside key from rotating the thumb behind the wrist.
  const cos = Math.cos(rotation), sin = Math.sin(rotation);
  const shoulderDx = sx - (dx * cos + dy * sin) / scale;
  const shoulderDy = sy - (dy * cos - dx * sin) / scale;
  const span = sprite.shoulder.y - seam;
  ctx.translate(0, seam);
  ctx.transform(1, 0, shoulderDx / span, 1 + shoulderDy / span, 0, 0);
  ctx.drawImage(img, sprite.x, 130, sprite.w, seam - 129, sprite.x, 130 - seam, sprite.w, seam - 129);
  ctx.restore();
}
