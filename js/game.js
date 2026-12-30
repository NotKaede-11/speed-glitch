(function (global) {
  "use strict";

  const SpeedGlitch = global.SpeedGlitch;
  const ASSETS = SpeedGlitch.ASSETS;
  const DIFFICULTY = SpeedGlitch.DIFFICULTY;
  const CARS = SpeedGlitch.CARS;
  const STORAGE = SpeedGlitch.STORAGE;
  const Buildings = SpeedGlitch.Buildings;
  const Minimap = SpeedGlitch.Minimap;
  const ArcadeAudio = SpeedGlitch.ArcadeAudio;

  // ------------------------------------------------------------
  // Core gameplay constants (60 FPS timestep, original real-world pacing)
  // ------------------------------------------------------------
  const width = 1280;
  const halfWidth = width / 2;
  const height = 720;
  const roadW = 4000;
  const segL = 200;
  const camD = 0.2;
  const H = 1500;
  const N = 70;

  const maxSpeed = 200;
  const accel = 38;
  const breaking = -80;
  const decel = -40;
  const maxOffSpeed = 40;
  const offDecel = -70;
  const enemy_speed = 8;
  const hitSpeed = 20;

  const LANE = {
    A: -2.3,
    B: -0.5,
    C: 1.2,
  };

  const mapLength = 15000;
  const BASE_FPS = 25;
  const targetFrameRate = 1000 / 60;

  // Speed Glitch Boost & Near-Miss tuning
  const BOOST_MIN_START = 25;
  const BOOST_SPEED_MULT = 1.28;
  const BOOST_ACCEL_MULT = 1.65;
  const BOOST_DRAIN_PER_SEC = 32;
  const BOOST_CHARGE_PER_SEC = 10.5;
  const BOOST_NEAR_MISS_GAIN = 22;
  const NEAR_MISS_BASE_BONUS = 150;
  const NEAR_MISS_MIN_SPEED_RATIO = 0.6;
  const NEAR_MISS_MAX_LAT_DIST = 1.55;
  const CRASH_SHAKE_DURATION = 0.15;
  const CRASH_FLASH_DURATION = 0.12;
  const CRASH_INVULN_DURATION = 0.8;

  // ------------------------------------------------------------
  // DOM references
  // ------------------------------------------------------------
  const gameEl = document.getElementById("game");
  const cabinetViewportEl = document.getElementById("cabinetViewport");
  const controlsBarEl = document.getElementById("controls");
  const roadEl = document.getElementById("road");
  const cloudEl = document.getElementById("cloud");
  const heroEl = document.getElementById("hero");
  const fxCanvasEl = document.getElementById("fx-canvas");
  const fxCtx = fxCanvasEl ? fxCanvasEl.getContext("2d") : null;
  const difficultySelectEl = document.getElementById("difficultySelect");
  const hud = SpeedGlitch.HUD.create();

  // ------------------------------------------------------------
  // Helpers
  // ------------------------------------------------------------
  const timestamp = () => Date.now();
  const accelerate = (v, a, dt) => v + a * dt;
  const clamp = (val, min, max) => Math.max(min, Math.min(val, max));
  const isCollide = (x1, w1, x2, w2) => (x1 - x2) ** 2 <= (w2 + w1) ** 2;

  function getRand(min, max) {
    return (Math.random() * (max - min) + min) | 0;
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function drawQuad(element, layer, color, x1, y1, w1, x2, y2, w2) {
    element.style.zIndex = layer;
    element.style.background = color;
    element.style.top = y2 + "px";
    element.style.left = x1 - w1 / 2 - w1 + "px";
    element.style.width = w1 * 3 + "px";
    element.style.height = y1 - y2 + "px";

    const leftOffset = w1 + x2 - x1 + Math.abs(w2 / 2 - w1 / 2);
    element.style.clipPath = `polygon(${leftOffset}px 0, ${
      leftOffset + w2
    }px 0, 66.66% 100%, 33.33% 100%)`;
  }

  // ------------------------------------------------------------
  // Entities
  // ------------------------------------------------------------
  class Line {
    constructor() {
      this.x = 0;
      this.y = 0;
      this.z = 0;

      this.X = 0;
      this.Y = 0;
      this.W = 0;

      this.curve = 0;
      this.scale = 0;

      this.elements = [];
      this.special = null;

      this.isCity = false;
      this.isDesert = false;
      this.isCoastal = false;

      this.buildingSprite = null;
      this.buildingOffset = 0;
    }

    project(camX, camY, camZ) {
      this.scale = camD / (this.z - camZ);
      this.X = (1 + this.scale * (this.x - camX)) * halfWidth;
      this.Y = Math.ceil(((1 - this.scale * (this.y - camY)) * height) / 2);
      this.W = this.scale * roadW * halfWidth;
    }

    clearSprites() {
      for (const e of this.elements) {
        e.style.background = "transparent";
      }
    }

    drawSprite(depth, layer, sprite, offset) {
      if (sprite && sprite.draw) {
        const seed =
          sprite._fixedSeed !== undefined
            ? sprite._fixedSeed
            : depth * 1000 + Math.abs(offset) * 100;
        sprite = Buildings.renderBuildingToImage(
          sprite.draw,
          sprite.width,
          sprite.height,
          seed
        );
      }

      if (!sprite || !sprite.src) return;

      let destX = this.X + this.scale * halfWidth * offset;
      let destY = this.Y + 4;
      const destW = (sprite.width * this.W) / 265;
      const destH = (sprite.height * this.W) / 265;

      if (this.Y > height || destY > height) return;

      destX += destW * offset;
      destY += destH * -1;

      const obj = layer instanceof Element ? layer : this.elements[layer + 6];
      obj.style.background = `url('${sprite.src}') no-repeat`;
      obj.style.backgroundSize = `${destW}px ${destH}px`;
      obj.style.left = destX + "px";
      obj.style.top = destY + "px";
      obj.style.width = destW + "px";
      obj.style.height = destH + "px";
      obj.style.zIndex = depth;
      obj.style.opacity = "1.0";
    }
  }

  class Car {
    constructor(pos, type, lane) {
      this.pos = pos;
      this.type = type;
      this.lane = lane;
      this.isActive = false;
      this.speedMultiplier = 1.0;

      this.currentLaneX = lane;
      this.targetLaneX = null;
      this.isChangingLane = false;
      this.laneChangeCooldown = 0;
      this.collided = false;
      this.nearMissed = false;
      this.inPassZone = false;
      this.minPassLatDist = Infinity;
      this.prevSignedDiff = null;

      const element = document.createElement("div");
      roadEl.appendChild(element);
      this.element = element;
    }
  }

  // ------------------------------------------------------------
  // Game State
  // ------------------------------------------------------------
  let currentDifficulty = DIFFICULTY.MEDIUM;
  let selectedCar = STORAGE.getSelectedCar();
  let selectedDifficultyIndex = 1;

  let then = timestamp();
  let accumulatedTime = 0;
  let lastSpawnTime = 0;

  let inGame = false;
  let isPaused = false;
  let isCountingDown = false;
  let pauseStartedAt = 0;
  let start = 0;
  let playerX = 0;
  let speed = 0;
  let scoreVal = 0;
  let pos = 0;
  let cloudOffset = 0;
  let sectionProg = 0;
  let mapIndex = 0;
  let lastEndPos = -1;
  let countdown = 180;
  let laneChangeInProgressGlobally = false;
  let raceFinishedOrOver = false;

  // Game-feel state
  let currentTilt = 0;
  let boostCharge = 30;
  let isBoosting = false;
  let wasBoosting = false;
  let invulnTimer = 0;
  let shakeTimer = 0;
  let flashTimer = 0;
  let fxPhase = 0;

  // Analytics & streak state
  let crashCount = 0;
  let topSpeed = 0;
  let speedSum = 0;
  let speedReadings = 0;
  let nearMissStreak = 0;
  let bestNearMissStreak = 0;

  const lines = [];
  let cars = [];
  const KEYS = {};

  const audio = new ArcadeAudio({
    autoTheme: true,
    onMuteChange: (muted) => hud.updateMuteUI(muted),
  });

  // ------------------------------------------------------------
  // Edge Speed Lines & Glitch Boost Pulse FX Canvas
  // ------------------------------------------------------------
  function renderSpeedFX(intensity, boosting, dt) {
    if (!fxCtx || !fxCanvasEl) return;
    fxCtx.clearRect(0, 0, width, height);
    if (intensity <= 0.02 && !boosting) return;

    fxPhase += dt * (boosting ? 26 : 16);

    const lineCount = boosting ? 20 : 12;
    fxCtx.save();
    fxCtx.lineCap = "round";

    for (let i = 0; i < lineCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const laneIdx = Math.floor(i / 2);
      const t = ((fxPhase * 0.45 + laneIdx * 0.37) % 1 + 1) % 1;
      const yNorm = ((laneIdx * 0.19 + 0.12) % 0.76) + 0.12;
      const y = yNorm * height;

      const innerX = side < 0 ? 185 - t * 120 : width - 185 + t * 120;
      const length = (boosting ? 115 : 70) + t * 90;
      const outerX = innerX + side * length;

      const alpha = (1 - Math.abs(t - 0.5) * 1.6) * (boosting ? 0.55 : intensity * 0.32);
      if (alpha <= 0.02) continue;

      if (boosting) {
        fxCtx.strokeStyle =
          i % 3 === 0
            ? `rgba(255, 59, 212, ${alpha.toFixed(3)})`
            : `rgba(37, 216, 177, ${alpha.toFixed(3)})`;
        fxCtx.lineWidth = 2.4;
      } else {
        fxCtx.strokeStyle = `rgba(232, 246, 255, ${alpha.toFixed(3)})`;
        fxCtx.lineWidth = 1.7;
      }

      fxCtx.beginPath();
      fxCtx.moveTo(innerX, y);
      fxCtx.lineTo(outerX, y + (yNorm - 0.5) * 18);
      fxCtx.stroke();
    }

    // Crisp retro cyan/magenta glitch-edge bars during Speed Glitch Boost
    if (boosting) {
      const pulse = 0.16 + 0.1 * Math.sin(fxPhase * 1.4);
      const leftGrad = fxCtx.createLinearGradient(0, 0, 56, 0);
      leftGrad.addColorStop(0, `rgba(37, 216, 177, ${pulse.toFixed(3)})`);
      leftGrad.addColorStop(1, "rgba(37, 216, 177, 0)");
      fxCtx.fillStyle = leftGrad;
      fxCtx.fillRect(0, 0, 56, height);

      const rightGrad = fxCtx.createLinearGradient(width, 0, width - 56, 0);
      rightGrad.addColorStop(0, `rgba(255, 59, 212, ${pulse.toFixed(3)})`);
      rightGrad.addColorStop(1, "rgba(255, 59, 212, 0)");
      fxCtx.fillStyle = rightGrad;
      fxCtx.fillRect(width - 56, 0, 56, height);
    }

    fxCtx.restore();
  }

  // ------------------------------------------------------------
  // Responsive Cabinet Scaling (zero overflow on all desktop viewports)
  // ------------------------------------------------------------
  function fitCabinet() {
    if (!cabinetViewportEl || !gameEl) return;
    const padX = 48;
    const padY = 42;
    const controlsHeight = controlsBarEl ? controlsBarEl.offsetHeight + 14 : 54;

    const availW = Math.max(320, global.innerWidth - padX);
    const availH = Math.max(240, global.innerHeight - padY - controlsHeight);
    const scale = Math.min(availW / width, availH / height, 1.05);

    cabinetViewportEl.style.width = `${Math.floor(width * scale)}px`;
    cabinetViewportEl.style.height = `${Math.floor(height * scale)}px`;
    gameEl.style.transform = `scale(${scale})`;
  }

  // ------------------------------------------------------------
  // Track Generation (preserved verbatim)
  // ------------------------------------------------------------
  function genMap() {
    const generated = [];
    let inCity = false;
    let cityLength = 0;
    let inDesert = false;
    let desertLength = 0;
    let inCoastal = false;
    let coastalLength = 0;

    let i = 0;
    for (; i < mapLength; i += getRand(0, 50)) {
      if (!inCity && !inDesert && !inCoastal && Math.random() > 0.85) {
        inCoastal = true;
        coastalLength = getRand(1200, 1800);
      } else if (!inCity && !inDesert && !inCoastal && Math.random() > 0.8) {
        inCity = true;
        cityLength = getRand(800, 1500);
      } else if (!inCity && !inDesert && !inCoastal && Math.random() > 0.75) {
        inDesert = true;
        desertLength = getRand(1000, 2000);
      }

      if (inCity && cityLength <= 0) inCity = false;
      if (inDesert && desertLength <= 0) inDesert = false;
      if (inCoastal && coastalLength <= 0) inCoastal = false;

      if (inCity) cityLength -= getRand(300, 600);
      if (inDesert) desertLength -= getRand(300, 600);
      if (inCoastal) coastalLength -= getRand(300, 600);

      const section = {
        from: i,
        to: (i = i + getRand(300, 600)),
        isCity: inCity,
        isDesert: inDesert,
        isCoastal: inCoastal,
      };

      let randHeight = getRand(-2, 2);
      let randCurve = getRand(5, 25) * (Math.random() >= 0.5 ? 1 : -1);
      const randInterval = getRand(30, 50);

      if (inCity) {
        randCurve = getRand(1, 10) * (Math.random() >= 0.5 ? 1 : -1);
        randHeight = getRand(-1, 1);
      } else if (inDesert) {
        randCurve = getRand(10, 30) * (Math.random() >= 0.5 ? 1 : -1);
        randHeight = getRand(-3, 3);
      }

      if (Math.random() > 0.92) {
        Object.assign(section, {
          curve: () => randCurve,
          height: () => randHeight,
        });
      } else if (Math.random() > 0.92) {
        Object.assign(section, {
          curve: () => 0,
          height: (idx) => Math.sin(idx / randInterval) * 500,
        });
      } else if (Math.random() > 0.92) {
        Object.assign(section, {
          curve: () => 0,
          height: () => randHeight,
        });
      } else {
        Object.assign(section, {
          curve: () => randCurve,
          height: () => 0,
        });
      }

      generated.push(section);
    }

    generated.push({
      from: i,
      to: i + N,
      curve: () => 0,
      height: () => 0,
      special: ASSETS.IMAGE.FINISH,
    });
    generated.push({ from: Infinity });
    return generated;
  }

  const map = genMap();

  // ------------------------------------------------------------
  // Car Application
  // ------------------------------------------------------------
  function applySelectedCar() {
    selectedCar = STORAGE.getSelectedCar();
    const currentCarData = CARS[selectedCar] || CARS.hero;
    if (!heroEl) return;

    heroEl.style.backgroundImage = `url('${currentCarData.img}')`;
    heroEl.style.backgroundRepeat = "no-repeat";
    heroEl.style.width = `${ASSETS.IMAGE.HERO.width}px`;
    heroEl.style.height = `${ASSETS.IMAGE.HERO.height}px`;

    const playerIcon = hud.els.progressPlayerIcon;

    if (currentCarData.isSpriteSheet) {
      const baseWidth = ASSETS.IMAGE.HERO.width;
      const baseHeight = ASSETS.IMAGE.HERO.height;
      heroEl.style.backgroundSize = `${baseWidth * 3}px ${baseHeight}px`;
      heroEl.style.backgroundPosition = `-${baseWidth}px 0`;
    } else {
      heroEl.style.backgroundSize = "contain";
      heroEl.style.backgroundPosition = "center";
    }

    if (playerIcon) {
      playerIcon.style.backgroundImage = `url('${currentCarData.previewImg}')`;
      playerIcon.style.backgroundSize = "contain";
      playerIcon.style.backgroundPosition = "center";
      playerIcon.style.backgroundRepeat = "no-repeat";
    }
  }

  // ------------------------------------------------------------
  // Difficulty & Race Lifecycle
  // ------------------------------------------------------------
  function updateDifficultyHighlight() {
    const options = document.querySelectorAll(".difficulty-option");
    options.forEach((opt, index) => {
      opt.classList.toggle("selected", index === selectedDifficultyIndex);
      opt.setAttribute(
        "aria-pressed",
        String(index === selectedDifficultyIndex)
      );
    });
  }

  function openDifficultySelect() {
    if (inGame || isCountingDown) return;
    audio.unlock();
    audio.play("select");
    raceFinishedOrOver = false;
    selectedDifficultyIndex =
      SpeedGlitch.DIFFICULTY_LIST.indexOf(currentDifficulty);
    if (selectedDifficultyIndex < 0) selectedDifficultyIndex = 1;
    hud.showDifficultyScreen();
    updateDifficultyHighlight();
  }

  function startRaceImmediate() {
    isCountingDown = false;
    if (isPaused) {
      isPaused = false;
      hud.setPaused(false);
    }

    reset();
    hud.setDifficultyBadge(currentDifficulty);
    roadEl.style.opacity = "1";
    heroEl.style.display = "block";
    hud.showGameplayHUD();
    hud.updateBoost(boostCharge, false, BOOST_MIN_START);
    Minimap.setVisible(true);
    hud.updateProgress(0, mapLength, true);
    audio.play("beep", 500);
    start = timestamp();
    lastSpawnTime = start;
    inGame = true;
    raceFinishedOrOver = false;
    if (gameEl) gameEl.focus({ preventScroll: true });
  }

  function startRaceWithCountdown(difficulty) {
    if (isCountingDown) return;
    currentDifficulty = difficulty || currentDifficulty;
    hud.setDifficultyBadge(currentDifficulty);
    isCountingDown = true;

    if (difficultySelectEl) difficultySelectEl.style.display = "none";

    sleep(0)
      .then(() => {
        hud.renderCountdown(3);
        audio.play("beep");
        return sleep(1000);
      })
      .then(() => {
        hud.renderCountdown(2);
        audio.play("beep");
        return sleep(1000);
      })
      .then(() => {
        hud.renderCountdown(1);
        audio.play("beep");
        return sleep(1000);
      })
      .then(() => {
        if (!isCountingDown) return;
        startRaceImmediate();
      });
  }

  function togglePause() {
    if (!inGame) return;
    isPaused = !isPaused;
    hud.setPaused(isPaused);
    if (isPaused) {
      pauseStartedAt = timestamp();
      audio.updateEngine(0, maxSpeed, false, false);
      hud.updateProgress(scoreVal, mapLength, false);
      Minimap.setVisible(false);
      if (hud.els.pauseMenu) {
        const resumeBtn = document.getElementById("resumeButton");
        if (resumeBtn) resumeBtn.focus({ preventScroll: true });
      }
    } else {
      const now = timestamp();
      if (pauseStartedAt > 0) {
        start += now - pauseStartedAt;
        lastSpawnTime += now - pauseStartedAt;
      }
      then = now;
      hud.updateProgress(scoreVal, mapLength, true);
      Minimap.setVisible(true);
      if (gameEl) gameEl.focus({ preventScroll: true });
    }
  }

  function returnToTitleMenu() {
    isCountingDown = false;
    if (isPaused) {
      isPaused = false;
      hud.setPaused(false);
    }
    reset();
  }

  function reset() {
    inGame = false;
    isPaused = false;
    raceFinishedOrOver = false;
    hud.setPaused(false);

    start = timestamp();
    lastSpawnTime = start;
    countdown = 180;

    playerX = 0;
    speed = 0;
    scoreVal = 0;

    pos = 0;
    cloudOffset = 0;
    sectionProg = 0;
    mapIndex = 0;
    lastEndPos = -1;

    currentTilt = 0;
    boostCharge = 30;
    isBoosting = false;
    wasBoosting = false;
    invulnTimer = 0;
    shakeTimer = 0;
    flashTimer = 0;
    fxPhase = 0;

    crashCount = 0;
    topSpeed = 0;
    speedSum = 0;
    speedReadings = 0;
    nearMissStreak = 0;
    bestNearMissStreak = 0;
    laneChangeInProgressGlobally = false;

    for (const line of lines) {
      line.curve = 0;
      line.y = 0;
      line.special = null;
      line.isCity = false;
      line.isDesert = false;
      line.isCoastal = false;
    }

    for (const section of map) {
      for (let i = section.from; i < section.to; i++) {
        if (i >= 0 && i < mapLength) {
          const line = lines[i % N];
          if (section.isCity) line.isCity = true;
          if (section.isDesert) line.isDesert = true;
          if (section.isCoastal) line.isCoastal = true;
          if (section.curve) line.curve = section.curve(i - section.from);
          if (section.height) line.y = section.height(i - section.from);
        }
      }
    }

    for (const car of cars) {
      car.isActive = false;
      car.collided = false;
      car.nearMissed = false;
      car.inPassZone = false;
      car.minPassLatDist = Infinity;
      car.prevSignedDiff = null;
      car.element.style.background = "transparent";
    }

    roadEl.style.opacity = "0.4";
    roadEl.style.transform = "";
    heroEl.classList.remove("blur", "is-invulnerable");
    cloudEl.style.backgroundImage = `url('${ASSETS.IMAGE.SKY.src}')`;
    cloudEl.setAttribute("data-background", "cloud");
    audio.updateEngine(0, maxSpeed, false, false);
    renderSpeedFX(0, false, 0);
    hud.updateBoost(boostCharge, false, BOOST_MIN_START);
    Minimap.setVisible(false);
    hud.updateProgress(0, mapLength, false);
    hud.showTitleScreen();
    applySelectedCar();
  }

  // ------------------------------------------------------------
  // NPC Spawning (preserved verbatim, with nearMissed reset)
  // ------------------------------------------------------------
  function spawnSingleCar(
    speedMultiplier,
    playerSegmentIndex,
    spawnOffset = 0,
    returnRefOnly = false
  ) {
    const inactiveCars = cars.filter((c) => !c.isActive);
    if (inactiveCars.length === 0) return null;

    const activeCars = cars.filter((c) => c.isActive);
    const laneInfo = new Map();

    activeCars.forEach((car) => {
      const isReversed = car.type.isReversed || false;
      const segmentIndex = car.pos | 0;
      laneInfo.set(car.lane, {
        isReversed,
        position: car.pos,
        segmentIndex,
      });
    });

    const activeCarTypes = new Set(activeCars.map((c) => c.type));
    const carTypes = [
      ASSETS.IMAGE.CAR,
      ASSETS.IMAGE.NPC_FIRST_FRONT,
      ASSETS.IMAGE.NPC_SECOND_FRONT,
      ASSETS.IMAGE.NPC_THIRD_FRONT,
    ];
    const availableCarTypes = carTypes.filter(
      (type) => !activeCarTypes.has(type)
    );
    const carPool = availableCarTypes.length > 0 ? availableCarTypes : carTypes;
    const selectedCarType = carPool[Math.floor(Math.random() * carPool.length)];
    const isNewCarReversed = selectedCarType.isReversed || false;

    const newCarSpawnPos = (playerSegmentIndex + N - 5 + Math.random() * 3) % N;
    const newCarSegmentIndex = newCarSpawnPos | 0;

    const availableLanes = Object.values(LANE).filter((lane) => {
      if (!laneInfo.has(lane)) return true;
      const { isReversed, segmentIndex } = laneInfo.get(lane);
      if (isReversed !== isNewCarReversed) return false;

      let minSafeDistance;
      switch (currentDifficulty) {
        case DIFFICULTY.EASY:
          minSafeDistance = 12;
          break;
        case DIFFICULTY.MEDIUM:
          minSafeDistance = 8;
          break;
        case DIFFICULTY.HARD:
          minSafeDistance = 6;
          break;
        default:
          minSafeDistance = 10;
      }
      const segmentDistance = Math.abs(segmentIndex - newCarSegmentIndex);
      const wrappedDistance = Math.min(segmentDistance, N - segmentDistance);
      return wrappedDistance > minSafeDistance;
    });

    if (availableLanes.length === 0) return null;

    const carToSpawn = inactiveCars[0];
    carToSpawn.lane =
      availableLanes[Math.floor(Math.random() * availableLanes.length)];
    carToSpawn.type = selectedCarType;

    const speedVariation = (Math.random() - 0.5) * 0.1;
    if (selectedCarType.isReversed) {
      carToSpawn.speedMultiplier =
        -speedMultiplier * 0.5 * (1 + speedVariation);
    } else {
      carToSpawn.speedMultiplier = speedMultiplier * (1 + speedVariation);
    }

    let spawnSegmentOffset = isNewCarReversed
      ? N - 5 + Math.random() * 3
      : N - 8 + Math.random() * 3;
    spawnSegmentOffset += spawnOffset * 2;

    carToSpawn.pos = (playerSegmentIndex + spawnSegmentOffset) % N;
    carToSpawn.currentLaneX = carToSpawn.lane;
    carToSpawn.targetLaneX = null;
    carToSpawn.isChangingLane = false;
    carToSpawn.laneChangeCooldown = getRand(3, 6);
    carToSpawn.collided = false;
    carToSpawn.nearMissed = false;
    carToSpawn.inPassZone = false;
    carToSpawn.minPassLatDist = Infinity;
    carToSpawn.prevSignedDiff = null;
    carToSpawn.isActive = !returnRefOnly;

    if (carToSpawn.isActive && carToSpawn.element) {
      carToSpawn.element.style.background = "";
    }

    return returnRefOnly ? carToSpawn : true;
  }

  function spawnCarPair(
    speedMultiplier,
    playerSegmentIndex,
    returnRefOnly = false
  ) {
    const inactiveCars = cars.filter((c) => !c.isActive);
    if (inactiveCars.length < 2) return null;

    const allLanes = Object.values(LANE);
    if (allLanes.length < 2) return null;

    const carTypes = [
      ASSETS.IMAGE.CAR,
      ASSETS.IMAGE.NPC_FIRST_FRONT,
      ASSETS.IMAGE.NPC_SECOND_FRONT,
      ASSETS.IMAGE.NPC_THIRD_FRONT,
    ];

    const randomIndex = Math.floor(Math.random() * carTypes.length);
    const carType1 = carTypes[randomIndex];
    carTypes.splice(randomIndex, 1);
    const carType2 = carTypes[Math.floor(Math.random() * carTypes.length)];

    const isFirstCarReversed = carType1.isReversed || false;
    const isSecondCarReversed = carType2.isReversed || false;

    let lane1;
    let lane2;

    if (isFirstCarReversed !== isSecondCarReversed || Math.random() > 0.5) {
      const lane1Index = Math.floor(Math.random() * allLanes.length);
      let lane2Index = Math.floor(Math.random() * (allLanes.length - 1));
      if (lane2Index >= lane1Index) lane2Index++;
      lane1 = allLanes[lane1Index];
      lane2 = allLanes[lane2Index];
    } else {
      const laneIndex = Math.floor(Math.random() * allLanes.length);
      lane1 = lane2 = allLanes[laneIndex];
    }

    const car1 = inactiveCars[0];
    const car2 = inactiveCars[1];

    const pos1 = (playerSegmentIndex + N - 5 + Math.random()) % N;
    const pos2 = (playerSegmentIndex + N - 8 + Math.random()) % N;

    car1.lane = lane1;
    car1.type = carType1;
    const speedVariation1 = (Math.random() - 0.5) * 0.1;
    car1.speedMultiplier = carType1.isReversed
      ? -speedMultiplier * 0.5 * (1 + speedVariation1)
      : speedMultiplier * (1 + speedVariation1);
    car1.pos = pos1;
    car1.currentLaneX = car1.lane;
    car1.targetLaneX = null;
    car1.isChangingLane = false;
    car1.laneChangeCooldown = getRand(3, 6);
    car1.collided = false;
    car1.nearMissed = false;
    car1.inPassZone = false;
    car1.minPassLatDist = Infinity;
    car1.prevSignedDiff = null;

    car2.lane = lane2;
    car2.type = carType2;
    const speedVariation2 = (Math.random() - 0.5) * 0.1;
    car2.speedMultiplier = carType2.isReversed
      ? -speedMultiplier * 0.5 * (1 + speedVariation2)
      : speedMultiplier * (1 + speedVariation2);
    car2.pos = pos2;
    car2.currentLaneX = car2.lane;
    car2.targetLaneX = null;
    car2.isChangingLane = false;
    car2.laneChangeCooldown = getRand(4, 7);
    car2.collided = false;
    car2.nearMissed = false;
    car2.inPassZone = false;
    car2.minPassLatDist = Infinity;
    car2.prevSignedDiff = null;

    car1.isActive = !returnRefOnly;
    car2.isActive = !returnRefOnly;

    if (car1.isActive && car1.element) car1.element.style.background = "";
    if (car2.isActive && car2.element) car2.element.style.background = "";

    return returnRefOnly ? [car1, car2] : true;
  }

  // ------------------------------------------------------------
  // Main 60 FPS Simulation & Render Step
  // ------------------------------------------------------------
  function update(step) {
    if (isPaused) return;

    // Frame-rate independent road advance (matches original 25 FPS real-world speed)
    pos += speed * (step * BASE_FPS);
    while (pos >= N * segL) pos -= N * segL;
    while (pos < 0) pos += N * segL;

    const startPos = (pos / segL) | 0;
    const endPos = (startPos + N - 1) % N;

    scoreVal += speed * step;
    if (inGame) countdown -= step;

    // Tick crash timers
    if (invulnTimer > 0) {
      invulnTimer = Math.max(0, invulnTimer - step);
    }
    if (shakeTimer > 0) {
      shakeTimer = Math.max(0, shakeTimer - step);
    }
    if (flashTimer > 0) {
      flashTimer = Math.max(0, flashTimer - step);
    }

    const currentCarStats = CARS[selectedCar] || CARS.hero;
    const carSpeed = currentCarStats.speed;
    const carHandling = currentCarStats.handling;
    const carDrift = currentCarStats.drift;
    const baseMaxSpeed = maxSpeed * carSpeed;
    const boostMaxSpeed = baseMaxSpeed * BOOST_SPEED_MULT;

    const steeringLeft = Boolean(KEYS.ArrowLeft || KEYS.KeyA);
    const steeringRight = Boolean(KEYS.ArrowRight || KEYS.KeyD);
    const isSteering = steeringLeft || steeringRight;
    const boostKeyHeld = Boolean(
      KEYS.Space || KEYS.ShiftLeft || KEYS.ShiftRight
    );

    // Speed Glitch Boost activation & charging
    if (inGame && boostKeyHeld && speed > 20) {
      if (isBoosting) {
        if (boostCharge <= 0) {
          isBoosting = false;
        }
      } else if (boostCharge >= BOOST_MIN_START) {
        isBoosting = true;
      }
    } else {
      isBoosting = false;
    }

    if (isBoosting && !wasBoosting) {
      audio.play("boost");
    }
    wasBoosting = isBoosting;

    const isOffRoad = Math.abs(playerX) > 0.55;
    if (inGame) {
      if (isBoosting) {
        boostCharge = Math.max(0, boostCharge - BOOST_DRAIN_PER_SEC * step);
        if (boostCharge <= 0) isBoosting = false;
      } else if (!isOffRoad && speed > baseMaxSpeed * 0.55) {
        const isOnCurve = Math.abs(lines[startPos].curve) >= 4;
        const cornerMult = isOnCurve && isSteering ? carDrift * 1.35 : 1.0;
        boostCharge = Math.min(
          100,
          boostCharge + BOOST_CHARGE_PER_SEC * cornerMult * step
        );
      }
    }

    // Curve centrifugal pull — higher carDrift carves bends more tightly
    playerX -= ((lines[startPos].curve / 5000) * step * speed) / carDrift;

    // Acceleration / Braking / Passive Coasting
    if (inGame && (KEYS.ArrowUp || KEYS.KeyW || isBoosting)) {
      const activeAccel = isBoosting
        ? accel * carSpeed * BOOST_ACCEL_MULT
        : accel * carSpeed;
      speed = accelerate(speed, activeAccel, step);
    } else if (KEYS.ArrowDown || KEYS.KeyS) {
      speed = accelerate(speed, breaking * carHandling, step);
    } else {
      // Passive coasting is independent of carHandling
      speed = accelerate(speed, decel, step);
    }

    // Off-road deceleration — higher carDrift recovers better off-road
    if (isOffRoad && speed >= maxOffSpeed) {
      speed = accelerate(speed, offDecel / carDrift, step);
    }

    // Smooth cap: when boost ends above baseMaxSpeed, bleed down smoothly instead of snapping
    if (isBoosting) {
      speed = clamp(speed, 0, boostMaxSpeed);
    } else if (speed > baseMaxSpeed) {
      speed = Math.max(baseMaxSpeed, speed + decel * 1.4 * step);
    } else {
      speed = clamp(speed, 0, baseMaxSpeed);
    }

    // Steering scaled by carHandling
    if (steeringRight) {
      playerX += 0.007 * step * (speed > 0 ? speed : 10) * carHandling;
    } else if (steeringLeft) {
      playerX -= 0.007 * step * (speed > 0 ? speed : 10) * carHandling;
    }

    playerX = clamp(playerX, -3, 3);

    // Hero 3-frame turn sprite vs single-sprite smooth ±3° body lean
    let targetTilt = 0;
    if (currentCarStats.isSpriteSheet) {
      const baseW = ASSETS.IMAGE.HERO.width;
      if (steeringLeft && speed > 5) {
        heroEl.style.backgroundPosition = "0 0";
        targetTilt = -1.2;
      } else if (steeringRight && speed > 5) {
        heroEl.style.backgroundPosition = `-${baseW * 2}px 0`;
        targetTilt = 1.2;
      } else {
        heroEl.style.backgroundPosition = `-${baseW}px 0`;
        targetTilt = 0;
      }
    } else {
      const speedFactor = clamp(speed / 70, 0.25, 1);
      if (steeringRight) targetTilt = 3.0 * speedFactor;
      else if (steeringLeft) targetTilt = -3.0 * speedFactor;
      else targetTilt = 0;
    }

    currentTilt += (targetTilt - currentTilt) * Math.min(1, step * 14);

    if (speed > baseMaxSpeed * 0.9 || isBoosting) {
      heroEl.classList.add("blur");
    } else {
      heroEl.classList.remove("blur");
    }

    // Invulnerability flicker blink after crash
    if (invulnTimer > 0) {
      heroEl.classList.add("is-invulnerable");
      const blinkOn = Math.floor(invulnTimer * 18) % 2 === 0;
      heroEl.style.opacity = blinkOn ? "0.35" : "1";
    } else {
      heroEl.classList.remove("is-invulnerable");
      heroEl.style.opacity = "1";
    }

    const currentScale = currentCarStats.scale || 1.4;
    if (heroEl) {
      heroEl.style.transform = `translateX(-50%) scale(${currentScale}) rotateZ(${currentTilt.toFixed(
        2
      )}deg)`;
    }

    // Screen shake & impact flash
    if (shakeTimer > 0) {
      const mag = (shakeTimer / CRASH_SHAKE_DURATION) * 7;
      const sx = ((Math.random() * 2 - 1) * mag).toFixed(1);
      const sy = ((Math.random() * 2 - 1) * mag).toFixed(1);
      roadEl.style.transform = `translate(${sx}px, ${sy}px)`;
    } else if (roadEl.style.transform) {
      roadEl.style.transform = "";
    }

    hud.setImpactFlash(
      flashTimer > 0 ? (flashTimer / CRASH_FLASH_DURATION) * 0.38 : 0
    );

    // NPC spawning
    const now = timestamp();
    const timeSinceLastSpawn = (now - lastSpawnTime) / 1000;
    let minInterval = 2.0;
    let intervalVariance = 0.5;
    let pairChance = 0.0;
    let enemySpeedMult = 1.0;
    let maxActiveCars = 2;

    switch (currentDifficulty) {
      case DIFFICULTY.EASY:
        minInterval = 3.5;
        intervalVariance = 1.0;
        pairChance = 0.1;
        enemySpeedMult = 0.7;
        maxActiveCars = 2;
        break;
      case DIFFICULTY.MEDIUM:
        minInterval = 1.8;
        intervalVariance = 0.6;
        pairChance = 0.4;
        enemySpeedMult = 1.0;
        maxActiveCars = 3;
        break;
      case DIFFICULTY.HARD:
        minInterval = 0.8;
        intervalVariance = 0.4;
        pairChance = 0.75;
        enemySpeedMult = 1.5;
        maxActiveCars = 4;
        break;
    }

    let actualInterval = minInterval + Math.random() * intervalVariance;
    const activeCars = cars.filter((c) => c.isActive);
    const canSpawn = timeSinceLastSpawn > actualInterval;

    if (currentDifficulty !== DIFFICULTY.EASY && scoreVal > 5000) {
      const progressionFactor = Math.min(0.25, (scoreVal - 5000) / 20000);
      actualInterval *= 1 - progressionFactor;
    }

    if (inGame && canSpawn && activeCars.length < maxActiveCars) {
      const spawnedCarRefs = [];
      let spawnType = "single";

      if (currentDifficulty === DIFFICULTY.HARD && scoreVal > 8000) {
        const patternRoll = Math.random();
        if (patternRoll < 0.2 && activeCars.length + 3 <= maxActiveCars) {
          spawnType = "wave";
        } else if (
          activeCars.length + 2 <= maxActiveCars &&
          Math.random() < pairChance
        ) {
          spawnType = "pair";
        }
      } else {
        const canSpawnPair =
          currentDifficulty === DIFFICULTY.EASY
            ? activeCars.length === 0
            : activeCars.length + 2 <= maxActiveCars;
        if (canSpawnPair && Math.random() < pairChance) {
          spawnType = "pair";
        }
      }

      if (spawnType === "wave") {
        let waveSpawnedCount = 0;
        for (
          let i = 0;
          i < 3 && activeCars.length + waveSpawnedCount < maxActiveCars;
          i++
        ) {
          const spawnedCar = spawnSingleCar(
            enemySpeedMult,
            startPos,
            i * 3,
            true
          );
          if (spawnedCar) {
            spawnedCarRefs.push(spawnedCar);
            waveSpawnedCount++;
          }
        }
      } else if (spawnType === "pair") {
        const spawnedPair = spawnCarPair(enemySpeedMult, startPos, true);
        if (spawnedPair) spawnedCarRefs.push(...spawnedPair);
      }

      if (spawnedCarRefs.length === 0 && activeCars.length < maxActiveCars) {
        const spawnedCar = spawnSingleCar(enemySpeedMult, startPos, 0, true);
        if (spawnedCar) spawnedCarRefs.push(spawnedCar);
      }

      let willBlockAllLanes = false;
      if (spawnedCarRefs.length > 0) {
        const combinedCars = [...activeCars, ...spawnedCarRefs];
        const segmentsToCheck = 5;
        const occupiedLanesNearPlayer = new Set();

        for (const car of combinedCars) {
          if (!car.isActive && !spawnedCarRefs.includes(car)) continue;
          const carSegment = car.pos | 0;
          let segmentDiff = carSegment - startPos;
          if (segmentDiff < 0) segmentDiff += N;
          if (segmentDiff >= 0 && segmentDiff < segmentsToCheck) {
            occupiedLanesNearPlayer.add(car.lane);
          }
        }
        if (occupiedLanesNearPlayer.size >= Object.keys(LANE).length) {
          willBlockAllLanes = true;
        }
      }

      if (spawnedCarRefs.length > 0 && !willBlockAllLanes) {
        spawnedCarRefs.forEach((car) => {
          car.isActive = true;
          car.collided = false;
          car.nearMissed = false;
          car.inPassZone = false;
          car.minPassLatDist = Infinity;
          car.prevSignedDiff = null;
          if (car.element) car.element.style.background = "";
        });
        lastSpawnTime = now;

        const currentActiveCars = cars.filter((c) => c.isActive);
        if (currentActiveCars.length >= 2) {
          const carsByLane = {};
          currentActiveCars.forEach((car) => {
            if (!carsByLane[car.lane]) carsByLane[car.lane] = [];
            carsByLane[car.lane].push(car);
          });
          for (const lane in carsByLane) {
            const carsInLane = carsByLane[lane];
            if (carsInLane.length >= 2) {
              const directions = new Set(
                carsInLane.map((c) =>
                  c.speedMultiplier > 0 ? "forward" : "backward"
                )
              );
              if (directions.size > 1) {
                const lastSpawnedCar = carsInLane[carsInLane.length - 1];
                lastSpawnedCar.isActive = false;
                if (lastSpawnedCar.element) {
                  lastSpawnedCar.element.style.background = "transparent";
                }
                lastSpawnTime = now - actualInterval * 0.8 * 1000;
                continue;
              }
              carsInLane.sort((a, b) => a.pos - b.pos);
              for (let i = 0; i < carsInLane.length - 1; i++) {
                const car1 = carsInLane[i];
                const car2 = carsInLane[i + 1];
                let distance = car2.pos - car1.pos;
                if (distance < 0) distance += N;
                if (distance < 10) {
                  car2.isActive = false;
                  if (car2.element) {
                    car2.element.style.background = "transparent";
                  }
                  lastSpawnTime = now - actualInterval * 0.8 * 1000;
                  break;
                }
              }
            }
          }
        }
      } else if (spawnedCarRefs.length > 0 && willBlockAllLanes) {
        spawnedCarRefs.forEach((car) => {
          car.isActive = false;
          if (car.element) car.element.style.background = "transparent";
        });
        lastSpawnTime = now - actualInterval * 0.5 * 1000;
      }
    }

    // Map geometry update (guard special clear so 60 FPS ticks never erase FINISH line)
    const current = map[mapIndex];
    const use = current.from < scoreVal && current.to > scoreVal;
    if (use) sectionProg += speed * step;

    if (endPos !== lastEndPos) {
      lines[endPos].curve = use ? current.curve(sectionProg) : 0;
      lines[endPos].y = use ? current.height(sectionProg) : 0;
      lines[endPos].special = null;
      lastEndPos = endPos;
    }

    if (current.to <= scoreVal) {
      mapIndex++;
      sectionProg = 0;
      lines[endPos].special = map[mapIndex].special || null;
    }

    // Progress bar update
    hud.updateProgress(scoreVal, mapLength, inGame && !isPaused);

    // Win / Lose / Active HUD updates
    if (!inGame) {
      speed = accelerate(speed, breaking, step);
      speed = clamp(speed, 0, maxSpeed);
    } else if (Math.ceil(countdown) <= 0 || lines[startPos].special) {
      const elapsedMs = Math.max(0, timestamp() - start);
      const lapText = hud.formatLapTime(elapsedMs);
      const finished = Boolean(lines[startPos].special && scoreVal > 1000);
      const finalScore = hud.padNumber(scoreVal | 0, 8);
      const avgSpeed =
        speedReadings > 0 ? Math.round(speedSum / speedReadings) : 0;

      const saved = STORAGE.saveRaceResult(currentDifficulty, {
        score: scoreVal,
        lapMs: elapsedMs,
        lapText: lapText,
        finished: finished,
        bestStreak: bestNearMissStreak,
      });

      roadEl.style.opacity = "0.4";
      roadEl.style.transform = "";
      heroEl.classList.remove("blur", "is-invulnerable");
      heroEl.style.opacity = "1";
      isBoosting = false;
      renderSpeedFX(0, false, 0);
      Minimap.setVisible(false);
      hud.updateProgress(scoreVal, mapLength, false);
      hud.showEndScreen();

      const summary = {
        difficulty: currentDifficulty,
        finalScore: finalScore,
        lapText: lapText,
        topSpeed: topSpeed,
        avgSpeed: avgSpeed,
        crashCount: crashCount,
        bestNearMissStreak: bestNearMissStreak,
        record: saved.record,
        isNewRecord: saved.isNewRecord,
        isNewBestLap: saved.isNewBestLap,
        isNewHighScore: saved.isNewHighScore,
      };

      if (finished) {
        audio.play("finish");
        hud.renderFinishOverlay(summary);
      } else {
        audio.play("gameover");
        hud.renderTimeUpOverlay(summary);
      }

      inGame = false;
      raceFinishedOrOver = true;
      audio.updateEngine(0, maxSpeed, false, false);
    } else {
      speedSum += speed;
      speedReadings++;
      if (speed > topSpeed) topSpeed = Math.floor(speed);

      const elapsedMs = Math.max(0, timestamp() - start);
      const lapText = hud.formatLapTime(elapsedMs);

      hud.updateTelemetry({
        countdown: countdown,
        scoreVal: scoreVal,
        lapText: lapText,
        speed: speed,
        maxSpeed: baseMaxSpeed,
        gaugeMaxSpeed: boostMaxSpeed,
        isBoosting: isBoosting,
      });
      hud.updateBoost(boostCharge, isBoosting, BOOST_MIN_START);
    }

    // Engine synth sound
    audio.updateEngine(speed, baseMaxSpeed, inGame && !isPaused, isBoosting);

    // Edge speed lines & boost glitch pulse
    const speedIntensity =
      inGame && speed > baseMaxSpeed * 0.82
        ? clamp((speed - baseMaxSpeed * 0.82) / (baseMaxSpeed * 0.25), 0, 1)
        : 0;
    renderSpeedFX(speedIntensity, inGame && isBoosting, step);

    // Sky parallax & Day -> Sunset -> Night progression
    cloudEl.style.backgroundPosition = `${
      (cloudOffset -= lines[startPos].curve * step * speed * 0.13) | 0
    }px 0`;

    const firstThird = mapLength / 3;
    const secondThird = firstThird * 2;

    if (
      scoreVal > secondThird &&
      cloudEl.getAttribute("data-background") !== "night"
    ) {
      cloudEl.style.backgroundImage = `url('${ASSETS.IMAGE.NIGHT.src}')`;
      cloudEl.setAttribute("data-background", "night");
      cloudEl.style.transition = "background-image 2s ease-in-out";
    } else if (
      scoreVal > firstThird &&
      scoreVal <= secondThird &&
      cloudEl.getAttribute("data-background") !== "sunset"
    ) {
      cloudEl.style.backgroundImage = `url('${ASSETS.IMAGE.SUNSET.src}')`;
      cloudEl.setAttribute("data-background", "sunset");
      cloudEl.style.transition = "background-image 2s ease-in-out";
    } else if (
      scoreVal <= firstThird &&
      cloudEl.getAttribute("data-background") !== "cloud"
    ) {
      cloudEl.style.backgroundImage = `url('${ASSETS.IMAGE.SKY.src}')`;
      cloudEl.setAttribute("data-background", "cloud");
      cloudEl.style.transition = "background-image 2s ease-in-out";
    }

    // Car movement, lane changes, collision, Near-Miss pass evaluation & deactivation
    const playerLaneCoord = playerX * 5 + LANE.B;
    const playerFracSeg = pos / segL;

    function triggerCarCrash(car) {
      car.collided = true;
      speed = hitSpeed;
      isBoosting = false;
      invulnTimer = CRASH_INVULN_DURATION;
      shakeTimer = CRASH_SHAKE_DURATION;
      flashTimer = CRASH_FLASH_DURATION;
      nearMissStreak = 0;

      if (inGame) {
        audio.play("crash");
        audio.play("honk");
        crashCount++;
      }
      if (car.speedMultiplier < 0) {
        playerX += car.currentLaneX > playerLaneCoord ? -0.1 : 0.1;
      }
    }

    function tryAwardNearMiss(car) {
      if (
        !inGame ||
        car.collided ||
        car.nearMissed ||
        !car.inPassZone ||
        invulnTimer > 0 ||
        speed < maxSpeed * NEAR_MISS_MIN_SPEED_RATIO
      ) {
        return;
      }
      if (
        car.minPassLatDist > 1.0 &&
        car.minPassLatDist <= NEAR_MISS_MAX_LAT_DIST
      ) {
        car.nearMissed = true;
        nearMissStreak++;
        if (nearMissStreak > bestNearMissStreak) {
          bestNearMissStreak = nearMissStreak;
        }
        const bonus = NEAR_MISS_BASE_BONUS * nearMissStreak;
        scoreVal += bonus;
        boostCharge = Math.min(100, boostCharge + BOOST_NEAR_MISS_GAIN);
        hud.showNearMiss(bonus, nearMissStreak);
        audio.play("nearmiss", nearMissStreak);
      }
    }

    for (const car of cars) {
      if (!car.isActive) continue;

      car.pos = (car.pos + enemy_speed * car.speedMultiplier * step) % N;
      if (car.pos < 0) car.pos += N;

      const laneChangeSpeed = 2.0;
      car.laneChangeCooldown -= step;

      if (
        !car.isChangingLane &&
        car.laneChangeCooldown <= 0 &&
        currentDifficulty !== DIFFICULTY.EASY
      ) {
        let shouldAttemptChange = false;
        if (currentDifficulty === DIFFICULTY.HARD) {
          shouldAttemptChange = true;
        } else if (currentDifficulty === DIFFICULTY.MEDIUM) {
          shouldAttemptChange = Math.random() < 0.15;
        }

        if (shouldAttemptChange && !laneChangeInProgressGlobally) {
          let possibleLanes = [];
          if (car.lane === LANE.A) possibleLanes.push(LANE.B);
          else if (car.lane === LANE.B) possibleLanes.push(LANE.A, LANE.C);
          else if (car.lane === LANE.C) possibleLanes.push(LANE.B);

          possibleLanes = possibleLanes.filter((targetLane) => {
            const otherCars = cars.filter(
              (otherCar) =>
                otherCar !== car &&
                otherCar.isActive &&
                otherCar.lane === targetLane
            );
            if (otherCars.length === 0) return true;

            const isReversed = car.type.isReversed || false;
            for (const otherCar of otherCars) {
              const otherCarIsReversed = otherCar.type.isReversed || false;
              if (isReversed !== otherCarIsReversed) return false;
              const distance = Math.abs((car.pos | 0) - (otherCar.pos | 0));
              if (distance < 10) return false;
            }
            return true;
          });

          if (possibleLanes.length > 0) {
            car.targetLaneX =
              possibleLanes[Math.floor(Math.random() * possibleLanes.length)];
            car.isChangingLane = true;
            laneChangeInProgressGlobally = true;
          }
        }
        car.laneChangeCooldown = getRand(2, 5);
      }

      if (car.isChangingLane) {
        const direction = Math.sign(car.targetLaneX - car.currentLaneX);
        car.currentLaneX += direction * laneChangeSpeed * step;

        if (Math.abs(car.currentLaneX - car.targetLaneX) < 0.1) {
          car.currentLaneX = car.targetLaneX;
          car.lane = car.targetLaneX;
          car.isChangingLane = false;
          car.targetLaneX = null;
          laneChangeInProgressGlobally = false;
          car.laneChangeCooldown = getRand(4, 8);
        }
      }

      const carSegmentPos = car.pos | 0;
      const playerSegmentPos = startPos;
      const rawDiff = (car.pos - playerFracSeg + N) % N;
      const signedDiff = rawDiff > N / 2 ? rawDiff - N : rawDiff;
      const crossedPlayerPlane =
        car.prevSignedDiff !== null &&
        car.prevSignedDiff >= 0 &&
        signedDiff < 0;
      const latDist = Math.abs(playerLaneCoord - car.currentLaneX);

      // Collision range: exact player segment or immediate crossing (prevents oncoming tunneling)
      let isInCollisionRange = false;
      if (car.speedMultiplier >= 0) {
        isInCollisionRange =
          carSegmentPos === playerSegmentPos || crossedPlayerPlane;
      } else {
        isInCollisionRange =
          carSegmentPos === playerSegmentPos ||
          carSegmentPos === (playerSegmentPos + 1) % N ||
          crossedPlayerPlane;
      }

      // 1. Always evaluate collision FIRST so a crashing car is permanently disqualified from Near-Miss
      if (
        !car.collided &&
        invulnTimer <= 0 &&
        isInCollisionRange &&
        isCollide(playerLaneCoord, 0.5, car.currentLaneX, 0.5)
      ) {
        triggerCarCrash(car);
      } else if (
        !car.collided &&
        (carSegmentPos === playerSegmentPos || crossedPlayerPlane)
      ) {
        // 2. Track closest non-colliding lateral gap ONLY while crossing the player's longitudinal plane
        car.inPassZone = true;
        if (latDist < car.minPassLatDist) {
          car.minPassLatDist = latDist;
        }
      }

      // 3. Award Near-Miss ONLY AFTER the car has completely cleared behind playerSegmentPos
      const clearedBehindPlayer =
        carSegmentPos === (playerSegmentPos - 1 + N) % N ||
        (car.inPassZone && signedDiff < -0.25);

      if (clearedBehindPlayer) {
        tryAwardNearMiss(car);
      }

      car.prevSignedDiff = signedDiff;

      // Deactivate once the car has passed behind the player
      if (carSegmentPos === (playerSegmentPos - 1 + N) % N) {
        car.isActive = false;
        if (car.element) car.element.style.background = "transparent";
        continue;
      }
    }

    // Continuous overlap prevention
    if (activeCars.length > 1) {
      const carsBySegment = {};
      activeCars.forEach((car) => {
        const segmentIndex = car.pos | 0;
        if (!carsBySegment[segmentIndex]) carsBySegment[segmentIndex] = [];
        carsBySegment[segmentIndex].push(car);
      });

      for (const segment in carsBySegment) {
        if (carsBySegment[segment].length > 1) {
          const carsByLane = {};
          carsBySegment[segment].forEach((car) => {
            const approxLane = Math.round(car.currentLaneX * 10) / 10;
            if (!carsByLane[approxLane]) carsByLane[approxLane] = [];
            carsByLane[approxLane].push(car);
          });

          for (const lane in carsByLane) {
            if (carsByLane[lane].length > 1) {
              const directions = carsByLane[lane].map((c) =>
                c.speedMultiplier > 0 ? "forward" : "backward"
              );
              if (
                directions.includes("forward") &&
                directions.includes("backward")
              ) {
                carsByLane[lane].sort(
                  (a, b) => cars.indexOf(a) - cars.indexOf(b)
                );
                const victim = carsByLane[lane][carsByLane[lane].length - 1];
                victim.isActive = false;
                victim.element.style.background = "transparent";
              }
            }
          }
        }
      }
    }

    // Pseudo-3D Road & Scenery Drawing
    let maxy = height;
    const camH = H + lines[startPos].y;
    let x = 0;
    let dx = 0;

    for (let n = startPos; n < startPos + N; n++) {
      const l = lines[n % N];
      const level = N * 2 - n;

      l.project(
        playerX * roadW - x,
        camH,
        startPos * segL - (n >= N ? N * segL : 0)
      );
      x += dx;
      dx += l.curve;

      l.clearSprites();

      if (l.isCity) {
        if (n % 30 === 0) {
          const bgBuilding = Object.assign({}, ASSETS.IMAGE.BUILDING_BG);
          bgBuilding._fixedSeed = n;
          l.drawSprite(level, 0, bgBuilding, -3.8);
        }
        if ((n + 15) % 30 === 0) {
          const bgBuilding = Object.assign({}, ASSETS.IMAGE.BUILDING_BG);
          bgBuilding._fixedSeed = n + 15;
          l.drawSprite(level, 0, bgBuilding, 3.2);
        }

        if (n % 50 === 0) {
          const building1 = Object.assign({}, ASSETS.IMAGE.BUILDING1);
          building1._fixedSeed = n;
          l.drawSprite(level, 0, building1, -2.8);
        }
        if ((n + 25) % 50 === 0) {
          const building3 = Object.assign({}, ASSETS.IMAGE.BUILDING3);
          building3._fixedSeed = n + 25;
          l.drawSprite(level, 0, building3, -3.0);
        }

        if ((n + 12) % 45 === 0) {
          const building2 = Object.assign({}, ASSETS.IMAGE.BUILDING2);
          building2._fixedSeed = n + 12;
          l.drawSprite(level, 0, building2, 2.5);
        }
        if ((n + 34) % 45 === 0) {
          const building5 = Object.assign({}, ASSETS.IMAGE.BUILDING5);
          building5._fixedSeed = n + 34;
          l.drawSprite(level, 0, building5, 2.7);
        }

        if (n % 20 === 0) l.drawSprite(level, 0, ASSETS.IMAGE.TREE, -3.2);
        if ((n + 10) % 25 === 0) l.drawSprite(level, 0, ASSETS.IMAGE.TREE, 2.8);
      } else {
        if (n % 10 === 0) l.drawSprite(level, 0, ASSETS.IMAGE.TREE, -2);
        if ((n + 5) % 10 === 0) l.drawSprite(level, 0, ASSETS.IMAGE.TREE, 1.3);
      }

      if (l.special) {
        l.drawSprite(level, 0, l.special, l.special.offset || 0);
      }

      const carsInSegment = cars.filter(
        (car) => car.isActive && (car.pos | 0) === n % N
      );

      if (carsInSegment.length > 1) {
        const carsByApproxLane = {};
        carsInSegment.forEach((car) => {
          const approxLane = Math.round(car.currentLaneX * 5) / 5;
          if (!carsByApproxLane[approxLane]) carsByApproxLane[approxLane] = [];
          carsByApproxLane[approxLane].push(car);
        });

        for (const lane in carsByApproxLane) {
          if (carsByApproxLane[lane].length > 1) {
            const directions = carsByApproxLane[lane].map((c) =>
              c.speedMultiplier > 0 ? "forward" : "backward"
            );
            if (
              directions.includes("forward") &&
              directions.includes("backward")
            ) {
              carsByApproxLane[lane].sort(
                (a, b) => cars.indexOf(a) - cars.indexOf(b)
              );
              const victim =
                carsByApproxLane[lane][carsByApproxLane[lane].length - 1];
              victim.isActive = false;
              victim.element.style.background = "transparent";
            }
          }
        }
      }

      carsInSegment.sort((a, b) => {
        if (a.speedMultiplier < 0 && b.speedMultiplier >= 0) return 1;
        if (a.speedMultiplier >= 0 && b.speedMultiplier < 0) return -1;
        return b.pos - a.pos;
      });

      for (const car of carsInSegment) {
        if (!car.isActive) continue;
        if (!car.skipDrawing) {
          l.drawSprite(level, car.element, car.type, car.currentLaneX);
        } else {
          car.skipDrawing = false;
        }
      }

      if (l.Y >= maxy) continue;
      maxy = l.Y;

      const even = ((n / 2) | 0) % 2;
      const grass = ASSETS.COLOR.GRASS[even];
      const rumble = ASSETS.COLOR.RUMBLE[even];
      const tar = ASSETS.COLOR.TAR[even];
      const p = lines[(n - 1 + N) % N];

      drawQuad(
        l.elements[0],
        level,
        grass,
        width / 4,
        p.Y,
        halfWidth + 2,
        width / 4,
        l.Y,
        halfWidth
      );
      drawQuad(
        l.elements[1],
        level,
        grass,
        (width / 4) * 3,
        p.Y,
        halfWidth + 2,
        (width / 4) * 3,
        l.Y,
        halfWidth
      );
      drawQuad(
        l.elements[2],
        level,
        rumble,
        p.X,
        p.Y,
        p.W * 1.15,
        l.X,
        l.Y,
        l.W * 1.15
      );
      drawQuad(l.elements[3], level, tar, p.X, p.Y, p.W, l.X, l.Y, l.W);

      if (!even) {
        drawQuad(
          l.elements[4],
          level,
          ASSETS.COLOR.RUMBLE[1],
          p.X,
          p.Y,
          p.W * 0.4,
          l.X,
          l.Y,
          l.W * 0.4
        );
        drawQuad(
          l.elements[5],
          level,
          tar,
          p.X,
          p.Y,
          p.W * 0.35,
          l.X,
          l.Y,
          l.W * 0.35
        );
      }
    }

    // Update live minimap
    if (inGame && !isPaused) {
      Minimap.update({
        inGame: inGame,
        pos: pos,
        segL: segL,
        N: N,
        lines: lines,
        mapLength: mapLength,
        scoreVal: scoreVal,
        cars: cars,
      });
    }
  }

  // ------------------------------------------------------------
  // Input Handling
  // ------------------------------------------------------------
  const GAME_CONTROL_KEYS = new Set([
    "ArrowUp",
    "ArrowDown",
    "ArrowLeft",
    "ArrowRight",
    "KeyW",
    "KeyA",
    "KeyS",
    "KeyD",
    "Space",
    "ShiftLeft",
    "ShiftRight",
  ]);

  function bindEvents() {
    global.addEventListener("resize", fitCabinet);

    global.addEventListener("blur", () => {
      Object.keys(KEYS).forEach((k) => {
        KEYS[k] = false;
      });
    });

    global.addEventListener("keydown", (e) => {
      audio.unlock();

      const difficultySelectVisible =
        difficultySelectEl && difficultySelectEl.style.display === "block";

      if (difficultySelectVisible) {
        if (e.code === "ArrowLeft" || e.code === "KeyA") {
          selectedDifficultyIndex = (selectedDifficultyIndex - 1 + 3) % 3;
          updateDifficultyHighlight();
          audio.play("select");
          e.preventDefault();
          return;
        }
        if (e.code === "ArrowRight" || e.code === "KeyD") {
          selectedDifficultyIndex = (selectedDifficultyIndex + 1) % 3;
          updateDifficultyHighlight();
          audio.play("select");
          e.preventDefault();
          return;
        }
        if (e.code === "Enter" || e.code === "Space") {
          const selectedOption = document.querySelectorAll(
            ".difficulty-option"
          )[selectedDifficultyIndex];
          if (selectedOption) selectedOption.click();
          e.preventDefault();
          return;
        }
        if (e.code === "Escape") {
          returnToTitleMenu();
          e.preventDefault();
          return;
        }
      }

      if (GAME_CONTROL_KEYS.has(e.code)) {
        KEYS[e.code] = true;
        e.preventDefault();
        return;
      }

      if (e.repeat) return;

      const lowerKey = (e.key || "").toLowerCase();

      if (e.code === "KeyM" || lowerKey === "m") {
        e.preventDefault();
        audio.toggleMute();
        return;
      }

      if (e.code === "KeyP" || lowerKey === "p" || e.code === "Escape") {
        e.preventDefault();
        if (inGame) {
          togglePause();
        } else if (
          difficultySelectEl &&
          difficultySelectEl.style.display === "block"
        ) {
          returnToTitleMenu();
        }
        return;
      }

      if (e.code === "KeyR" || lowerKey === "r") {
        if (inGame || isPaused || raceFinishedOrOver) {
          e.preventDefault();
          startRaceImmediate();
        }
        return;
      }

      if (e.code === "KeyC" || lowerKey === "c") {
        e.preventDefault();
        if (!inGame && !isCountingDown) {
          openDifficultySelect();
        }
      }
    });

    global.addEventListener("keyup", (e) => {
      if (GAME_CONTROL_KEYS.has(e.code)) {
        KEYS[e.code] = false;
        e.preventDefault();
      }
    });

    // Click prompt on title screen or action buttons on result overlay
    if (hud.els.text) {
      hud.els.text.addEventListener("click", (e) => {
        const restartTarget = e.target.closest("[data-result-action='restart']");
        if (restartTarget) {
          e.preventDefault();
          startRaceImmediate();
          return;
        }
        if (e.target.closest("a")) {
          return;
        }
        if (!inGame && !isCountingDown && !raceFinishedOrOver) {
          openDifficultySelect();
        }
      });
    }

    // Bind difficulty option listeners ONCE
    document.querySelectorAll(".difficulty-option").forEach((option, index) => {
      option.addEventListener("mouseenter", () => {
        selectedDifficultyIndex = index;
        updateDifficultyHighlight();
      });
      option.addEventListener("focus", () => {
        selectedDifficultyIndex = index;
        updateDifficultyHighlight();
      });
      option.addEventListener("click", () => {
        const diff = option.getAttribute("data-difficulty");
        audio.unlock();
        audio.play("select");
        startRaceWithCountdown(diff);
      });
    });

    // HUD & Pause menu buttons
    const hudMuteBtn = document.getElementById("hudMuteBtn");
    if (hudMuteBtn) {
      hudMuteBtn.addEventListener("click", () => audio.toggleMute());
    }

    const resumeButton = document.getElementById("resumeButton");
    if (resumeButton) {
      resumeButton.addEventListener("click", () => {
        if (isPaused) togglePause();
      });
    }

    const restartButton = document.getElementById("restartButton");
    if (restartButton) {
      restartButton.addEventListener("click", () => {
        startRaceImmediate();
      });
    }

    const pauseMuteButton = document.getElementById("pauseMuteButton");
    if (pauseMuteButton) {
      pauseMuteButton.addEventListener("click", () => {
        audio.toggleMute();
      });
    }

    const carSelectionButton = document.getElementById("carSelectionButton");
    if (carSelectionButton) {
      carSelectionButton.addEventListener("click", () => {
        global.location.href = "index.html";
      });
    }

    const quitButton = document.getElementById("quitButton");
    if (quitButton) {
      quitButton.addEventListener("click", () => {
        returnToTitleMenu();
      });
    }
  }

  // ------------------------------------------------------------
  // Initialization
  // ------------------------------------------------------------
  function init() {
    gameEl.style.width = `${width}px`;
    gameEl.style.height = `${height}px`;

    Minimap.init("minimap-container", "minimap-canvas");
    hud.updateMuteUI(audio.isMuted());
    applySelectedCar();

    cloudEl.style.backgroundImage = `url('${ASSETS.IMAGE.SKY.src}')`;
    cloudEl.setAttribute("data-background", "cloud");
    cloudEl.style.transition = "background-image 2s ease-in-out";

    cars = [];
    const carPoolSize = 15;
    for (let i = 0; i < carPoolSize; i++) {
      cars.push(new Car(0, ASSETS.IMAGE.CAR, LANE.B));
    }

    for (let i = 0; i < N; i++) {
      const line = new Line();
      line.z = i * segL + 270;
      for (let j = 0; j < 8; j++) {
        const element = document.createElement("div");
        roadEl.appendChild(element);
        line.elements.push(element);
      }
      lines.push(line);
    }

    bindEvents();
    reset();
    fitCabinet();

    (function loop() {
      global.requestAnimationFrame(loop);

      const now = timestamp();
      const delta = now - then;
      accumulatedTime += delta;
      then = now;

      if (accumulatedTime > 1000) {
        accumulatedTime = targetFrameRate;
      }

      while (accumulatedTime >= targetFrameRate) {
        if (!isPaused) {
          update(targetFrameRate / 1000);
        }
        accumulatedTime -= targetFrameRate;
      }
    })();
  }

  init();
})(window);
