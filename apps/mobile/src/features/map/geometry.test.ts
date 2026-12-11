import { describe, expect, test } from "bun:test";
import {
  altitudeFor,
  anchoredCenter,
  bandCenter,
  clampZoom,
  distanceClass,
  FOCUS_ZOOM,
  insideBand,
  type MapPoint,
  type MapSize,
  measuredZoom,
  nearest,
  offTarget,
  project,
  revealBand,
  revealMove,
  revealPoint,
  revealTarget,
  type ScreenPoint,
  screenPoint,
  standingBand,
  unproject,
} from "./geometry";

/** iPhone 15 Pro Max: search row bottom 124, a 420 pt sheet, tab bar 84. */
const SIZE: MapSize = { width: 430, height: 932 };
const CHROME = { top: 124, bottom: 84 };
const SHEET = 420;
const SABANETA: MapPoint = { lng: -71.3416, lat: 19.4747 };

function close(a: number, b: number, digits = 6) {
  expect(a).toBeCloseTo(b, digits);
}

/**
 * A basemap in this test: it draws its camera centre at `anchor` (wherever
 * its margins and the safe area put it) and shows `zoom`, north up.
 */
type Camera = { center: MapPoint; zoom: number };

/** Where a basemap draws `point`, given where it draws its camera centre. */
function drawn(point: MapPoint, camera: Camera, anchor: ScreenPoint) {
  const scale = 2 ** camera.zoom;
  const a = project(point);
  const b = project(camera.center);
  return {
    x: anchor.x + (a.x - b.x) * scale,
    y: anchor.y + (a.y - b.y) * scale,
  };
}

/** The same, on a map turned by `heading` degrees. */
function drawnTurned(
  point: MapPoint,
  camera: Camera,
  anchor: ScreenPoint,
  heading: number,
) {
  const flat = drawn(point, camera, anchor);
  const angle = (heading * Math.PI) / 180;
  const dx = flat.x - anchor.x;
  const dy = flat.y - anchor.y;
  return {
    x: anchor.x + dx * Math.cos(angle) - dy * Math.sin(angle),
    y: anchor.y + dx * Math.sin(angle) + dy * Math.cos(angle),
  };
}

/** Where the camera centre is drawn on each basemap and bar state. */
const ANCHORS: Record<string, ScreenPoint> = {
  // No margins at all: the middle of the view.
  plain: { x: SIZE.width / 2, y: SIZE.height / 2 },
  // Google with the chrome as padding: the middle of the padded view.
  google: {
    x: SIZE.width / 2,
    y: CHROME.top + (SIZE.height - CHROME.top - CHROME.bottom) / 2,
  },
  // MapKit adding the safe area on top of the padding (round 2 capture).
  doubled: { x: SIZE.width / 2, y: 178 + (SIZE.height - 178 - 166) / 2 },
  // The same with the tab bar hidden: the bottom margin shrank.
  barHidden: { x: SIZE.width / 2, y: 178 + (SIZE.height - 178 - 117) / 2 },
};

describe("projection", () => {
  test("round-trips a point", () => {
    const back = unproject(project(SABANETA));
    close(back.lng, SABANETA.lng);
    close(back.lat, SABANETA.lat);
  });

  test("puts the null island in the middle of the world", () => {
    const middle = project({ lng: 0, lat: 0 });
    close(middle.x, 128);
    close(middle.y, 128);
  });
});

describe("revealBand", () => {
  test("runs 24 under the search row to 24 above the cover", () => {
    expect(revealBand(SIZE, CHROME.top, SHEET, true)).toEqual({
      top: 124 + 24,
      right: 430 - 48,
      bottom: 932 - 420 - 24,
      left: 48,
    });
  });

  test("never turns inside out when the cover is taller than the map", () => {
    const band = revealBand(SIZE, CHROME.top, 2000);
    expect(band.bottom).toBeGreaterThan(band.top);
  });

  test("keeps 32 at the sides for several places, 48 for one", () => {
    expect(revealBand(SIZE, CHROME.top, SHEET)).toEqual({
      top: 124 + 24,
      right: 430 - 32,
      bottom: 932 - 420 - 24,
      left: 32,
    });
  });

  test("starts below a given top (the filter chips)", () => {
    expect(revealBand(SIZE, 180 + 16, SHEET).top).toBe(180 + 16 + 24);
  });
});

