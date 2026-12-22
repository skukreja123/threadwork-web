import { useEffect, useRef, useState } from 'react';
import { mapFromPhotoPoint, mapToPhotoPoint } from './shapes';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const theme = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

function photoPoint(area, x, y, width, height) {
  const point = mapToPhotoPoint(area, x, y);
  return { x: point.x * width, y: point.y * height };
}

function drawTriangle(context, image, source, destination) {
  const [s1, s2, s3] = source;
  const [d1, d2, d3] = destination;
  const determinant = (s1.x - s3.x) * (s2.y - s3.y) - (s2.x - s3.x) * (s1.y - s3.y);
  if (Math.abs(determinant) < 0.0001) return;
  const a = ((d1.x - d3.x) * (s2.y - s3.y) - (d2.x - d3.x) * (s1.y - s3.y)) / determinant;
  const c = ((s1.x - s3.x) * (d2.x - d3.x) - (s2.x - s3.x) * (d1.x - d3.x)) / determinant;
  const b = ((d1.y - d3.y) * (s2.y - s3.y) - (d2.y - d3.y) * (s1.y - s3.y)) / determinant;
  const d = ((s1.x - s3.x) * (d2.y - d3.y) - (s2.x - s3.x) * (d1.y - d3.y)) / determinant;
  const e = d3.x - a * s3.x - c * s3.y;
  const f = d3.y - b * s3.x - d * s3.y;
  context.save();
  context.beginPath();
  context.moveTo(d1.x, d1.y);
  context.lineTo(d2.x, d2.y);
  context.lineTo(d3.x, d3.y);
  context.closePath();
  context.clip();
  context.setTransform(a, b, c, d, e, f);
  context.drawImage(image, 0, 0);
  context.restore();
}

function createArtwork(image, design) {
  const aspect = image.naturalWidth / image.naturalHeight;
  const width = 768;
  const height = Math.max(2, Math.round(width / aspect));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (design.mode === 'embroidery') {
    context.shadowColor = theme('--ink');
    context.shadowBlur = Math.max(5, width / 60);
    context.shadowOffsetY = Math.max(2, width / 180);
  }
  context.translate(width / 2, height / 2);
  context.rotate(((design.rotation || 0) * Math.PI) / 180);
  context.drawImage(image, -width / 2, -height / 2, width, height);
  context.setTransform(1, 0, 0, 1, 0, 0);
  if (design.mode === 'embroidery') {
    context.shadowColor = 'transparent';
    context.globalCompositeOperation = 'source-atop';
    context.lineWidth = Math.max(2, width / 100);
    for (let x = -height; x < width; x += Math.max(6, width / 45)) {
      context.strokeStyle = theme('--accent');
      context.beginPath();
      context.moveTo(x, 0);
      context.lineTo(x + height, height);
      context.stroke();
      context.strokeStyle = theme('--surface');
      context.beginPath();
      context.moveTo(x + context.lineWidth * 1.4, 0);
      context.lineTo(x + height + context.lineWidth * 1.4, height);
      context.stroke();
    }
  }
  return canvas;
}

function paintPhoto(canvas, photo, image, design, area) {
  const scale = Math.min(1, 1600 / Math.max(photo.naturalWidth, photo.naturalHeight));
  const width = Math.round(photo.naturalWidth * scale);
  const height = Math.round(photo.naturalHeight * scale);
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(photo, 0, 0, width, height);
  if (!image || !design) return;

  const artwork = createArtwork(image, design);
  context.save();
  context.beginPath();
  area.forEach(([x, y], index) => {
    if (index === 0) context.moveTo(x * width, y * height);
    else context.lineTo(x * width, y * height);
  });
  context.closePath();
  context.clip();
  context.globalCompositeOperation = 'multiply';
  context.globalAlpha = design.mode === 'embroidery' ? 1 : 0.92;

  if (design.photoPoint) {
    const centerX = design.photoPoint.x * width;
    const centerY = design.photoPoint.y * height;
    const artWidth = (width * design.size) / 400;
    const artHeight = artWidth * (artwork.height / artwork.width);
    context.translate(centerX, centerY);
    context.rotate(((design.rotation || 0) * Math.PI) / 180);
    context.drawImage(artwork, -artWidth / 2, -artHeight / 2, artWidth, artHeight);
    context.restore();
    return;
  }

  const localWidth = design.size;
  const localHeight = (design.size * (400 / 440) * artwork.height) / artwork.width;
  const left = design.x - localWidth / 2;
  const top = design.y - localHeight / 2;
  const divisions = 8;
  for (let row = 0; row < divisions; row++) {
    for (let column = 0; column < divisions; column++) {
      const u0 = column / divisions;
      const u1 = (column + 1) / divisions;
      const v0 = row / divisions;
      const v1 = (row + 1) / divisions;
      const source = [
        { x: u0 * artwork.width, y: v0 * artwork.height },
        { x: u1 * artwork.width, y: v0 * artwork.height },
        { x: u0 * artwork.width, y: v1 * artwork.height },
        { x: u1 * artwork.width, y: v1 * artwork.height },
      ];
      const destinations = [
        photoPoint(area, left + u0 * localWidth, top + v0 * localHeight, width, height),
        photoPoint(area, left + u1 * localWidth, top + v0 * localHeight, width, height),
        photoPoint(area, left + u0 * localWidth, top + v1 * localHeight, width, height),
        photoPoint(area, left + u1 * localWidth, top + v1 * localHeight, width, height),
      ];
      drawTriangle(
        context,
        artwork,
        [source[0], source[1], source[2]],
        [destinations[0], destinations[1], destinations[2]]
      );
      drawTriangle(
        context,
        artwork,
        [source[1], source[3], source[2]],
        [destinations[1], destinations[3], destinations[2]]
      );
    }
  }
  context.restore();
}

