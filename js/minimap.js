(function (global) {
  "use strict";

  const SpeedGlitch = (global.SpeedGlitch = global.SpeedGlitch || {});

  let containerEl = null;
  let canvas = null;
  let ctx = null;

  function init(containerId, canvasId) {
    containerEl = document.getElementById(containerId || "minimap-container");
    canvas = document.getElementById(canvasId || "minimap-canvas");
    if (!canvas) return;

    ctx = canvas.getContext("2d");
    canvas.width = 144;
    canvas.height = 144;
  }

  function setVisible(visible) {
    if (!containerEl) return;
    containerEl.style.display = visible ? "flex" : "none";
  }

  function update(state) {
    if (!state.inGame || !ctx || !canvas) return;

    const { pos, segL, N, lines, mapLength, scoreVal, cars } = state;
    const width = canvas.width;
    const height = canvas.height;
    const playerSegmentIndex = (pos / segL) | 0;
    const ROAD_SEGMENTS_TO_SHOW = 40;

    ctx.clearRect(0, 0, width, height);

    // Neutral charcoal radar backdrop
    ctx.fillStyle = "#262626";
    ctx.fillRect(0, 0, width, height);

    // Subtle radar grid lines
    ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
    ctx.lineWidth = 1;
    for (let g = 24; g < width; g += 24) {
      ctx.beginPath();
      ctx.moveTo(g, 0);
      ctx.lineTo(g, height);
      ctx.moveTo(0, g);
      ctx.lineTo(width, g);
      ctx.stroke();
    }

    const startX = width / 2;
    const startY = height - 14;
    const verticalStep = (height - 26) / ROAD_SEGMENTS_TO_SHOW;

    // Precompute road centerline points for curve + rival blips
    const points = [];
    let cumulativeCurve = 0;
    let x = startX;
    let y = startY;

    for (let i = 0; i < ROAD_SEGMENTS_TO_SHOW; i++) {
      const segmentIdx = (playerSegmentIndex + i) % N;
      const line = lines[segmentIdx];
      points.push({ x: x, y: y, segIdx: segmentIdx });

      if (!line) continue;
      y -= verticalStep;
      cumulativeCurve += (line.curve || 0) / 10000;
      x += cumulativeCurve * 20;
      x = Math.max(18, Math.min(width - 18, x));
    }

    // Road outer casing
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    ctx.beginPath();
    for (let i = 0; i < points.length; i++) {
      if (i === 0) ctx.moveTo(points[i].x, points[i].y);
      else ctx.lineTo(points[i].x, points[i].y);
    }
    ctx.lineWidth = 12;
    ctx.strokeStyle = "rgba(37, 216, 177, 0.25)";
    ctx.stroke();

    // Road core line
    ctx.lineWidth = 6;
    ctx.strokeStyle = "#e6eef2";
    ctx.stroke();

    // Rival blips ahead on the minimap
    if (Array.isArray(cars)) {
      for (const car of cars) {
        if (!car.isActive) continue;
        let segDiff = (car.pos | 0) - playerSegmentIndex;
        if (segDiff < 0) segDiff += N;
        if (segDiff > 0 && segDiff < ROAD_SEGMENTS_TO_SHOW) {
          const pt = points[segDiff];
          if (pt) {
            const laneOffset = (car.currentLaneX + 0.5) * 2.2;
            ctx.fillStyle = car.speedMultiplier < 0 ? "#ff6b6b" : "#f4f430";
            ctx.beginPath();
            ctx.arc(pt.x + laneOffset, pt.y, 3.2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }

    // Finish marker when approaching the end of the track
    const remainingRatio = Math.max(0, (mapLength - scoreVal) / mapLength);
    if (remainingRatio <= 0.15) {
      const finishIdx = Math.min(
        points.length - 1,
        Math.max(1, Math.round((remainingRatio / 0.15) * (points.length - 1)))
      );
      const fp = points[finishIdx];
      if (fp) {
        ctx.strokeStyle = "#ff4d4d";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(fp.x - 6, fp.y - 6);
        ctx.lineTo(fp.x + 6, fp.y + 6);
        ctx.moveTo(fp.x + 6, fp.y - 6);
        ctx.lineTo(fp.x - 6, fp.y + 6);
        ctx.stroke();
      }
    }

    // Player marker
    ctx.fillStyle = "#25d8b1";
    ctx.beginPath();
    ctx.arc(startX, startY, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#111111";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.restore();
  }

  SpeedGlitch.Minimap = {
    init: init,
    setVisible: setVisible,
    update: update,
  };
})(window);