describe("revealPoint", () => {
  test("centres the standing thumbnail, so the tip sits 32 below the middle", () => {
    const band = revealBand(SIZE, CHROME.top, SHEET, true);
    const aim = revealPoint(band);
    expect(aim.x).toBe(bandCenter(band).x);
    expect(aim.y).toBe(bandCenter(band).y + 32);
    // The thumbnail (64 above its tip) stays inside the band.
    expect(aim.y - 64).toBeGreaterThanOrEqual(band.top);
    expect(standingBand(band).top).toBe(band.top + 64);
  });
});

describe("clampZoom", () => {
  test("keeps a zoom inside the range and pulls others to its ends", () => {
    expect(clampZoom(16, 15.5, 17)).toBe(16);
    expect(clampZoom(19, 15.5, 17)).toBe(17);
    expect(clampZoom(12, 15.5, 17)).toBe(15.5);
  });

  test("lets the minimum win over a lower maximum", () => {
    expect(clampZoom(10, 18, 17)).toBe(18);
  });
});

describe("distanceClass", () => {
  const band = revealBand(SIZE, CHROME.top, SHEET);

  test("inside the band", () => {
    expect(distanceClass(bandCenter(band), band, SIZE)).toBe("inside");
    expect(insideBand({ x: band.left, y: band.top }, band)).toBe(true);
  });

  test("under the sheet is near", () => {
    expect(distanceClass({ x: 215, y: 800 }, band, SIZE)).toBe("near");
  });

  test("more than one and a half screens away is far", () => {
    expect(distanceClass({ x: 215 + 430 * 1.6, y: 350 }, band, SIZE)).toBe(
      "far",
    );
    expect(distanceClass({ x: 215, y: 350 - 932 * 1.6 }, band, SIZE)).toBe(
      "far",
    );
  });

  test("an unknown position is far", () => {
    expect(distanceClass(null, band, SIZE)).toBe("far");
  });
});

describe("revealTarget", () => {
  const band = revealBand(SIZE, CHROME.top, SHEET);

  test("one place goes to street level whatever the current zoom", () => {
    const target = revealTarget([SABANETA], band);
    expect(target?.zoom).toBe(FOCUS_ZOOM);
    expect(target?.single).toBe(true);
    close(target?.focus.lng ?? 0, SABANETA.lng);
  });

  test("a single zoom asked for is held to 15.5 to 17", () => {
    expect(revealTarget([SABANETA], band, { zoom: 19 })?.zoom).toBe(17);
    expect(revealTarget([SABANETA], band, { zoom: 12 })?.zoom).toBe(15.5);
  });

  test("several places all fit inside the band", () => {
    const points = [
      SABANETA,
      { lng: -71.3, lat: 19.5 },
      { lng: -71.38, lat: 19.45 },
    ];
    const target = revealTarget(points, band);
    if (!target) throw new Error("expected a target");
    expect(target.single).toBe(false);
    expect(target.zoom).toBeLessThan(17);
    const aim = revealPoint(band);
    const room = standingBand(band);
    for (const point of points) {
      const onScreen = screenPoint(point, target.focus, target.zoom, SIZE);
      // Shift so the focus sits where the move puts it.
      const shifted = {
        x: onScreen.x - SIZE.width / 2 + aim.x,
        y: onScreen.y - SIZE.height / 2 + aim.y,
      };
      // The widest pair touches the edges exactly, with every thumbnail
      // standing inside the band.
      const edge = {
        top: room.top - 1e-6,
        right: room.right + 1e-6,
        bottom: room.bottom + 1e-6,
        left: room.left - 1e-6,
      };
      expect(insideBand(shifted, edge)).toBe(true);
    }
  });

  test("several close places stop at 17, or at the given cap", () => {
    const pair = [SABANETA, { lng: SABANETA.lng + 0.0001, lat: SABANETA.lat }];
    expect(revealTarget(pair, band)?.zoom).toBe(17);
    expect(revealTarget(pair, band, { maxZoom: 15 })?.zoom).toBe(15);
  });

  test("a stack opens at least at its expansion zoom", () => {
    const wide = [SABANETA, { lng: -71.0, lat: 19.7 }];
    expect(revealTarget(wide, band, { minZoom: 14 })?.zoom).toBe(14);
  });

  test("nothing to reveal", () => {
    expect(revealTarget([], band)).toBeNull();
  });
});

