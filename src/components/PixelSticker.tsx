import { STICKER_SPRITES, type StickerId } from '../lib/pixelAvatar';

export const STICKER_LABELS: Record<StickerId, string> = {
  heart: STICKER_SPRITES.heart.label,
  star: STICKER_SPRITES.star.label,
  sparkle: STICKER_SPRITES.sparkle.label,
};

/** Tiny 7×7 pixel sticker: heart, star or sparkle. Purely decorative. */
export function PixelSticker({ id, className }: { id: StickerId; className?: string }) {
  const sprite = STICKER_SPRITES[id];
  return (
    <svg
      viewBox="0 0 7 7"
      shapeRendering="crispEdges"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      {sprite.rows.flatMap((row, y) =>
        row.split('').map((cell, x) =>
          cell === '1' ? (
            <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={sprite.color} />
          ) : null
        )
      )}
    </svg>
  );
}
