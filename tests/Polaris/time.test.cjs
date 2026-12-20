/* node --test tests/time.test.cjs */
'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const T = require('../../skins/polaris/time.js');
const at = date => Date.parse(date + ':00Z');
const cities = (...ids) => ids.map(id => T.places.get(id));
const [nyc, ktm, sh, lon] = cities('NYC','KTM','SHA','LON');
test('six station defaults, hour boundaries and duration-aware slots', () => {
  assert.deepEqual(T.defaults,['CGO','SHA','WUH','NYC','DAC','LAX']);
  assert.deepEqual(cities(...T.defaults).map(c=>T.local(Date.UTC(2027,0,4,1),c).time),
    ['09:00','09:00','09:00','20:00','07:00','17:00']);
  const morning=Date.UTC(2027,0,4,1);
  assert.ok(T.working(T.local(morning,sh)));
  assert.ok(!T.working(T.local(morning+9*3600000,sh)));
  const beforeClose=Date.UTC(2027,0,4,9,1);
  assert.equal(T.suggest(beforeClose,[sh],30).ms,Date.UTC(2027,0,4,9,15));
  assert.equal(T.suggest(beforeClose,[sh],60).ms,morning+T.day);
});
test('text input fallback rejects rollover and invalid dates', () => {
  assert.equal(T.wallTime('2027-02-29','08:10'),null);
  assert.equal(T.wallTime('2028-02-29','08:10'),at('2028-02-29T08:10'));
  assert.equal(T.wallTime('2027-01-01','24:00'),null);
  assert.equal(T.wallTime('2027-01-01','aa:bb'),null);
  assert.equal(T.wallTime('1970-01-01','00:00'),0);
});
test('civil time, previous day, Jan 1, quarter-hour offsets and DST', () => {
  const now = at('2027-01-01T00:00');
  assert.equal(T.local(now,nyc).date,'2026-12-31');
  assert.equal(T.local(now,nyc).time,'19:00');
  assert.equal(T.local(now,ktm).time,'05:45');
  assert.equal(T.local(now,ktm).gmt,'UTC+5:45');
  assert.equal(T.local(at('2027-07-01T00:00'),lon).offset,60);
  assert.equal(T.local(at('2027-07-01T00:00'),nyc).offset,-240);
  assert.equal(T.local(now,lon).time,'00:00');
  assert.equal(T.local(now,sh).offset,480);
  assert.equal(T.summary(now,[sh,lon,nyc],true),'2027-01-01 00:00 UTC（上海 01-01 08:00，伦敦 01-01 00:00，纽约 2026-12-31 19:00）');
});
test('every selectable city round-trips during summer and winter', () => {
  assert.equal(T.places.size,T.cities.length);
  for (const city of T.cities) for (const date of ['2026-12-31T21:15','2028-02-29T19:30','2027-06-30T12:00']) {
    const ms = at(date), local = T.local(ms,city);
    assert.ok(T.candidates(at(local.date+'T'+local.time),city).includes(ms),city.id);
    assert.ok(Math.abs(city.lon)<=180 && Math.abs(city.lat)<=84);
  }
});
test('spring gap and autumn fold are explicit', () => {
  assert.deepEqual(T.candidates(at('2027-03-14T02:30'),nyc),[]);
  assert.deepEqual(T.candidates(at('2027-11-07T01:30'),nyc),[at('2027-11-07T05:30'),at('2027-11-07T06:30')]);
  assert.deepEqual(T.candidates(at('2027-02-10T15:00'),sh),[at('2027-02-10T07:00')]);
});
test('suggest shared weekday hours, otherwise a compromise, never the past', () => {
  const start = at('2027-01-09T08:00'); // Saturday
  const stations = cities('SHA','SIN','TYO');
  const slot = T.suggest(start, stations);
  assert.equal(slot.overlap,true);
  assert.equal(slot.ms,at('2027-01-11T01:00'));
  for (const city of stations) {
    const t = T.local(slot.ms,city);
    assert.ok(t.minutes >= 9*60 && t.minutes+30 <= 18*60 && t.weekday>=1 && t.weekday<=5);
  }
  const other = T.suggest(start, [sh,lon,nyc]);
  assert.equal(other.overlap,false);
  assert.ok(other.ms>start && other.ms<=start+7*T.day);
  assert.equal(other.ms % (T.minute*15),0);
});
test('solar position has the expected season, hour and leap year direction', () => {
  const summer = T.sun(at('2028-06-21T12:00'));
  const winter = T.sun(at('2026-12-21T06:00'));
  assert.ok(Math.abs(summer.lat - 23.44) < .15 && Math.abs(summer.lon) < 1);
  assert.ok(Math.abs(winter.lat + 23.44) < .15 && Math.abs(winter.lon - 90) < 1);
  assert.ok(Math.abs(T.sun(at('2027-03-21T12:00')).lat) < 1);
});
test('RFC 5545 UTC, CRLF, UTF-8 folding, no property injection or attendee', () => {
  const name = '冬季联合观测协调会🌙'.repeat(5) + '\nATTENDEE:mailto:test@example.invalid;一个,两个\\三';
  const data = T.calendar(at('2028-02-29T23:45'),name,60,'test@polaris.invalid',at('2027-01-01T03:00'));
  assert.match(data,/DTSTART:20280229T234500Z\r\nDTEND:20280301T004500Z/);
  assert.match(data,/DTSTAMP:20270101T030000Z/);
  assert.doesNotMatch(data,/\r\nATTENDEE|ORGANIZER:|METHOD:/);
  assert.ok(data.endsWith('END:VCALENDAR\r\n'));
  for (const line of data.split('\r\n')) assert.ok(Buffer.byteLength(line)<=75);
  const unfolded=data.replace(/\r\n /g,'');
  assert.ok(unfolded.includes('🌙'.repeat(1)+'\\nATTENDEE:mailto:test@example.invalid\\;一个\\,两个\\\\三'));
});
