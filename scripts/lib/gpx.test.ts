import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { computeStats, elevationProfile, haversine, parseGpx, simplify, stepsFrom, stripTimes, type TrackPoint } from './gpx.ts';

const gpx = (pts: string) => `<?xml version="1.0"?>
<gpx xmlns="http://www.topografix.com/GPX/1/1" version="1.1">
  <metadata><name><![CDATA[Test]]></name></metadata>
  <trk><trkseg>${pts}</trkseg></trk>
</gpx>`;

const pt = (lat: number, lon: number, ele: number) => ({ lat, lon, ele }) satisfies TrackPoint;

describe('parseGpx', () => {
  it('reads points, elevation and CDATA name', () => {
    const r = parseGpx(gpx(`
      <trkpt lat="48.1" lon="6.1"><ele>200</ele><time>2020-01-01T00:00:00Z</time></trkpt>
      <trkpt lat="48.2" lon="6.2"><ele>210.5</ele></trkpt>
      <trkpt lat="48.3" lon="6.3"></trkpt>`));
    expect(r.name).toBe('Test');
    expect(r.points).toEqual([pt(48.1, 6.1, 200), pt(48.2, 6.2, 210.5), { lat: 48.3, lon: 6.3, ele: null }]);
  });

  it('joins several segments in order', () => {
    const xml = `<gpx><trk><trkseg><trkpt lat="1" lon="1"/></trkseg><trkseg><trkpt lat="2" lon="2"/></trkseg></trk></gpx>`;
    expect(parseGpx(xml).points.map((p) => p.lat)).toEqual([1, 2]);
  });

  it('falls back to route points', () => {
    const xml = `<gpx><rte><rtept lat="1" lon="1"/><rtept lat="2" lon="2"/></rte></gpx>`;
    expect(parseGpx(xml).points).toHaveLength(2);
  });

  it('rejects a document that is not GPX', () => {
    expect(() => parseGpx('<kml/>')).toThrow('Not a GPX');
  });
});

describe('haversine', () => {
  it('gives about 111.2 km for one degree of latitude', () => {
    expect(haversine({ lat: 48, lon: 6 }, { lat: 49, lon: 6 }) / 1000).toBeCloseTo(111.2, 1);
  });
});

describe('computeStats', () => {
  it('ignores elevation noise under the threshold', () => {
    const pts = [200, 201, 200, 202, 201, 200].map((e, i) => pt(48 + i * 0.001, 6, e));
    const s = computeStats(pts);
    expect(s.gain).toBe(0);
    expect(s.loss).toBe(0);
  });

  it('counts real climbs and descents', () => {
    const pts = [200, 210, 220, 215, 205, 230].map((e, i) => pt(48 + i * 0.001, 6, e));
    const s = computeStats(pts);
    expect(s.gain).toBe(45);
    expect(s.loss).toBe(15);
    expect(s.minEle).toBe(200);
    expect(s.maxEle).toBe(230);
  });

  it('marks a closed track as a loop', () => {
    expect(computeStats([pt(48, 6, 0), pt(48.01, 6, 0), pt(48.0001, 6, 0)]).loop).toBe(true);
    expect(computeStats([pt(48, 6, 0), pt(48.01, 6, 0)]).loop).toBe(false);
  });
});

describe('simplify', () => {
  it('removes points on a straight line and keeps the ends', () => {
    const pts = Array.from({ length: 50 }, (_, i) => pt(48 + i * 0.0001, 6, 0));
    const out = simplify(pts, 5);
    expect(out).toEqual([[6, 48], [6, 48.0049]]);
  });

  it('keeps a corner', () => {
    const pts = [pt(48, 6, 0), pt(48.01, 6, 0), pt(48.01, 6.01, 0)];
    expect(simplify(pts, 5)).toHaveLength(3);
  });
});

describe('elevationProfile', () => {
  it('samples at equal distance with interpolation', () => {
    const pts = [pt(48, 6, 100), pt(48.01, 6, 200)];
    const p = elevationProfile(pts, 3);
    expect(p.map((x) => x[1])).toEqual([100, 150, 200]);
    expect(p[2][0]).toBeCloseTo(1.112, 2);
  });

  it('gives the position of each point, interpolated along the track', () => {
    const p = elevationProfile([pt(48, 6, 100), pt(48.01, 6.02, 200)], 3);
    expect(p[0].slice(2)).toEqual([6, 48]);
    expect(p[1].slice(2)).toEqual([6.01, 48.005]);
    expect(p[2].slice(2)).toEqual([6.02, 48.01]);
  });
});

describe('stripTimes', () => {
  it('removes time elements and keeps the rest', () => {
    const xml = '<trkpt lat="1" lon="2">\n  <ele>3</ele>\n  <time>2020-01-01T00:00:00Z</time>\n</trkpt>';
    expect(stripTimes(xml)).toBe('<trkpt lat="1" lon="2">\n  <ele>3</ele>\n</trkpt>');
  });
});

describe('real CAF traces', () => {
  it.each([
    ['circuit-a', 12.74, 260],
    ['circuit-b', 9.43, 206],
    ['circuit-c', 12.34, 312],
  ])('%s matches the reference values', (slug, km, gain) => {
    const xml = readFileSync(new URL(`../../content/routes/${slug}/trace.gpx`, import.meta.url), 'utf8');
    const s = computeStats(parseGpx(xml).points);
    expect(s.distance / 1000).toBeCloseTo(km, 1);
    expect(s.gain).toBeGreaterThanOrEqual(gain - 5);
    expect(s.gain).toBeLessThanOrEqual(gain + 5);
    expect(s.loop).toBe(true);
  });
});

describe('waypoints and steps', () => {
  it('reads the waypoints and keeps the numbered ones as steps, in order', () => {
    const xml = `<gpx><wpt lat="48.2" lon="6.2"><name><![CDATA[2]]></name></wpt><wpt lat="48.1" lon="6.1"><name>1</name></wpt>
      <wpt lat="48.3" lon="6.3"><name>Parking</name></wpt><wpt lat="48.4" lon="6.4"/>
      <trk><trkseg><trkpt lat="1" lon="1"/><trkpt lat="2" lon="2"/></trkseg></trk></gpx>`;
    const r = parseGpx(xml);
    expect(r.waypoints).toHaveLength(4);
    expect(stepsFrom(r.waypoints)).toEqual([{ n: 1, lat: 48.1, lon: 6.1 }, { n: 2, lat: 48.2, lon: 6.2 }]);
  });
});