describe("anchoredCenter", () => {
  const band = revealBand(SIZE, CHROME.top, SHEET, true);
  const aim = revealPoint(band);

  for (const [name, anchor] of Object.entries(ANCHORS)) {
    test(`lands the place on its target whatever the margins (${name})`, () => {
      const center = anchoredCenter(SABANETA, 16, anchor, aim);
      const landed = drawn(SABANETA, { center, zoom: 16 }, anchor);
      close(landed.x, aim.x, 6);
      close(landed.y, aim.y, 6);
    });
  }

  test("a stale anchor misses by exactly how far the anchor moved", () => {
    // Measured with the bar showing, drawn with it hidden.
    const center = anchoredCenter(SABANETA, 16, ANCHORS.doubled ?? aim, aim);
    const landed = drawn(
      SABANETA,
      { center, zoom: 16 },
      ANCHORS.barHidden ?? aim,
    );
    close(
      landed.y - aim.y,
      (ANCHORS.barHidden?.y ?? 0) - (ANCHORS.doubled?.y ?? 0),
      6,
    );
  });
});

describe("altitudeFor", () => {
  test("halves the altitude for each zoom level in", () => {
    expect(altitudeFor(4000, 14, 16)).toBe(1000);
    expect(altitudeFor(1000, 16, 15)).toBe(2000);
    expect(altitudeFor(1234, 15.5, 15.5)).toBe(1234);
  });
});

describe("measuredZoom", () => {
  const camera: Camera = { center: SABANETA, zoom: 15.3 };
  const aside = { lng: SABANETA.lng + 0.004, lat: SABANETA.lat };
  const anchor = ANCHORS.doubled ?? { x: 0, y: 0 };

  test("reads the zoom from two drawn places", () => {
    const zoom = measuredZoom(
      SABANETA,
      aside,
      drawn(SABANETA, camera, anchor),
      drawn(aside, camera, anchor),
    );
    close(zoom ?? 0, 15.3, 9);
  });

  test("holds on a turned map", () => {
    const zoom = measuredZoom(
      SABANETA,
      aside,
      drawnTurned(SABANETA, camera, anchor, 37),
      drawnTurned(aside, camera, anchor, 37),
    );
    close(zoom ?? 0, 15.3, 9);
  });

  test("cannot tell from one spot", () => {
    expect(
      measuredZoom(SABANETA, SABANETA, anchor, { x: anchor.x, y: anchor.y }),
    ).toBeNull();
  });
});

describe("offTarget", () => {
  const target = { x: 215, y: 330 };

  test("corrects only past 6 pt", () => {
    expect(offTarget({ x: 215, y: 336 }, target)).toBe(false);
    expect(offTarget({ x: 220, y: 335 }, target)).toBe(true);
  });

  test("never corrects from an unknown position", () => {
    expect(offTarget(null, target)).toBe(false);
    expect(offTarget({ x: Number.NaN, y: 1 }, target)).toBe(false);
  });
});

