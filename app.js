const C = window.Cesium;

async function loadJson(path) {
  const response = await fetch(path, { cache: "no-store" });
  if (!response.ok) throw new Error(`Kunne ikke laste ${path}: ${response.status}`);
  return response.json();
}

const [config, destinations] = await Promise.all([
  loadJson("./config.json"),
  loadJson("./destinations.json"),
]);

const HOME = config.home;

function validateData(items, settings) {
  const errors = [];
  const required = ["id", "name", "flag", "city", "week", "region", "activity", "quote", "lon", "lat"];
  const ids = new Set();

  if (!settings?.home || !Number.isFinite(settings.home.lon) || !Number.isFinite(settings.home.lat)) {
    errors.push("config.json: home må ha gyldig lon og lat.");
  }

  items.forEach((item, index) => {
    for (const field of required) {
      if (item[field] === undefined || item[field] === "") {
        errors.push(`destinations.json[${index}]: mangler ${field}.`);
      }
    }
    if (ids.has(item.id)) errors.push(`destinations.json: duplikat id "${item.id}".`);
    ids.add(item.id);
    if (!Number.isFinite(item.lon) || item.lon < -180 || item.lon > 180) {
      errors.push(`${item.id}: lon må være mellom -180 og 180.`);
    }
    if (!Number.isFinite(item.lat) || item.lat < -90 || item.lat > 90) {
      errors.push(`${item.id}: lat må være mellom -90 og 90.`);
    }
  });

  if (errors.length) {
    throw new Error(`Ugyldige reisedata:\n${errors.join("\n")}`);
  }
}

validateData(destinations, config);

const colors = {
  Europa: C.Color.fromCssColorString("#f59e0b"),
  "Nord-Amerika": C.Color.fromCssColorString("#ef4444"),
  "Sør-Amerika": C.Color.fromCssColorString("#22c55e"),
  Afrika: C.Color.fromCssColorString("#8b5cf6"),
  Asia: C.Color.fromCssColorString("#06b6d4"),
  Oseania: C.Color.fromCssColorString("#ec4899"),
};

function createCartoProvider(style) {
  return new C.UrlTemplateImageryProvider({
    url: `https://{s}.basemaps.cartocdn.com/${style}/{z}/{x}/{y}{r}.png`,
    subdomains: ["a", "b", "c", "d"],
    credit: "© OpenStreetMap contributors © CARTO",
  });
}

const viewer = new C.Viewer("cesiumContainer", {
  animation: false,
  timeline: false,
  baseLayerPicker: false,
  geocoder: false,
  homeButton: false,
  sceneModePicker: false,
  navigationHelpButton: false,
  fullscreenButton: false,
  infoBox: false,
  selectionIndicator: false,
  shouldAnimate: true,
  baseLayer: new C.ImageryLayer(
    createCartoProvider("dark_nolabels"),
    { brightness: 1.55, contrast: 0.9, saturation: 0.72 },
  ),
});

let baseImageryLayer = viewer.imageryLayers.get(0);

viewer.scene.globe.enableLighting = true;
viewer.scene.globe.showGroundAtmosphere = true;
viewer.scene.globe.baseColor = C.Color.fromCssColorString("#24415f");
viewer.scene.backgroundColor = C.Color.fromCssColorString("#07111f");
viewer.scene.skyAtmosphere.show = true;
viewer.scene.screenSpaceCameraController.minimumZoomDistance = 1_500_000;
viewer.scene.screenSpaceCameraController.maximumZoomDistance = 45_000_000;

const homePosition = C.Cartesian3.fromDegrees(HOME.lon, HOME.lat, 25_000);
viewer.entities.add({
  position: homePosition,
  point: {
    pixelSize: 13,
    color: C.Color.fromCssColorString("#22c55e"),
    outlineColor: C.Color.WHITE,
    outlineWidth: 3,
  },
  label: {
    text: HOME.name,
    font: "700 16px sans-serif",
    fillColor: C.Color.WHITE,
    outlineColor: C.Color.BLACK,
    outlineWidth: 4,
    style: C.LabelStyle.FILL_AND_OUTLINE,
    pixelOffset: new C.Cartesian2(0, -25),
    distanceDisplayCondition: new C.DistanceDisplayCondition(0, 18_000_000),
  },
});

