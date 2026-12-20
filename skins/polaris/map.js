/* Polaris-VI · a local day/night chart. No tiles, tracking or location API. */
(() => {
  'use strict';
  const rad = Math.PI / 180, circle = Math.PI * 2;
  const x = lon => (lon + 180) / 360;
  const y = lat => (84 - lat) / 150;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const views = new WeakMap();
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  let land;

  function dot(ctx, px, py, radius, fill) {
    ctx.beginPath();
    ctx.arc(px, py, radius, 0, circle);
    ctx.fillStyle = fill;
    ctx.fill();
  }

  // Interpolate two palettes by solar elevation. Using the dot product
  // keeps the twilight band continuous through the equinox and date line.
  function globe(ctx, width, height, sun, dark, scale) {
    const tint = document.createElement('canvas');
    const cols = 240, rows = 100;
    tint.width = cols; tint.height = rows * 2;
    const brush = tint.getContext('2d');
    const colors = brush.createImageData(cols, rows * 2);
    const water = dark ? [0x090f26,0x222952,0x7b4564,0xdda06f,0xe3d2b0] :
      [0x121933,0x2a3362,0x90536d,0xffc187,0xfff3d9];
    const shore = dark ? [0x303860,0x56547b,0xa65b6b,0xaf714f,0x998060] :
      [0x363e6a,0x5c5a86,0xb66973,0xdc865c,0xc6aa82];
    const palettes = [water, shore], stops = [-.85, -.22, -.07, .06, .43];
    const cos = Array.from({length:cols}, (_, i) =>
      Math.cos(rad * ((i + .5) / cols * 360 - 180 - sun.lon)) * Math.cos(sun.dec));
    for (let j = 0; j < rows; j++) {
      const lat = rad * (84 - (j + .5) / rows * 150);
      const a = Math.sin(lat) * Math.sin(sun.dec), b = Math.cos(lat);
      for (let i = 0; i < cols; i++) {
        const light = a + b * cos[i];
        let k = 0;
        while (k < stops.length - 2 && light > stops[k + 1]) k++;
        const u = clamp((light - stops[k]) / (stops[k + 1] - stops[k]), 0, 1);
        for (let layer = 0; layer < 2; layer++) {
          const palette = palettes[layer];
          let p = ((j + rows * layer) * cols + i) * 4;
          for (let shift = 16; shift >= 0; shift -= 8) {
            colors.data[p++] = ((palette[k] >> shift) & 255) * (1 - u) + ((palette[k + 1] >> shift) & 255) * u;
          }
          colors.data[p] = 255;
        }
      }
    }
    brush.putImageData(colors, 0, 0);
    ctx.drawImage(tint, 0, 0, cols, rows, 0, 0, width, height);

    ctx.save();
    const matrix = ctx.getTransform();
    ctx.scale(width / 3600, height / 1500);
    ctx.translate(0, -60);
    ctx.clip(land, 'evenodd');
    ctx.setTransform(matrix);
    ctx.drawImage(tint, 0, rows, cols, rows, 0, 0, width, height);
    // A small screenprint texture recalls the paper maps in the login poster.
    const tile = document.createElement('canvas');
    tile.width = tile.height = 12;
    const dots = tile.getContext('2d');
    for (const t of [3, 9]) dot(dots, t, t, 2.25, '#ffedcd73');
    const texture = ctx.createPattern(tile, 'repeat');
    if (texture?.setTransform) {
      texture.setTransform(new DOMMatrix().scale(.34 * scale));
      ctx.fillStyle = texture;
      ctx.fillRect(0, 0, width, height);
    }
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = '#9b86924f';
    ctx.lineWidth = .7;
    ctx.beginPath();
    for (let lon = -150; lon < 180; lon += 30) {
      ctx.moveTo(x(lon) * width, 0); ctx.lineTo(x(lon) * width, height);
    }
    for (let lat = -60; lat <= 75; lat += 30) {
      ctx.moveTo(0, y(lat) * height); ctx.lineTo(width, y(lat) * height);
    }
    ctx.stroke();
    ctx.setLineDash([3, 4]);
    ctx.strokeStyle = '#a3897fa8';
    ctx.beginPath();
    ctx.moveTo(0, y(0) * height); ctx.lineTo(width, y(0) * height);
    ctx.moveTo(width / 2, 0); ctx.lineTo(width / 2, height);
    ctx.stroke();
    ctx.restore();

    // Repeat the sun at the seam so that a partially visible halo wraps, too.
    for (const shift of [-1, 0, 1]) {
      const sx = (x(sun.lon) + shift) * width;
      if (sx < -42 || sx > width + 42) continue;
      ctx.save();
      ctx.translate(sx, y(sun.lat) * height);
      ctx.scale(scale, scale);
      const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 39);
      glow.addColorStop(0, '#ffc448c0'); glow.addColorStop(1, '#ff963400');
      dot(ctx, 0, 0, 39, glow);
      dot(ctx, 0, 0, 6, '#fa5826');
      dot(ctx, 0, 0, 4.3, '#ffec93');
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = '#e45228';
      for (let i = 0; i < 8; i++) {
        ctx.rotate(Math.PI / 4);
        ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(i % 2 ? 14 : 12, 0); ctx.stroke();
      }
      ctx.restore();
    }
  }

  // Fan labels away from nearby stations. Positions only depend on the city
  // set and viewport, so highlighting a station never moves the hit targets.
  function place(points, width, height, scale) {
    const w = Math.round(36 * scale), h = Math.round(19 * scale);
    const boxes = [];
    const places = window.PolarisTime?.cities || [];
    for (const p of points) {
      let vx = 0, vy = 0, best = Infinity, box;
      for (const q of points) {
        const dx = p.x - q.x, dy = p.y - q.y;
        const d = Math.max(1, dx * dx + dy * dy);
        if (d < 4 * w * w) { vx += dx / d; vy += dy / d; }
      }
      const angle = Math.atan2(vy, vx || (p.x < width / 2 ? -1e-6 : 1e-6));
      for (let ring = 0; ring < 7; ring++) {
        for (let i = 0; i < 12; i++) {
          const a = i * circle / 12;
          const dx = Math.cos(a) * (w / 2 + 12 * scale + ring * h);
          const dy = Math.sin(a) * (h / 2 + 13 * scale + ring * h);
          const left = clamp(Math.round(p.x + dx - w / 2), 3, width - w - 3);
          const top = clamp(Math.round(p.y + dy - h / 2), 3, height - h - 3);
          const cx = left + w / 2, cy = top + h / 2;
          const inside = (px, py, pad) => Math.abs(cx - px) < w / 2 + pad && Math.abs(cy - py) < h / 2 + pad;
          if (boxes.some(b => Math.abs(b.cx - cx) < w + 3 && Math.abs(b.cy - cy) < h + 3)
            || points.some(q => inside(q.x, q.y, 7 * scale))) continue;
          let score = ring * 1.6 + 1 - Math.cos(a - angle);
          // Leave unselected stations such as Tokyo reachable on the chart.
          for (const c of places) if (inside(x(c.lon) * width, y(c.lat) * height, 2)) score += .9;
          if (score < best) {
            best = score;
            box = {left, top, w, h, cx, cy, point:p};
          }
        }
        if (best < (ring + 1) * 1.6) break;
      }
      if (box) boxes.push(box);
    }
    return boxes;
  }

  function stationsLayer(ctx, points, labels, active, scale) {
    ctx.save();
    ctx.lineJoin = 'round';
    for (const b of labels) {
      ctx.beginPath(); ctx.moveTo(b.point.x, b.point.y); ctx.lineTo(b.cx, b.cy);
      ctx.lineWidth = 2.5 * scale; ctx.strokeStyle = '#fff8deab'; ctx.stroke();
      ctx.lineWidth = scale; ctx.strokeStyle = b.point === active ? '#d93216' : '#262c50'; ctx.stroke();
    }
    for (const b of labels) {
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(b.left, b.top, b.w, b.h, 4 * scale);
      else ctx.rect(b.left, b.top, b.w, b.h);
      ctx.fillStyle = b.point === active ? '#ce2d19' : '#151c37';
      ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = '#fff3dcdf'; ctx.stroke();
      ctx.fillStyle = '#fffaf0';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '700 ' + 12.5 * scale + 'px Consolas,monospace';
      ctx.fillText(b.point.city.id, b.cx, b.cy + .5);
    }
    for (const p of points) {
      const distance = Math.min(...points.filter(q => q !== p).map(q => Math.hypot(q.x - p.x, q.y - p.y)));
      const size = Math.min(p === active ? 5.4 * scale : 4.1 * scale, Math.max(1.6, distance * .42));
      dot(ctx, p.x, p.y, size + 1.1, '#fff8de');
      dot(ctx, p.x, p.y, size, p === active ? '#e82b12' : '#fc5e31');
      if (p === active) {
        dot(ctx, p.x, p.y, size * .4, '#fff6c7');
        ctx.beginPath(); ctx.arc(p.x, p.y, 9.2 * scale, 0, circle);
        ctx.strokeStyle = '#f3391b'; ctx.lineWidth = 1.25 * scale; ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Pick the shortest longitude, drawing a second copy only at the date line.
  function connect(ctx, active, points, width, scale) {
    const routes = [];
    for (const p of points) {
      if (p === active) continue;
      let dx = p.x - active.x;
      if (dx > width / 2) dx -= width;
      if (dx < -width / 2) dx += width;
      const r = Math.hypot(dx, p.y - active.y);
      const top = Math.max(-Math.min(p.y, active.y) * .6, Math.min(p.y, active.y) - r * (.23 + r / width * .42));
      const end = active.x + dx;
      const shifts = end < 0 ? [0, width] : end > width ? [0, -width] : [0];
      for (const shift of shifts) {
        ctx.beginPath();
        ctx.moveTo(active.x + shift, active.y);
        ctx.quadraticCurveTo(active.x + dx / 2 + shift, top, end + shift, p.y);
        ctx.strokeStyle = '#fff2c47a'; ctx.lineWidth = scale * 3; ctx.stroke();
        ctx.strokeStyle = '#f44823'; ctx.lineWidth = scale * 1.65; ctx.stroke();
      }
      if (r > 28 * scale) routes.push({dx, top, endY:p.y, shifts});
    }
    return routes;
  }

  function animate(ctx, frame, active, routes, labels, scale, width, height) {
    const canvas = ctx.canvas;
    let request, last = 0, stopped = false, visible = !window.IntersectionObserver;
    const mask = new Path2D();
    mask.rect(0, 0, width, height);
    for (const b of labels) mask.rect(b.left - 1, b.top - 1, b.w + 2, b.h + 2);
    const restore = () => ctx.drawImage(frame, 0, 0, width, height);
    restore();
    if (canvas.dataset.paused === 'true') return () => {};
    const star = new Path2D('M0 -5Q.5 -.5 5 0Q.5 .5 0 5Q-.5 .5 -5 0Q-.5 -.5 0 -5Z');
    function tick(ms) {
      if (!canvas.isConnected) return stop(canvas);
      request = requestAnimationFrame(tick);
      if (ms - last < 32) return;
      last = ms;
      restore();
      ctx.save();
      ctx.clip(mask, 'evenodd');
      const phase = (ms % 2400) / 2400;
      ctx.lineWidth = 1.75 * scale;
      ctx.strokeStyle = 'rgba(255,75,40,' + (.9 * (1 - phase)) + ')';
      ctx.beginPath(); ctx.arc(active.x, active.y, (9 + phase * 18) * scale, 0, circle); ctx.stroke();
      routes.forEach(({dx, top, endY, shifts}, i) => {
        const t = (ms / 4900 + i * .39) % 1;
        if (t < .05 || t > .95) return;
        const lat = u => (1 - u) ** 2 * active.y + 2 * (1 - u) * u * top + u * u * endY;
        ctx.globalAlpha = Math.min(1, (t - .05) * 8, (.95 - t) * 8);
        for (const shift of shifts) {
          const px = active.x + dx * t + shift, py = lat(t);
          ctx.beginPath();
          for (let n = 6; n >= 0; n--) {
            const u = Math.max(0, t - n * .012);
            ctx.lineTo(active.x + dx * u + shift, lat(u));
          }
          ctx.lineWidth = 2.1 * scale;
          ctx.strokeStyle = '#ffd366'; ctx.stroke();
          dot(ctx, px, py, 5.8 * scale, '#ff8d3985');
          dot(ctx, px, py, 3.4 * scale, '#ff6032');
          ctx.save();
          ctx.translate(px, py);
          ctx.scale(scale, scale);
          ctx.fillStyle = '#fffddd';
          ctx.fill(star);
          ctx.restore();
        }
      });
      ctx.restore();
    }
    const sync = () => {
      if (stopped) return;
      cancelAnimationFrame(request);
      if (!document.hidden && visible && !reduce.matches) request = requestAnimationFrame(tick);
      else restore();
    };
    const observer = window.IntersectionObserver && new IntersectionObserver(entries => {
      visible = entries[entries.length - 1].isIntersecting; sync();
    });
    observer?.observe(canvas);
    document.addEventListener('visibilitychange', sync);
    reduce.addEventListener('change', sync);
    if (!observer) sync();
    return () => {
      stopped = true;
      cancelAnimationFrame(request);
      observer?.disconnect();
      document.removeEventListener('visibilitychange', sync);
      reduce.removeEventListener('change', sync);
    };
  }

  function stop(canvas) {
    views.get(canvas)?.cancel();
    views.delete(canvas);
  }

  function draw(canvas, sun, stations, dark, activeId) {
    if (!window.PolarisAtlas || !window.Path2D) return;
    const width = canvas.clientWidth, height = canvas.clientHeight;
    const frame = views.get(canvas)?.frame || document.createElement('canvas');
    stop(canvas);
    if (!width || !height || !stations.length) return;
    const density = clamp(window.devicePixelRatio || 1, 1.5, 2.5);
    canvas.width = frame.width = Math.round(width * density);
    canvas.height = frame.height = Math.round(height * density);
    const ctx = frame.getContext('2d'), output = canvas.getContext('2d');
    if (!ctx || !output) return;
    ctx.scale(frame.width / width, frame.height / height);
    output.scale(frame.width / width, frame.height / height);
    if (!land) land = new Path2D(window.PolarisAtlas);
    const scale = clamp(width / 640, width < 250 ? .82 : .89, 1.35);
    const points = stations.map(city => ({city, x:x(city.lon) * width, y:y(city.lat) * height}));
    const active = points.find(p => p.city.id === activeId) || points[0];
    const labels = place(points, width, height, scale);
    globe(ctx, width, height, sun, dark, scale);
    const routes = connect(ctx, active, points, width, scale);
    stationsLayer(ctx, points, labels, active, scale);
    const cancel = animate(output, frame, active, routes, labels, scale, width, height);
    views.set(canvas, {frame, labels, cancel});
  }

  function nearest(canvas, event, cities) {
    const box = canvas.getBoundingClientRect();
    const px = event.clientX - box.left, py = event.clientY - box.top;
    const labels = views.get(canvas)?.labels || [];
    const label = labels.find(b => Math.abs(b.cx - px) <= b.w / 2 + 1.5 && Math.abs(b.cy - py) <= b.h / 2 + 1.5);
    let best, min = Math.min(60, box.width * .13);
    for (const city of cities) {
      const dist = Math.hypot(x(city.lon) * box.width - px, y(city.lat) * box.height - py);
      if (dist < min) { min = dist; best = city; }
    }
    if (label && cities.includes(label.point.city)) return label.point.city;
    return best;
  }
  window.PolarisMap = {draw, nearest, stop, x, y};
})();
