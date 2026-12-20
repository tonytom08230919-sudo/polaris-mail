/* Polaris-VI — the communication desk. All calculations use UTC instants. */
(() => {
  'use strict';
  const minute = 60000, day = 1440 * minute;
  // Stable identifiers are stored instead of labels, offsets or geolocation.
  const cities = [
    ['CGO', '郑州', 'Zhengzhou', 'Asia/Shanghai', 113.63, 34.75],
    ['BJS', '北京', 'Beijing', 'Asia/Shanghai', 116.41, 39.90],
    ['SHA', '上海', 'Shanghai', 'Asia/Shanghai', 121.47, 31.23],
    ['WUH', '武汉', 'Wuhan', 'Asia/Shanghai', 114.31, 30.59],
    ['HKG', '香港', 'Hong Kong', 'Asia/Hong_Kong', 114.17, 22.32],
    ['TPE', '台北', 'Taipei', 'Asia/Taipei', 121.57, 25.03],
    ['SIN', '新加坡', 'Singapore', 'Asia/Singapore', 103.82, 1.35],
    ['TYO', '东京', 'Tokyo', 'Asia/Tokyo', 139.69, 35.69],
    ['SEL', '首尔', 'Seoul', 'Asia/Seoul', 126.98, 37.57],
    ['BKK', '曼谷', 'Bangkok', 'Asia/Bangkok', 100.50, 13.76],
    ['JKT', '雅加达', 'Jakarta', 'Asia/Jakarta', 106.85, -6.21],
    ['MNL', '马尼拉', 'Manila', 'Asia/Manila', 120.98, 14.60],
    ['DAC', '达卡', 'Dhaka', 'Asia/Dhaka', 90.41, 23.81],
    ['KTM', '加德满都', 'Kathmandu', 'Asia/Kathmandu', 85.32, 27.72],
    ['DEL', '新德里', 'New Delhi', 'Asia/Kolkata', 77.21, 28.61],
    ['DXB', '迪拜', 'Dubai', 'Asia/Dubai', 55.27, 25.20],
    ['IST', '伊斯坦布尔', 'Istanbul', 'Europe/Istanbul', 28.98, 41.01],
    ['MOW', '莫斯科', 'Moscow', 'Europe/Moscow', 37.62, 55.75],
    ['HEL', '赫尔辛基', 'Helsinki', 'Europe/Helsinki', 24.94, 60.17],
    ['BER', '柏林', 'Berlin', 'Europe/Berlin', 13.40, 52.52],
    ['PAR', '巴黎', 'Paris', 'Europe/Paris', 2.35, 48.86],
    ['ROM', '罗马', 'Rome', 'Europe/Rome', 12.50, 41.90],
    ['ZRH', '苏黎世', 'Zurich', 'Europe/Zurich', 8.54, 47.38],
    ['LON', '伦敦', 'London', 'Europe/London', -0.13, 51.51],
    ['REK', '雷克雅未克', 'Reykjavík', 'Atlantic/Reykjavik', -21.94, 64.15],
    ['CAI', '开罗', 'Cairo', 'Africa/Cairo', 31.24, 30.04],
    ['NBO', '内罗毕', 'Nairobi', 'Africa/Nairobi', 36.82, -1.29],
    ['JNB', '约翰内斯堡', 'Johannesburg', 'Africa/Johannesburg', 28.05, -26.20],
    ['LOS', '拉各斯', 'Lagos', 'Africa/Lagos', 3.38, 6.52],
    ['SYD', '悉尼', 'Sydney', 'Australia/Sydney', 151.21, -33.87],
    ['ADL', '阿德莱德', 'Adelaide', 'Australia/Adelaide', 138.60, -34.93],
    ['PER', '珀斯', 'Perth', 'Australia/Perth', 115.86, -31.95],
    ['AKL', '奥克兰', 'Auckland', 'Pacific/Auckland', 174.76, -36.85],
    ['HNL', '檀香山', 'Honolulu', 'Pacific/Honolulu', -157.86, 21.31],
    ['ANC', '安克雷奇', 'Anchorage', 'America/Anchorage', -149.90, 61.22],
    ['YVR', '温哥华', 'Vancouver', 'America/Vancouver', -123.12, 49.28],
    ['SEA', '西雅图', 'Seattle', 'America/Los_Angeles', -122.33, 47.61],
    ['SFO', '旧金山', 'San Francisco', 'America/Los_Angeles', -122.42, 37.77],
    ['LAX', '洛杉矶', 'Los Angeles', 'America/Los_Angeles', -118.24, 34.05],
    ['DEN', '丹佛', 'Denver', 'America/Denver', -104.99, 39.74],
    ['CHI', '芝加哥', 'Chicago', 'America/Chicago', -87.63, 41.88],
    ['MEX', '墨西哥城', 'Mexico City', 'America/Mexico_City', -99.13, 19.43],
    ['TOR', '多伦多', 'Toronto', 'America/Toronto', -79.38, 43.65],
    ['NYC', '纽约', 'New York', 'America/New_York', -74.01, 40.71],
    ['WAS', '华盛顿', 'Washington', 'America/New_York', -77.04, 38.91],
    ['BOG', '波哥大', 'Bogotá', 'America/Bogota', -74.07, 4.71],
    ['SCL', '圣地亚哥', 'Santiago', 'America/Santiago', -70.67, -33.45],
    ['SAO', '圣保罗', 'São Paulo', 'America/Sao_Paulo', -46.63, -23.55],
    ['BUE', '布宜诺斯艾利斯', 'Buenos Aires', 'America/Argentina/Buenos_Aires', -58.38, -34.60]
  ].map(([id, zh, en, zone, lon, lat]) => ({id, zh, en, zone, lon, lat}));
  const places = new Map(cities.map(c => [c.id, c]));
  const formatters = new Map();
  const pad = n => String(n).padStart(2, '0');
  const floor = ms => Math.floor(ms / minute) * minute;
  const utcDate = ms => new Date(ms).toISOString().slice(0, 10);
  const utcTime = ms => new Date(ms).toISOString().slice(11, 16);
  // Some ports of WebKit expose date/time as text fields without valueAsNumber.
  // Parse the local digits without the device's timezone or Date rollover.
  function wallTime(date, time) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return null;
    const [year, month, d] = date.split('-').map(Number);
    const [h, m] = time.split(':').map(Number);
    const wall = Date.UTC(year, month - 1, d, h, m);
    if (year < 1970 || year > 2099 || utcDate(wall) !== date || utcTime(wall) !== time) return null;
    return wall;
  }
  function local(ms, city) {
    if (!formatters.has(city.zone)) {
      formatters.set(city.zone, new Intl.DateTimeFormat('en-GB', {
        timeZone: city.zone, year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
      }));
    }
    const parts = {};
    for (const part of formatters.get(city.zone).formatToParts(ms)) {
      if (part.type !== 'literal') parts[part.type] = +part.value;
    }
    const instant = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour % 24, parts.minute);
    const weekday = new Date(instant).getUTCDay();
    const offset = (instant - floor(ms)) / minute;
    const abs = Math.abs(offset);
    return {
      date: utcDate(instant), time: utcTime(instant), weekday, minutes: parts.hour % 24 * 60 + parts.minute,
      offset, gmt: 'UTC' + (offset >= 0 ? '+' : '−') + Math.floor(abs / 60) + (abs % 60 ? ':' + pad(abs % 60) : '')
    };
  }

  // A wall-clock value is not always an instant. Test the offsets on both
  // sides of a transition and require a round-trip match. A gap has no
  // match, a repeated hour has two. Never silently roll through either.
  function candidates(wall, city) {
    if (!city) return [wall];
    const offsets = new Set([-day, 0, day].map(delta => local(wall + delta, city).offset));
    return Array.from(offsets, offset => wall - offset * minute)
      .filter(ms => ms + local(ms, city).offset * minute === wall).sort((a, b) => a - b);
  }

  const defaults = ['CGO', 'SHA', 'WUH', 'NYC', 'DAC', 'LAX'];
  const working = t => t.weekday > 0 && t.weekday < 6 && t.minutes >= 540 && t.minutes < 1080;
  // One meeting, starting on a quarter hour, in the next seven days.
  // Choose a shared weekday slot first, then minimise the worst inconvenience.
  // Local offsets are recomputed at every candidate, including DST changes.
  function suggest(after, stations, duration = 30) {
    if (!stations.length || !Number.isInteger(duration) || duration < 1 || duration > 120) {
      throw new RangeError('Choose cities and a duration between 1 and 120 minutes');
    }
    const start = (Math.floor(after / (15 * minute)) + 1) * 15 * minute;
    let best = null;
    for (let ms = start; ms < start + 7 * day; ms += 15 * minute) {
      let worst = 0, total = 0, weekends = 0;
      for (const city of stations) {
        const t = local(ms, city);
        const cost = Math.max(0, 9 * 60 - t.minutes, t.minutes + duration - 18 * 60);
        if (t.weekday === 0 || t.weekday === 6) weekends++;
        total += cost;
        worst = Math.max(worst, cost);
      }
      const score = weekends * 1e7 + worst * 1e4 + total;
      if (!best || score < best.score) best = {ms, score, overlap: score === 0};
      if (score === 0) break;
    }
    return best;
  }

  // NOAA fractional-year approximation. This is a visual terminator, not a forecast.
  function sun(ms) {
    const date = new Date(ms);
    const year = date.getUTCFullYear();
    const jan = Date.UTC(year, 0, 1);
    const g = 2 * Math.PI * (ms - jan - day / 2) / (Date.UTC(year + 1, 0, 1) - jan);
    const sin = Math.sin, cos = Math.cos;
    const eq = 229.18 * (.000075 + .001868*cos(g) - .032077*sin(g) - .014615*cos(2*g) - .040849*sin(2*g));
    const dec = .006918 - .399912*cos(g) + .070257*sin(g) - .006758*cos(2*g)
      + .000907*sin(2*g) - .002697*cos(3*g) + .00148*sin(3*g);
    const lon = 180 - (((ms % day + day) % day) / minute + eq) / 4;
    return {lon: ((lon + 540) % 360) - 180, lat: dec * 180 / Math.PI, dec};
  }

  function summary(ms, stations, zh) {
    const time = utcDate(ms) + ' ' + utcTime(ms) + ' UTC';
    return time + (zh ? '（' : ' (') + stations.map(city => {
      const t = local(ms, city);
      const date = t.date.slice(0, 4) === time.slice(0, 4) ? t.date.slice(5) : t.date;
      return (zh ? city.zh : city.en) + ' ' + date + ' ' + t.time;
    }).join(zh ? '，' : ', ') + (zh ? '）' : ')');
  }

  // RFC 5545 TEXT, UTF-8 line folding and UTC DATE-TIME. No attendees or invitation.
  function calendar(ms, title, duration, uid, now = Date.now()) {
    const stamp = t => new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const safe = value => value.replace(/\\/g, '\\\\').replace(/\r\n?|\n/g, '\\n').replace(/[,;]/g, '\\$&')
      .replace(/[\u0000-\u001f\u007f]/g, '');
    const encoder = new TextEncoder();
    function fold(line) {
      let col = 0, out = '';
      for (const ch of line) {
        const n = encoder.encode(ch).length;
        if (col + n > 75) { out += '\r\n '; col = 1; }
        out += ch;
        col += n;
      }
      return out;
    }
    return [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Polaris-VI//Communication Desk//EN',
      'BEGIN:VEVENT', 'UID:' + safe(uid), 'DTSTAMP:' + stamp(now),
      'DTSTART:' + stamp(floor(ms)), 'DTEND:' + stamp(floor(ms) + duration * minute),
      'SUMMARY:' + safe(title), 'END:VEVENT', 'END:VCALENDAR', ''
    ].map(fold).join('\r\n');
  }

  const api = {cities, places, defaults, working, minute, day, floor, utcDate, utcTime, wallTime, local, candidates, sun, summary, suggest, calendar};
  if (typeof module === 'object' && module.exports) module.exports = api;
  else window.PolarisTime = api;
})();