for (const destination of destinations) {
  viewer.entities.add({
    position: C.Cartesian3.fromDegrees(destination.lon, destination.lat, 12_000),
    point: {
      pixelSize: 7,
      color: colors[destination.region].withAlpha(0.65),
      outlineColor: C.Color.WHITE.withAlpha(0.8),
      outlineWidth: 1.5,
    },
    label: {
      text: destination.name,
      font: "600 14px sans-serif",
      fillColor: C.Color.WHITE.withAlpha(0.78),
      outlineColor: C.Color.BLACK,
      outlineWidth: 3,
      style: C.LabelStyle.FILL_AND_OUTLINE,
      pixelOffset: new C.Cartesian2(0, -18),
      distanceDisplayCondition: new C.DistanceDisplayCondition(0, 11_000_000),
    },
  });

  viewer.entities.add({
    position: C.Cartesian3.fromDegrees(destination.lon, destination.lat, 8_000),
    label: {
      text: destination.city,
      font: "500 13px sans-serif",
      fillColor: C.Color.fromCssColorString("#dbeafe").withAlpha(0.9),
      outlineColor: C.Color.BLACK,
      outlineWidth: 3,
      style: C.LabelStyle.FILL_AND_OUTLINE,
      pixelOffset: new C.Cartesian2(0, 18),
      distanceDisplayCondition: new C.DistanceDisplayCondition(
        0,
        4_500_000,
      ),
      translucencyByDistance: new C.NearFarScalar(
        500_000,
        1,
        4_500_000,
        0,
      ),
    },
  });
}

const destinationCard = document.querySelector("#destinationCard");
const destinationName = document.querySelector("#destinationName");
const destinationMeta = document.querySelector("#destinationMeta");
const destinationFlag = document.querySelector("#destinationFlag");
const destinationActivity = document.querySelector("#destinationActivity");
const destinationQuote = document.querySelector("#destinationQuote");
const stepLabel = document.querySelector("#stepLabel");
const progress = document.querySelector("#progress");
const playButton = document.querySelector("#playButton");
const finaleCard = document.querySelector("#finaleCard");
const finaleEyebrow = document.querySelector("#finaleEyebrow");
const finaleText = document.querySelector("#finaleText");
const introCard = document.querySelector("#introCard");
const introButton = document.querySelector("#introButton");
const modeButton = document.querySelector("#modeButton");
const speedSelect = document.querySelector("#speedSelect");
const fullscreenButton = document.querySelector("#fullscreenButton");
const themeButton = document.querySelector("#themeButton");

let currentIndex = 0;
let playing = false;
let runToken = 0;
let routeEntities = [];
let planeEntity;
let routeAnimation;
let routeOpacity = 1;
let automaticMode = config.automaticMode ?? true;
let speedMultiplier = config.defaultSpeed ?? 1;
let controlsTimer;
let mapTheme = config.defaultTheme ?? "dark";

modeButton.textContent = automaticMode ? "Auto" : "Manuell";
speedSelect.value = String(speedMultiplier);
finaleEyebrow.textContent = config.finale?.eyebrow ?? "For en reise";
finaleText.textContent = (config.finale?.text ?? "{count} reisemål.")
  .replace("{count}", String(destinations.length));

