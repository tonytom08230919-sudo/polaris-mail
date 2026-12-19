/* Polaris-VI · a local two-ink world chart. No tile service and no location API. */
(() => {
  'use strict';
  const rad = Math.PI / 180;
  const x = lon => (lon + 180) / 360;
  const y = lat => (84 - lat) / 150;
  let land;
  function draw(canvas, sun, stations, dark) {
    if (!window.PolarisAtlas || !window.Path2D) return;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    const density = Math.min(3, Math.max(1.5, window.devicePixelRatio || 1));
    canvas.width = Math.round(width * density);
    canvas.height = Math.round(height * density);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(canvas.width / width, canvas.height / height);
    if (!land) land = new Path2D(window.PolarisAtlas);
    const X = lon => width * x(lon), Y = lat => height * y(lat);
    const accent = dark ? '#ff7659' : '#ce321e';
    const paper = dark ? '#d5ceba' : '#fcf7e9';
    const night = dark ? '#171815' : '#282723';
    const scale = Math.min(1.4, Math.max(.77, width / 640));

    // Solve sunrise/sunset latitude at each longitude. Clip a second print
    // of the map to the side of the terminator containing the winter pole.
    const shade = new Path2D();
    const edge = sun.dec < 0 ? -1 : height + 1;
    shade.moveTo(-1, edge);
    for (let lon = -180; lon <= 180; lon += .5) {
      const lat = Math.atan(-Math.cos(rad * (lon - sun.lon)) / (Math.tan(sun.dec) || 1e-10)) / rad;
      shade.lineTo(X(lon), Y(lat));
    }
    shade.lineTo(width + 1, edge);
    shade.closePath();

    function print(isNight) {
      ctx.save();
      if (isNight) ctx.clip(shade);
      ctx.fillStyle = isNight ? night : paper;
      ctx.fillRect(0, 0, width, height);
      ctx.save();
      ctx.scale(width / 3600, height / 1500);
      ctx.translate(0, -60);
      ctx.clip(land, 'evenodd');
      ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
      ctx.fillStyle = isNight ? '#827d70' : '#b7b1a1';
      ctx.fillRect(0, 0, width, height);
      const tile = document.createElement('canvas');
      tile.width = tile.height = Math.max(4, Math.round(3.45 * scale * density));
      const dots = tile.getContext('2d');
      dots.fillStyle = isNight ? '#e7dfce' : '#49463e';
      for (const shift of [.25, .75]) {
        dots.beginPath();
        dots.arc(tile.width * shift, tile.height * shift, tile.width * .245, 0, 2 * Math.PI);
        dots.fill();
      }
      const texture = ctx.createPattern(tile, 'repeat');
      if (texture && texture.setTransform) texture.setTransform(new DOMMatrix().scale(1 / density));
      ctx.fillStyle = texture;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();

      ctx.strokeStyle = isNight ? '#fff9e52e' : '#34291c30';
      ctx.lineWidth = .7;
      ctx.beginPath();
      for (let lon = -150; lon < 180; lon += 30) {
        ctx.moveTo(X(lon), 0); ctx.lineTo(X(lon), height);
      }
      for (let lat = -60; lat <= 75; lat += 30) {
        ctx.moveTo(0, Y(lat)); ctx.lineTo(width, Y(lat));
      }
      ctx.stroke();
      ctx.setLineDash([3, 4]);
      ctx.strokeStyle = isNight ? '#fff9e57d' : '#453f3775';
      ctx.beginPath();
      ctx.moveTo(0, Y(0)); ctx.lineTo(width, Y(0));
      ctx.moveTo(X(0), 0); ctx.lineTo(X(0), height);
      ctx.stroke();
      ctx.restore();
    }
    print(false);
    print(true);
    // Sun and crosshairs at the approximate subsolar point.
    ctx.save();
    ctx.translate(X(sun.lon), Y(sun.lat));
    ctx.scale(scale, scale);
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = '#c83820';
    ctx.fillStyle = '#d7351c';
    ctx.beginPath(); ctx.arc(0, 0, 6.3, 0, 2 * Math.PI); ctx.fill();
    for (let n = 0; n < 8; n++) {
      ctx.rotate(Math.PI / 4);
      ctx.beginPath(); ctx.moveTo(9.5, 0); ctx.lineTo(n % 2 ? 14.5 : 12, 0); ctx.stroke();
    }
    ctx.restore();

    // Draw each route by the shorter longitude, wrapping at the date line.
    const start = stations[0];
    for (const target of stations.slice(1)) {
      let ax = X(start.lon), bx = X(target.lon);
      const ay = Y(start.lat), by = Y(target.lat);
      if (bx - ax > width / 2) bx -= width;
      else if (ax - bx > width / 2) bx += width;
      const top = Math.max(-Math.min(ay, by) / 2,
        Math.min(ay, by) - .31 * Math.hypot(bx - ax, by - ay));
      ctx.save();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.65 * scale;
      ctx.beginPath();
      for (const shift of [-width, 0, width]) {
        ctx.moveTo(ax + shift, ay);
        ctx.quadraticCurveTo((ax + bx) / 2 + shift, top, bx + shift, by);
      }
      ctx.stroke();
      ctx.restore();
    }
    const labels = [];
    for (const city of stations) {
      const cx = X(city.lon), cy = Y(city.lat);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(scale, scale);
      ctx.fillStyle = '#ce331e';
      ctx.strokeStyle = '#fff8e5';
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.arc(0, 0, city === start ? 5.7 : 4.3, 0, 2 * Math.PI);
      ctx.fill(); ctx.stroke();
      if (city === start) {
        ctx.lineWidth = 1.3;
        ctx.strokeStyle = accent;
        ctx.beginPath(); ctx.arc(0, 0, 10, 0, 2 * Math.PI); ctx.stroke();
      }
      ctx.restore();

      const w = 35 * scale, h = 18 * scale;
      for (const [dx, dy] of [[.38,-.5],[-1.38,-.5],[-.5,.75],[-.5,-1.8],[-.5,1.9]]) {
        const left = Math.round(cx + dx * w), top = Math.round(cy + dy * h);
        const near = (px, py, rx, ry) => Math.abs(left + w / 2 - px) < rx && Math.abs(top + h / 2 - py) < ry;
        if (left < 2 || left + w > width - 2 || top < 2 || top + h > height - 2 ||
            labels.some(p => near(p.x, p.y, w + 1, h + 1)) ||
            stations.some(p => near(X(p.lon), Y(p.lat), w / 2 + 8, h / 2 + 8))) continue;
        labels.push({x: left + w / 2, y: top + h / 2});
        ctx.fillStyle = '#aa2918';
        ctx.fillRect(left, top, w, h);
        ctx.fillStyle = '#fffaf0';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '700 ' + 11.5 * scale + 'px Consolas,monospace';
        ctx.fillText(city.id, left + w / 2, top + h / 2 + .5);
        break;
      }
    }
  }
  function nearest(canvas, event, cities) {
    const box = canvas.getBoundingClientRect();
    let best, min = Math.min(60, box.width * .13);
    for (const city of cities) {
      const dist = Math.hypot(x(city.lon) * box.width + box.left - event.clientX,
        y(city.lat) * box.height + box.top - event.clientY);
      if (dist < min) { min = dist; best = city; }
    }
    return best;
  }
  window.PolarisMap = {draw, nearest, x, y};
})();