export default function PhotoStage({ photo, name, design, area, onMove, onTransform }) {
  const canvasRef = useRef(null);
  const imageRef = useRef(null);
  const drag = useRef(null);
  const pointers = useRef(new Map());
  const pinch = useRef(null);
  const [photoImage, setPhotoImage] = useState(null);
  const [designImage, setDesignImage] = useState(null);
  const [plain, setPlain] = useState(false);

  useEffect(() => {
    setPlain(false);
    setPhotoImage(null);
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => setPhotoImage(image);
    image.onerror = () => setPlain(true);
    image.src = photo;
  }, [photo]);

  useEffect(() => {
    if (!design?.src) {
      setDesignImage(null);
      return;
    }
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => setDesignImage(image);
    image.onerror = () => setDesignImage(null);
    image.src = design.src;
  }, [design?.src]);

  useEffect(() => {
    if (photoImage && canvasRef.current) {
      paintPhoto(canvasRef.current, photoImage, designImage, design, area);
    }
  }, [
    photoImage,
    designImage,
    design?.x,
    design?.y,
    design?.size,
    design?.rotation,
    design?.mode,
    design?.photoPoint,
    area,
  ]);

  const localPoint = (event) => {
    const target = canvasRef.current || imageRef.current;
    const rect = target.getBoundingClientRect();
    const point = {
      x: (event.clientX - rect.left) / rect.width,
      y: (event.clientY - rect.top) / rect.height,
    };
    return mapFromPhotoPoint(area, point);
  };
  const begin = (event) => {
    if (!onMove || !design || !designImage || !photoImage) return;
    const point = localPoint(event);
    const halfWidth = design.size / 2;
    const halfHeight =
      (design.size * (400 / 440) * designImage.naturalWidth) / designImage.naturalHeight / 2;
    if (Math.abs(point.x - design.x) > halfWidth || Math.abs(point.y - design.y) > halfHeight)
      return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    drag.current = { x: design.x - point.x, y: design.y - point.y };
    event.preventDefault();
  };
  const move = (event) => {
    if (pointers.current.has(event.pointerId)) {
      pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    }
    if (pointers.current.size > 1 && design && onTransform) {
      const points = [...pointers.current.values()];
      const distance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
      if (!pinch.current) pinch.current = { distance: Math.max(distance, 1), size: design.size };
      onTransform({
        size: clamp(pinch.current.size * (distance / pinch.current.distance), 0.05, 0.56),
      });
      return;
    }
    if (!drag.current) return;
    const point = localPoint(event);
    onMove(
      clamp(point.x + drag.current.x, 0.02, 0.98),
      clamp(point.y + drag.current.y, 0.02, 0.98)
    );
  };
  const end = (event) => {
    pointers.current.delete(event.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (!pointers.current.size) drag.current = null;
  };

  const mapped = design && mapToPhotoPoint(area, design.x, design.y);
  const averageAreaWidth =
    (Math.hypot(area[1][0] - area[0][0], area[1][1] - area[0][1]) +
      Math.hypot(area[2][0] - area[3][0], area[2][1] - area[3][1])) /
    2;
  if (plain) {
    return (
      <div className="photobox">
        <img
          ref={imageRef}
          className="photo"
          src={photo}
          alt={name}
          onPointerDown={begin}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={end}
          style={{ cursor: onMove ? 'grab' : 'default' }}
        />
        {design?.src && mapped && (
          <img
            className="overlay still"
            src={design.src}
            alt="Your design"
            style={{
              left: `${mapped.x * 100}%`,
              top: `${mapped.y * 100}%`,
              width: `${design.size * averageAreaWidth * 100}%`,
              transform: `translate(-50%, -50%) rotate(${design.rotation || 0}deg)`,
            }}
          />
        )}
      </div>
    );
  }
  return (
    <div className="photobox">
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={name}
        onPointerDown={begin}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        style={{ cursor: onMove ? 'grab' : 'default' }}
      />
    </div>
  );
}