function applyMapTheme(theme) {
  mapTheme = theme;
  const baseStyle = theme === "light" ? "light_nolabels" : "dark_nolabels";
  viewer.imageryLayers.remove(baseImageryLayer, true);
  baseImageryLayer = viewer.imageryLayers.addImageryProvider(
    createCartoProvider(baseStyle),
    0,
  );

  if (theme === "light") {
    baseImageryLayer.brightness = 0.93;
    baseImageryLayer.contrast = 1.04;
    baseImageryLayer.saturation = 0.62;
    viewer.scene.globe.enableLighting = false;
    viewer.scene.globe.baseColor = C.Color.fromCssColorString("#dbe4ec");
    viewer.scene.backgroundColor = C.Color.fromCssColorString("#dbe4ec");
    themeButton.textContent = "Kart: Lys";
  } else {
    baseImageryLayer.brightness = 1.55;
    baseImageryLayer.contrast = 0.9;
    baseImageryLayer.saturation = 0.72;
    viewer.scene.globe.enableLighting = true;
    viewer.scene.globe.baseColor = C.Color.fromCssColorString("#24415f");
    viewer.scene.backgroundColor = C.Color.fromCssColorString("#07111f");
    themeButton.textContent = "Kart: Mørk";
  }
}

function scaledDuration(milliseconds) {
  return milliseconds / speedMultiplier;
}

function revealControls() {
  document.body.classList.remove("controls-hidden");
  clearTimeout(controlsTimer);
  controlsTimer = setTimeout(() => {
    if (playing) document.body.classList.add("controls-hidden");
  }, 3500);
}

for (const eventName of ["mousemove", "pointerdown", "touchstart", "keydown"]) {
  window.addEventListener(eventName, revealControls, { passive: true });
}

function sleep(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function flyCamera(options) {
  return new Promise((resolve) => {
    viewer.camera.flyTo({
      ...options,
      complete: resolve,
      cancel: resolve,
    });
  });
}

function easeInOutCubic(value) {
  return value < 0.5
    ? 4 * value * value * value
    : 1 - Math.pow(-2 * value + 2, 3) / 2;
}

function shortestLongitudeDelta(from, to) {
  let delta = to - from;
  if (delta > Math.PI) delta -= Math.PI * 2;
  if (delta < -Math.PI) delta += Math.PI * 2;
  return delta;
}

function animateCameraTo(targetCartesian, duration, token) {
  const start = viewer.camera.positionCartographic.clone();
  const target = C.Cartographic.fromCartesian(targetCartesian);
  const longitudeDelta = shortestLongitudeDelta(start.longitude, target.longitude);
  const started = performance.now();

  return new Promise((resolve) => {
    function frame(now) {
      if (token !== runToken) return resolve();
      const progress = Math.min(1, (now - started) / duration);
      const eased = easeInOutCubic(progress);
      const longitude = start.longitude + longitudeDelta * eased;
      const latitude = C.Math.lerp(start.latitude, target.latitude, eased);
      const height = Math.exp(
        C.Math.lerp(Math.log(start.height), Math.log(target.height), eased),
      );

      viewer.camera.setView({
        destination: C.Cartesian3.fromRadians(longitude, latitude, height),
        orientation: {
          heading: 0,
          pitch: C.Math.toRadians(-90),
          roll: 0,
        },
      });

      if (progress < 1) {
        requestAnimationFrame(frame);
      } else {
        resolve();
      }
    }
    requestAnimationFrame(frame);
  });
}

function cameraTargetForRectangle(rectangle) {
  return viewer.camera.getRectangleCameraCoordinates(rectangle);
}

function createPlaneImage() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext("2d");
  context.translate(64, 64);

  context.shadowColor = "rgba(0, 0, 0, 0.65)";
  context.shadowBlur = 10;
  context.shadowOffsetY = 4;
  context.fillStyle = "#ffffff";
  context.strokeStyle = "#0f172a";
  context.lineWidth = 5;
  context.lineJoin = "round";

  context.beginPath();
  context.moveTo(0, -53);
  context.quadraticCurveTo(11, -45, 12, -27);
  context.lineTo(13, -14);
  context.lineTo(51, 11);
  context.lineTo(51, 23);
  context.lineTo(13, 12);
  context.lineTo(10, 40);
  context.lineTo(25, 51);
  context.lineTo(25, 59);
  context.lineTo(0, 52);
  context.lineTo(-25, 59);
  context.lineTo(-25, 51);
  context.lineTo(-10, 40);
  context.lineTo(-13, 12);
  context.lineTo(-51, 23);
  context.lineTo(-51, 11);
  context.lineTo(-13, -14);
  context.lineTo(-12, -27);
  context.quadraticCurveTo(-11, -45, 0, -53);
  context.closePath();
  context.fill();
  context.stroke();
  return canvas;
}