describe("revealMove", () => {
  const band = revealBand(SIZE, CHROME.top, SHEET);

  test("a place already in the band at a zoom it may keep does not move", () => {
    const target = revealTarget([SABANETA], band);
    if (!target) throw new Error("expected a target");
    expect(revealMove(target, bandCenter(band), 16.4, band, SIZE)).toEqual({
      kind: "none",
    });
  });

  test("a place under the sheet glides at the same zoom", () => {
    const target = revealTarget([SABANETA], band);
    if (!target) throw new Error("expected a target");
    expect(revealMove(target, { x: 215, y: 800 }, 16.4, band, SIZE)).toEqual({
      kind: "glide",
      zoom: 16.4,
    });
  });

  test("a far place cuts, keeping a zoom it may keep", () => {
    const target = revealTarget([SABANETA], band);
    if (!target) throw new Error("expected a target");
    expect(revealMove(target, { x: 5000, y: 350 }, 15.8, band, SIZE)).toEqual({
      kind: "cut",
      zoom: 15.8,
    });
  });

  test("a province-wide view comes in to street level", () => {
    const target = revealTarget([SABANETA], band);
    if (!target) throw new Error("expected a target");
    expect(revealMove(target, bandCenter(band), 11, band, SIZE)).toEqual({
      kind: "glide",
      zoom: FOCUS_ZOOM,
    });
  });

  test("an over-zoomed view comes back out to the target, never deeper", () => {
    const target = revealTarget([SABANETA], band);
    if (!target) throw new Error("expected a target");
    expect(revealMove(target, bandCenter(band), 18.5, band, SIZE)).toEqual({
      kind: "glide",
      zoom: FOCUS_ZOOM,
    });
  });

  test("several places always move", () => {
    const target = revealTarget([SABANETA, { lng: -71.3, lat: 19.5 }], band);
    if (!target) throw new Error("expected a target");
    expect(revealMove(target, bandCenter(band), 14, band, SIZE).kind).toBe(
      "glide",
    );
  });
});

describe("five selections in a row", () => {
  const band = revealBand(SIZE, CHROME.top, SHEET, true);
  const aim = revealPoint(band);
  const places: MapPoint[] = [
    { lng: -71.3416, lat: 19.4747 },
    { lng: -71.3392, lat: 19.4761 },
    { lng: -71.3455, lat: 19.4702 },
    { lng: -71.2, lat: 19.55 },
    { lng: -71.3401, lat: 19.4733 },
  ];

  for (const [name, anchor] of Object.entries(ANCHORS)) {
    test(`${name}: each lands on its target and the zoom never drifts`, () => {
      let camera: Camera = { center: SABANETA, zoom: 13 };
      const zooms: number[] = [];
      for (const place of places) {
        const target = revealTarget([place], band);
        if (!target) throw new Error("expected a target");
        const onScreen = drawn(place, camera, anchor);
        const move = revealMove(target, onScreen, camera.zoom, band, SIZE);
        if (move.kind !== "none")
          camera = {
            center: anchoredCenter(target.focus, move.zoom, anchor, aim),
            zoom: move.zoom,
          };
        const landed = drawn(place, camera, anchor);
        expect(insideBand(landed, standingBand(band))).toBe(true);
        if (move.kind !== "none") {
          close(landed.x, aim.x, 6);
          close(landed.y, aim.y, 6);
        }
        zooms.push(camera.zoom);
      }
      for (const zoom of zooms) close(zoom, zooms[0] ?? 0, 9);
      close(zooms[0] ?? 0, FOCUS_ZOOM, 9);
    });
  }
});

describe("nearest", () => {
  test("returns the closest places, nearest first", () => {
    const points = [
      { lng: -71.0, lat: 19.0 },
      { lng: -71.34, lat: 19.475 },
      { lng: -71.3, lat: 19.5 },
    ];
    expect(nearest(points, SABANETA, 2) as unknown[]).toEqual([
      points[1],
      points[2],
    ]);
  });
});
