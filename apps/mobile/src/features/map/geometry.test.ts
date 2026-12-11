import { describe, expect, test } from "bun:test";
import {
  type Band,
  bandCenter,
  bandPadding,
  boxForZoom,
  cameraCenter,
  clampZoom,
  distanceClass,
  FOCUS_ZOOM,
  insideBand,
  type MapPoint,
  type MapSize,
  nearest,
  project,
  revealBand,
  revealMove,
  revealTarget,
  screenPoint,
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

/** The zoom at which a box's world width fills the band's width. */
function boxZoom([nw, se]: [MapPoint, MapPoint], band: Band) {
  return Math.log2((band.right - band.left) / (project(se).x - project(nw).x));
}

/**
 * A camera in this test: what the basemap shows after a move, as the place
 * in the middle of the whole view and a zoom.
 */
type Camera = { center: MapPoint; zoom: number };

/** Where Google lands: the target in the middle of the padded view. */
function googleLanding(target: MapPoint, zoom: number, padding: Band): Camera {
  const middleY =
    padding.top + (SIZE.height - padding.top - padding.bottom) / 2;
  const offset = (middleY - SIZE.height / 2) / 2 ** zoom;
  const world = project(target);
  return { center: unproject({ x: world.x, y: world.y - offset }), zoom };
}

/** Where MapKit lands: the box fitted into the view inside the padding. */
function mapKitLanding(box: [MapPoint, MapPoint], padding: Band): Camera {
  const [nw, se] = box.map(project) as [
    { x: number; y: number },
    { x: number; y: number },
  ];
  const innerWidth = SIZE.width - padding.left - padding.right;
  const innerHeight = SIZE.height - padding.top - padding.bottom;
  const zoom = Math.min(
    Math.log2(innerWidth / (se.x - nw.x)),
    Math.log2(innerHeight / (se.y - nw.y)),
  );
  const scale = 2 ** zoom;
  const middle = { x: (nw.x + se.x) / 2, y: (nw.y + se.y) / 2 };
  const dx = (padding.left + innerWidth / 2 - SIZE.width / 2) / scale;
  const dy = (padding.top + innerHeight / 2 - SIZE.height / 2) / scale;
  return {
    center: unproject({ x: middle.x - dx, y: middle.y - dy }),
    zoom,
  };
}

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
  test("runs from under the search row (with the standing thumbnail) to above the cover", () => {
    expect(revealBand(SIZE, CHROME.top, SHEET)).toEqual({
      top: 124 + 24 + 64,
      right: 430 - 48,
      bottom: 932 - 420 - 24,
      left: 48,
    });
  });

  test("never turns inside out when the cover is taller than the map", () => {
    const band = revealBand(SIZE, CHROME.top, 2000);
    expect(band.bottom).toBeGreaterThan(band.top);
  });

  test("leaves exactly the band uncovered as padding", () => {
    const band = revealBand(SIZE, CHROME.top, SHEET);
    expect(bandPadding(band, SIZE)).toEqual({
      top: 212,
      right: 48,
      bottom: 444,
      left: 48,
    });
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
    const middle = bandCenter(band);
    for (const point of points) {
      const onScreen = screenPoint(point, target.focus, target.zoom, SIZE);
      // Shift so the focus sits in the band's middle, as the move does.
      const shifted = {
        x: onScreen.x - SIZE.width / 2 + middle.x,
        y: onScreen.y - SIZE.height / 2 + middle.y,
      };
      // The widest pair touches the band's edges exactly.
      const edge = {
        top: band.top - 1e-6,
        right: band.right + 1e-6,
        bottom: band.bottom + 1e-6,
        left: band.left - 1e-6,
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

describe("boxForZoom", () => {
  test("is centred on the place and fills the band at the zoom", () => {
    const band = revealBand(SIZE, CHROME.top, SHEET);
    const box = boxForZoom(SABANETA, 16, band);
    close(boxZoom(box, band), 16, 9);
    const [nw, se] = box.map(project) as [
      { x: number; y: number },
      { x: number; y: number },
    ];
    const middle = unproject({ x: (nw.x + se.x) / 2, y: (nw.y + se.y) / 2 });
    close(middle.lng, SABANETA.lng);
    close(middle.lat, SABANETA.lat);
    // The band's shape, so fitting never pads one side.
    close(
      (se.x - nw.x) / (se.y - nw.y),
      (band.right - band.left) / (band.bottom - band.top),
      9,
    );
  });
});

describe("landing", () => {
  const band = revealBand(SIZE, CHROME.top, SHEET);
  const middle = bandCenter(band);

  test("MapKit: the box fitted with band padding puts the place mid-band", () => {
    const landed = mapKitLanding(
      boxForZoom(SABANETA, 16, band),
      bandPadding(band, SIZE),
    );
    close(landed.zoom, 16, 9);
    const onScreen = screenPoint(SABANETA, landed.center, landed.zoom, SIZE);
    close(onScreen.x, middle.x, 6);
    close(onScreen.y, middle.y, 6);
  });

  test("Google: the camera target in the padded middle puts the place mid-band", () => {
    const padding = {
      top: CHROME.top,
      right: 0,
      bottom: CHROME.bottom,
      left: 0,
    };
    const target = cameraCenter(SABANETA, 16, band, SIZE, padding);
    const landed = googleLanding(target, 16, padding);
    const onScreen = screenPoint(SABANETA, landed.center, landed.zoom, SIZE);
    close(onScreen.x, middle.x, 6);
    close(onScreen.y, middle.y, 6);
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
  const band = revealBand(SIZE, CHROME.top, SHEET);
  const places: MapPoint[] = [
    { lng: -71.3416, lat: 19.4747 },
    { lng: -71.3392, lat: 19.4761 },
    { lng: -71.3455, lat: 19.4702 },
    { lng: -71.2, lat: 19.55 },
    { lng: -71.3401, lat: 19.4733 },
  ];

  for (const basemap of ["MapKit", "Google"] as const) {
    test(`${basemap}: each lands in the band and the zoom never drifts`, () => {
      let camera: Camera = { center: SABANETA, zoom: 13 };
      const zooms: number[] = [];
      for (const place of places) {
        const target = revealTarget([place], band);
        if (!target) throw new Error("expected a target");
        const onScreen = screenPoint(place, camera.center, camera.zoom, SIZE);
        const move = revealMove(target, onScreen, camera.zoom, band, SIZE);
        if (move.kind !== "none") {
          const padding = {
            top: CHROME.top,
            right: 0,
            bottom: CHROME.bottom,
            left: 0,
          };
          camera =
            basemap === "MapKit"
              ? mapKitLanding(
                  boxForZoom(target.focus, move.zoom, band),
                  bandPadding(band, SIZE),
                )
              : googleLanding(
                  cameraCenter(target.focus, move.zoom, band, SIZE, padding),
                  move.zoom,
                  padding,
                );
        }
        const landed = screenPoint(place, camera.center, camera.zoom, SIZE);
        expect(insideBand(landed, band)).toBe(true);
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