const planeImage = createPlaneImage();

function interpolateArc(destination, points = 100) {
  const start = C.Cartographic.fromDegrees(HOME.lon, HOME.lat);
  const end = C.Cartographic.fromDegrees(destination.lon, destination.lat);
  const geodesic = new C.EllipsoidGeodesic(start, end);
  const peak = Math.min(2_500_000, Math.max(500_000, geodesic.surfaceDistance * 0.18));
  const positions = [];

  for (let index = 0; index <= points; index += 1) {
    const fraction = index / points;
    const point = geodesic.interpolateUsingFraction(fraction);
    const height = Math.sin(Math.PI * fraction) * peak + 30_000;
    positions.push(C.Cartesian3.fromRadians(point.longitude, point.latitude, height));
  }
  return positions;
}

function planeScreenRotation(positions, index) {
  const current = positions[index];
  const next = positions[Math.min(positions.length - 1, index + 4)];
  const previousScreen = C.SceneTransforms.worldToWindowCoordinates(viewer.scene, current);
  const nextScreen = C.SceneTransforms.worldToWindowCoordinates(viewer.scene, next);

  if (!previousScreen || !nextScreen) return 0;
  const deltaX = nextScreen.x - previousScreen.x;
  const deltaY = nextScreen.y - previousScreen.y;
  // Billboard rotation is counter-clockwise; negate the clockwise screen bearing.
  return -Math.atan2(deltaX, -deltaY);
}

function routeRectangle(positions) {
  const rectangle = C.Rectangle.fromCartographicArray(
    positions.map((position) => C.Cartographic.fromCartesian(position)),
  );
  const longitudePadding = Math.max(
    C.Math.toRadians(5),
    C.Rectangle.computeWidth(rectangle) * 0.2,
  );
  const latitudePadding = Math.max(
    C.Math.toRadians(4),
    C.Rectangle.computeHeight(rectangle) * 0.25,
  );

  return new C.Rectangle(
    Math.max(-Math.PI, rectangle.west - longitudePadding),
    Math.max(-C.Math.PI_OVER_TWO, rectangle.south - latitudePadding),
    Math.min(Math.PI, rectangle.east + longitudePadding),
    Math.min(C.Math.PI_OVER_TWO, rectangle.north + latitudePadding),
  );
}

function clearActiveRoute(removePlane = true) {
  if (routeAnimation) cancelAnimationFrame(routeAnimation);
  for (const entity of routeEntities) viewer.entities.remove(entity);
  if (removePlane && planeEntity) viewer.entities.remove(planeEntity);
  routeEntities = [];
  if (removePlane) planeEntity = undefined;
  routeOpacity = 1;
}

function updateCard(index) {
  const destination = destinations[index];
  destinationCard.classList.add("changing");
  setTimeout(() => {
    stepLabel.textContent = `Stopp ${index + 1} av ${destinations.length}`;
    destinationFlag.textContent = destination.flag;
    destinationName.textContent = destination.name;
    destinationMeta.textContent = `${destination.city} · ${destination.week} · ${destination.region}`;
    destinationActivity.textContent = `Aktivitet: ${destination.activity}`;
    destinationQuote.textContent = `«${destination.quote}»`;
    progress.style.width = `${((index + 1) / destinations.length) * 100}%`;
    destinationCard.classList.remove("changing");
  }, 180);
}

