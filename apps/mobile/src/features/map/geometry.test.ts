import { describe, expect, test } from "bun:test";
import {
  altitudeFor,
  anchoredCenter,
  bandCenter,
  clampZoom,
  distanceClass,
  FOCUS_ZOOM,
  insetBand,
  insideBand,
  type MapPoint,
  type MapSize,
  markerAnchor,
  markerCenterOffset,
  matchesNeedReveal,
  measuredZoom,
  nearest,
  offTarget,
  project,
  regionFromBounds,
  revealAim,
  revealBand,
  revealMove,
  revealPoint,
  revealTarget,
  type ScreenPoint,
  sameRegion,
  screenPoint,
  standingBand,
  unproject,
} from "./geometry";

/** iPhone 15 Pro Max: search row bottom 124, a 420 pt sheet, tab bar 84. */
const SIZE: MapSize = { width: 430, height: 932 };
const CHROME = { top: 124, bottom: 84 };
const SHEET = 420;
const SABANETA: MapPoint = { lng: -71.3416, lat: 19.4747 };
/**
 * As `markers.tsx` and `traffic-signs.tsx` draw them: a thumbnail's tip is 38
 * below its selected frame's centre (frame 64, pad 5, pointer 7), a notice's
 * point 19 below its sign's centre (disc 30, pad 7, point 5).
 */
const STANDING = { place: 38, traffic: 19 };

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

  test("keeps 32 at the sides for several places, 48 for one or a route", () => {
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
  test("puts the drawing's middle, not its tip, at the band's centre", () => {
    const band = revealBand(SIZE, CHROME.top, SHEET, true);
    const aim = revealPoint(band, STANDING.place);
    expect(aim.x).toBe(bandCenter(band).x);
    expect(aim.y).toBe(bandCenter(band).y + 38);
    // The selected thumbnail (64, its ring and gap) stays inside the band.
    expect(aim.y - 38 - 32 - 4.5).toBeGreaterThanOrEqual(band.top);
    expect(standingBand(band).top).toBe(band.top + 64);
  });

  test("never aims a tip below the band", () => {
    const band = { top: 100, right: 300, bottom: 120, left: 50 };
    expect(revealPoint(band, 38).y).toBe(120);
  });
});

describe("revealAim", () => {
  const band = revealBand(SIZE, CHROME.top, SHEET, true);
  const middle = bandCenter(band);

  test("one place: its thumbnail's centre at the band's centre", () => {
    expect(revealAim(band, true, "place", STANDING)).toEqual({
      x: middle.x,
      y: middle.y + 38,
    });
  });

  test("one road notice: its sign's centre at the band's centre", () => {
    expect(revealAim(band, true, "traffic", STANDING)).toEqual({
      x: middle.x,
      y: middle.y + 19,
    });
  });

  test("a route: the plain centre, nothing stands on its line", () => {
    expect(revealAim(band, false, "route", STANDING)).toEqual(middle);
    expect(revealAim(band, true, "route", STANDING)).toEqual(middle);
  });

  test("several places: the middle of the band their tips stand in", () => {
    expect(revealAim(band, false, "place", STANDING)).toEqual(
      bandCenter(standingBand(band)),
    );
  });
});