function createActiveRoute(destination, positions) {
  clearActiveRoute(false);
  const trailSegments = Array.from({ length: 5 }, () => []);
  const outboundColor = colors[destination.region];
  let activeColor = outboundColor;
  routeOpacity = 1;

  routeEntities = trailSegments.map((segment, index) =>
    viewer.entities.add({
      polyline: {
        positions: new C.CallbackProperty(() => segment, false),
        width: 3.5 + index * 0.65,
        arcType: C.ArcType.NONE,
        material: new C.PolylineGlowMaterialProperty({
          glowPower: 0.18 + index * 0.025,
          taperPower: 0.7,
          color: new C.CallbackProperty(
            () =>
              activeColor.withAlpha(
                routeOpacity * (0.12 + index * 0.18),
              ),
            false,
          ),
        }),
      },
    }),
  );

  if (!planeEntity) {
    planeEntity = viewer.entities.add({
      position: positions[0],
      billboard: {
        image: planeImage,
        width: 50,
        height: 50,
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
      },
    });
  } else {
    planeEntity.position = positions[0];
    planeEntity.billboard.color = C.Color.WHITE;
  }

  return {
    history: [],
    trailSegments,
    lastRouteIndex: -1,
    setColor(color) {
      activeColor = color;
    },
  };
}

function updateTrail(activeRoute) {
  const segmentLength = 18;
  for (let index = 0; index < activeRoute.trailSegments.length; index += 1) {
    const end = activeRoute.history.length - segmentLength * index;
    const start = Math.max(0, end - segmentLength - 1);
    activeRoute.trailSegments[activeRoute.trailSegments.length - 1 - index].splice(
      0,
      activeRoute.trailSegments[activeRoute.trailSegments.length - 1 - index].length,
      ...activeRoute.history.slice(start, Math.max(start, end)),
    );
  }
}

function animateRouteSegment(
  positions,
  duration,
  token,
  activeRoute,
  onProgress,
) {
  const started = performance.now();
  return new Promise((resolve) => {
    function frame(now) {
      if (token !== runToken) return resolve();
      const elapsed = Math.min(1, (now - started) / duration);
      const eased = elapsed * elapsed * (3 - 2 * elapsed);
      const routeIndex = Math.min(positions.length - 1, Math.floor(eased * (positions.length - 1)));
      if (routeIndex !== activeRoute.lastRouteIndex) {
        activeRoute.history.push(positions[routeIndex]);
        if (activeRoute.history.length > 96) {
          activeRoute.history.splice(
            0,
            activeRoute.history.length - 96,
          );
        }
        updateTrail(activeRoute);
        activeRoute.lastRouteIndex = routeIndex;
      }
      planeEntity.position = positions[routeIndex];
      planeEntity.billboard.rotation = planeScreenRotation(positions, routeIndex);
      const cameraHeight = viewer.camera.positionCartographic.height;
      planeEntity.billboard.scale = C.Math.clamp(
        cameraHeight / 8_000_000,
        0.7,
        1.35,
      );
      const turnStrength = Math.sin(Math.PI * elapsed);
      planeEntity.billboard.rotation += Math.sin(Math.PI * elapsed * 2) * 0.06 * turnStrength;
      onProgress?.(elapsed);

      if (elapsed < 1) {
        routeAnimation = requestAnimationFrame(frame);
      } else {
        resolve();
      }
    }
    routeAnimation = requestAnimationFrame(frame);
  });
}

function turnPlane(positions, token, duration = 950) {
  const arrivalRotation = planeScreenRotation(positions, positions.length - 1);
  const targetRotation = arrivalRotation + Math.PI;
  const started = performance.now();

  return new Promise((resolve) => {
    function frame(now) {
      if (token !== runToken || !planeEntity) return resolve();
      const progress = Math.min(1, (now - started) / duration);
      planeEntity.billboard.rotation = C.Math.lerp(
        arrivalRotation,
        targetRotation,
        easeInOutCubic(progress),
      );

      if (progress < 1) {
        requestAnimationFrame(frame);
      } else {
        resolve();
      }
    }
    requestAnimationFrame(frame);
  });
}

function fadeActiveRoute(duration, token, removePlane = false) {
  const started = performance.now();
  return new Promise((resolve) => {
    function frame(now) {
      if (token !== runToken || routeEntities.length === 0) return resolve();
      const progress = Math.min(1, (now - started) / duration);
      routeOpacity = 1 - easeInOutCubic(progress);

      if (progress < 1) {
        requestAnimationFrame(frame);
      } else {
        clearActiveRoute(removePlane);
        resolve();
      }
    }
    requestAnimationFrame(frame);
  });
}

async function showStop(index, token = ++runToken) {
  introCard.classList.remove("visible");
  introCard.setAttribute("aria-hidden", "true");
  finaleCard.classList.remove("visible");
  finaleCard.setAttribute("aria-hidden", "true");
  currentIndex = (index + destinations.length) % destinations.length;
  const destination = destinations[currentIndex];
  updateCard(currentIndex);
  clearActiveRoute(false);

  const distance = new C.EllipsoidGeodesic(
    C.Cartographic.fromDegrees(HOME.lon, HOME.lat),
    C.Cartographic.fromDegrees(destination.lon, destination.lat),
  ).surfaceDistance;
  const positions = interpolateArc(destination);

  const routeCameraTarget = cameraTargetForRectangle(routeRectangle(positions));
  await animateCameraTo(routeCameraTarget, scaledDuration(4200), token);
  if (token !== runToken) return;

  const routeDuration = scaledDuration(
    Math.min(10_000, Math.max(7_000, distance / 900)),
  );
  const activeRoute = createActiveRoute(destination, positions);
  let landingCameraStarted = false;
  const landingCamera = { promise: Promise.resolve() };
  await animateRouteSegment(positions, routeDuration, token, activeRoute, (elapsed) => {
    if (!landingCameraStarted && elapsed >= 0.82) {
      landingCameraStarted = true;
      landingCamera.promise = animateCameraTo(
        C.Cartesian3.fromDegrees(destination.lon, destination.lat, 3_000_000),
        routeDuration * 0.25,
        token,
      );
    }
  });
  if (token !== runToken) return;
  await landingCamera.promise;
  if (token !== runToken) return;
  await turnPlane(positions, token);
  if (token !== runToken) return;
  await sleep(scaledDuration(900));

  const showFullReturn =
    currentIndex < (config.fullReturnFirst ?? 3) ||
    currentIndex % (config.fullReturnEvery ?? 4) === (config.fullReturnEvery ?? 4) - 1 ||
    (config.fullReturnIds ?? []).includes(destination.id) ||
    currentIndex === destinations.length - 1;
  if (!showFullReturn) {
    stepLabel.textContent = "Tilbake til Rollsløkken";
    await Promise.all([
      animateCameraTo(
        C.Cartesian3.fromDegrees(HOME.lon, HOME.lat, 4_500_000),
        scaledDuration(2600),
        token,
      ),
      fadeActiveRoute(scaledDuration(2200), token),
    ]);
    if (token !== runToken) return;
    if (planeEntity) {
      planeEntity.position = homePosition;
      planeEntity.billboard.rotation = 0;
    }
    stepLabel.textContent = "Klar for neste stopp";
    await sleep(scaledDuration(600));
    return;
  }

  await animateCameraTo(routeCameraTarget, scaledDuration(3200), token);
  if (token !== runToken) return;

  stepLabel.textContent = "Retur til Rollsløkken";
  const returnPositions = [...positions].reverse();
  activeRoute.setColor(C.Color.fromCssColorString("#67e8f9"));
  activeRoute.lastRouteIndex = -1;
  await animateRouteSegment(
    returnPositions,
    Math.max(scaledDuration(5_500), routeDuration * 0.78),
    token,
    activeRoute,
  );
  if (token !== runToken) return;

  await Promise.all([
    animateCameraTo(
      C.Cartesian3.fromDegrees(HOME.lon, HOME.lat, 4_500_000),
      scaledDuration(3200),
      token,
    ),
    fadeActiveRoute(scaledDuration(2800), token),
  ]);
  if (token !== runToken) return;
  stepLabel.textContent = "Klar for neste stopp";
  await sleep(scaledDuration(950));
}