describe("insetBand", () => {
  test("keeps each edge clear by its own amount", () => {
    expect(
      insetBand(
        { width: 430, height: 320 },
        { top: 103, right: 48, bottom: 24, left: 48 },
      ),
    ).toEqual({ top: 103, right: 382, bottom: 296, left: 48 });
  });

  test("never turns inside out", () => {
    const band = insetBand(
      { width: 100, height: 100 },
      { top: 90, right: 80, bottom: 90, left: 80 },
    );
    expect(band.bottom).toBeGreaterThan(band.top);
    expect(band.right).toBeGreaterThan(band.left);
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
    const aim = revealAim(band, false, "place", STANDING);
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

  test("a route's path fills the plain band, with no standing room", () => {
    // Mostly north to south, so the band's height decides the zoom.
    const path = [SABANETA, { lng: -71.34, lat: 19.52 }];
    const wide = revealBand(SIZE, CHROME.top, SHEET, true);
    const route = revealTarget(path, wide, { kind: "route" });
    const places = revealTarget(path, wide);
    if (!route || !places) throw new Error("expected targets");
    expect(route.zoom).toBeGreaterThan(places.zoom);
    const aim = revealAim(wide, route.single, "route", STANDING);
    for (const point of path) {
      const onScreen = screenPoint(point, route.focus, route.zoom, SIZE);
      const shifted = {
        x: onScreen.x - SIZE.width / 2 + aim.x,
        y: onScreen.y - SIZE.height / 2 + aim.y,
      };
      expect(
        insideBand(shifted, {
          top: wide.top - 1e-6,
          right: wide.right + 1e-6,
          bottom: wide.bottom + 1e-6,
          left: wide.left - 1e-6,
        }),
      ).toBe(true);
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

  describe("centred, a selection resting at its peek", () => {
    const aim = revealAim(band, true, "place", STANDING);

    test("a place in the band but off its aim glides there, same zoom", () => {
      const target = revealTarget([SABANETA], band);
      if (!target) throw new Error("expected a target");
      const inBand = { x: aim.x, y: aim.y - 15 };
      expect(insideBand(inBand, standingBand(band))).toBe(true);
      expect(revealMove(target, inBand, 16.4, band, SIZE, aim)).toEqual({
        kind: "glide",
        zoom: 16.4,
      });
      // Without `centre` the same place stays put.
      expect(revealMove(target, inBand, 16.4, band, SIZE)).toEqual({
        kind: "none",
      });
    });

    test("a place within 8 pt of its aim stays put", () => {
      const target = revealTarget([SABANETA], band);
      if (!target) throw new Error("expected a target");
      const near = { x: aim.x + 5, y: aim.y - 5 };
      expect(revealMove(target, near, 16.4, band, SIZE, aim)).toEqual({
        kind: "none",
      });
    });
  });
});

describe("five selections in a row", () => {
  const band = revealBand(SIZE, CHROME.top, SHEET, true);
  const aim = revealAim(band, true, "place", STANDING);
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

describe("matchesNeedReveal", () => {
  const band = revealBand(SIZE, 196, CHROME.bottom);

  test("moves when no match is in the free map", () => {
    expect(matchesNeedReveal([], band)).toBe(true);
    // Under the chips and under the tab bar do not count.
    expect(
      matchesNeedReveal([{ x: 215, y: 150 }, { x: 215, y: 900 }, null], band),
    ).toBe(true);
  });

  test("stays for one match in view", () => {
    expect(matchesNeedReveal([{ x: 215, y: 500 }], band)).toBe(false);
  });

  test("moves when the matches in view sit in one pile", () => {
    expect(
      matchesNeedReveal(
        [
          { x: 215, y: 500 },
          { x: 240, y: 530 },
          { x: 200, y: 510 },
        ],
        band,
      ),
    ).toBe(true);
  });

  test("stays when the matches in view are spread out", () => {
    expect(
      matchesNeedReveal(
        [
          { x: 215, y: 500 },
          { x: 290, y: 500 },
        ],
        band,
      ),
    ).toBe(false);
  });
});

describe("marker ground", () => {
  // A place's thumbnail marker: 74 by 80, tip at 37, 75.
  const thumb = { width: 74, height: 80 };
  const tip = { x: 37, y: 75 };

  test("Google: the tip as a fraction of the view", () => {
    const anchor = markerAnchor(thumb, tip);
    close(anchor.x, 0.5);
    close(anchor.y, 75 / 80);
  });

  test("MapKit: the view's centre lifted 35 above the tip", () => {
    expect(markerCenterOffset(thumb, tip)).toEqual({ x: 0, y: -35 });
  });

  test("a centred marker needs no offset and the middle anchor", () => {
    const disc = { width: 44, height: 44 };
    const middle = { x: 22, y: 22 };
    expect(markerCenterOffset(disc, middle)).toEqual({ x: 0, y: 0 });
    expect(markerAnchor(disc, middle)).toEqual({ x: 0.5, y: 0.5 });
  });

  test("a stack touches at its front card, left of and below its frame's centre", () => {
    // 84 by 74, front card centred at 26, 44.
    expect(
      markerCenterOffset({ width: 84, height: 74 }, { x: 26, y: 44 }),
    ).toEqual({ x: 16, y: -7 });
  });

  test("both basemaps put the ground on the coordinate", () => {
    const size = { width: 44, height: 48 };
    const ground = { x: 22, y: 41 };
    const coordinate = { x: 200, y: 300 };
    // Google: the view's top left sits at coordinate - anchor * size.
    const anchor = markerAnchor(size, ground);
    const googleTip = {
      x: coordinate.x - anchor.x * size.width + ground.x,
      y: coordinate.y - anchor.y * size.height + ground.y,
    };
    // MapKit: the view's centre sits at coordinate + offset.
    const offset = markerCenterOffset(size, ground);
    const appleTip = {
      x: coordinate.x + offset.x - size.width / 2 + ground.x,
      y: coordinate.y + offset.y - size.height / 2 + ground.y,
    };
    close(googleTip.x, coordinate.x);
    close(googleTip.y, coordinate.y);
    expect(appleTip).toEqual(coordinate);
  });
});

describe("regionFromBounds", () => {
  test("the region between two corners", () => {
    const region = regionFromBounds(
      { latitude: 19.5, longitude: -71.3 },
      { latitude: 19.4, longitude: -71.4 },
    );
    close(region.latitude, 19.45);
    close(region.longitude, -71.35);
    close(region.latitudeDelta, 0.1);
    close(region.longitudeDelta, 0.1);
  });
});

describe("sameRegion", () => {
  const region = {
    latitude: 19.45,
    longitude: -71.35,
    latitudeDelta: 0.02,
    longitudeDelta: 0.02,
  };

  test("two reads of a still camera agree", () => {
    expect(
      sameRegion(region, { ...region, latitude: region.latitude + 1e-6 }),
    ).toBe(true);
  });

  test("a camera still gliding does not", () => {
    expect(
      sameRegion(region, { ...region, longitude: region.longitude + 0.001 }),
    ).toBe(false);
    expect(sameRegion(region, { ...region, latitudeDelta: 0.021 })).toBe(false);
  });
});