async function showFinale(token) {
  clearActiveRoute();
  destinationCard.classList.add("changing");
  await animateCameraTo(C.Cartesian3.fromDegrees(22, 25, 27_000_000), 5200, token);
  if (token !== runToken) return;
  finaleCard.classList.add("visible");
  finaleCard.setAttribute("aria-hidden", "false");
  progress.style.width = "100%";
  playButton.textContent = "Spill igjen";
  playing = false;
}

async function playJourney() {
  if (playing) {
    playing = false;
    runToken += 1;
    playButton.textContent = "Fortsett";
    return;
  }

  if (finaleCard.classList.contains("visible")) {
    currentIndex = 0;
    finaleCard.classList.remove("visible");
    finaleCard.setAttribute("aria-hidden", "true");
    destinationCard.classList.remove("changing");
  }

  playing = true;
  playButton.textContent = "Pause";
  const token = ++runToken;

  while (playing && token === runToken) {
    await showStop(currentIndex, token);
    if (!playing || token !== runToken) break;
    if (currentIndex === destinations.length - 1) {
      await showFinale(token);
      break;
    }
    if (!automaticMode) {
      currentIndex = (currentIndex + 1) % destinations.length;
      playing = false;
      playButton.textContent = "Neste stopp";
      revealControls();
      break;
    }
    currentIndex = (currentIndex + 1) % destinations.length;
  }
}

function showOverview() {
  playing = false;
  runToken += 1;
  playButton.textContent = "Start reisen";
  clearActiveRoute();
  finaleCard.classList.remove("visible");
  finaleCard.setAttribute("aria-hidden", "true");
  destinationCard.classList.remove("changing");
  viewer.camera.flyTo({
    destination: C.Cartesian3.fromDegrees(20, 28, 25_000_000),
    orientation: {
      heading: 0,
      pitch: C.Math.toRadians(-90),
      roll: 0,
    },
    duration: 3.5,
  });
}

function showIntro() {
  playing = false;
  runToken += 1;
  clearActiveRoute();
  destinationCard.classList.add("changing");
  finaleCard.classList.remove("visible");
  finaleCard.setAttribute("aria-hidden", "true");
  introCard.classList.add("visible");
  introCard.setAttribute("aria-hidden", "false");
  playButton.textContent = "Start reisen";
  viewer.camera.setView({
    destination: C.Cartesian3.fromDegrees(18, 30, 28_000_000),
    orientation: {
      heading: 0,
      pitch: C.Math.toRadians(-90),
      roll: 0,
    },
  });
}

document.querySelector("#previousButton").addEventListener("click", () => {
  playing = false;
  playButton.textContent = "Fortsett";
  showStop(currentIndex - 1);
});

document.querySelector("#nextButton").addEventListener("click", () => {
  playing = false;
  playButton.textContent = "Fortsett";
  showStop(currentIndex + 1);
});

modeButton.addEventListener("click", () => {
  automaticMode = !automaticMode;
  modeButton.textContent = automaticMode ? "Auto" : "Manuell";
  revealControls();
});

speedSelect.addEventListener("change", () => {
  speedMultiplier = Number(speedSelect.value);
  revealControls();
});

themeButton.addEventListener("click", () => {
  applyMapTheme(mapTheme === "light" ? "dark" : "light");
  revealControls();
});

fullscreenButton.addEventListener("click", async () => {
  if (document.fullscreenElement) {
    await document.exitFullscreen();
  } else {
    await document.documentElement.requestFullscreen();
  }
  fullscreenButton.textContent = document.fullscreenElement
    ? "Avslutt fullskjerm"
    : "Fullskjerm";
  revealControls();
});

document.querySelector("#overviewButton").addEventListener("click", showOverview);
playButton.addEventListener("click", playJourney);
introButton.addEventListener("click", () => {
  destinationCard.classList.remove("changing");
  playJourney();
});

updateCard(0);
applyMapTheme(mapTheme);
showIntro();
revealControls();
