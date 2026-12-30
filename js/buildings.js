(function (global) {
  "use strict";

  const SpeedGlitch = (global.SpeedGlitch = global.SpeedGlitch || {});

  const buildingCanvas = document.createElement("canvas");
  const buildingCtx = buildingCanvas.getContext("2d");

  const BUILDING_COLORS = {
    primary: [
      "#6b8cff",
      "#ff6b6b",
      "#6bff8c",
      "#ffb56b",
      "#916bff",
      "#ff6bdb",
      "#6bd4ff",
      "#ffeb6b",
    ],
    secondary: [
      "#283c7a",
      "#7a2828",
      "#287a3a",
      "#7a5528",
      "#442879",
      "#792867",
      "#287a77",
      "#797628",
    ],
    windows: ["#f7f7f7", "#ffff99", "#292929", "#3e5bb7"],
  };

  const buildingImageCache = {};

  function seededRandom(seed) {
    return function () {
      const x = Math.sin(seed++) * 10000;
      return x - Math.floor(x);
    };
  }

  function renderBuildingToImage(drawFunction, width, height, seed) {
    seed = Math.floor(seed);
    const cacheKey = `${drawFunction.name}_${width}_${height}_${seed}`;

    if (buildingImageCache[cacheKey]) {
      const cachedSprite = buildingImageCache[cacheKey];
      return {
        src: cachedSprite.src,
        width: cachedSprite.width,
        height: cachedSprite.height,
        element: cachedSprite.element,
        _originalSeed: seed,
        _cacheKey: cacheKey,
      };
    }

    buildingCanvas.width = width;
    buildingCanvas.height = height;
    buildingCtx.clearRect(0, 0, width, height);

    drawFunction(buildingCtx, width, height, seed);

    const image = new Image();
    image.src = buildingCanvas.toDataURL();

    const sprite = {
      src: image.src,
      width: width,
      height: height,
      element: image,
      _originalSeed: seed,
      _cacheKey: cacheKey,
    };

    buildingImageCache[cacheKey] = sprite;
    return sprite;
  }

  // Archetype 1: Tall background skyscraper
  function drawBackgroundSkyscraper(ctx, width, height, seed = Date.now()) {
    const random = seededRandom(seed);
    const colorIndex = Math.floor(random() * BUILDING_COLORS.primary.length);
    const buildingColor = BUILDING_COLORS.primary[colorIndex];
    const darkColor = BUILDING_COLORS.secondary[colorIndex];

    ctx.fillStyle = buildingColor;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = darkColor;
    ctx.fillRect(width * 0.1, 0, width * 0.05, height);
    ctx.fillRect(width * 0.85, 0, width * 0.05, height);
    ctx.fillRect(0, 0, width, height * 0.05);

    ctx.fillStyle = "#999";
    ctx.fillRect(width * 0.4, 0, width * 0.2, height * 0.1);
    ctx.fillRect(width * 0.45, -height * 0.1, width * 0.1, height * 0.15);

    const windowSize = width * 0.06;
    const windowGap = width * 0.03;
    const startX = width * 0.15;
    const startY = height * 0.08;
    const cols = Math.floor((width - 2 * startX) / (windowSize + windowGap));
    const rows = Math.floor((height - startY) / (windowSize + windowGap));

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const windowState = random();
        ctx.fillStyle =
          windowState < 0.7
            ? BUILDING_COLORS.windows[0]
            : BUILDING_COLORS.windows[2];
        const posX = startX + x * (windowSize + windowGap);
        const posY = startY + y * (windowSize + windowGap);
        ctx.fillRect(posX, posY, windowSize, windowSize);
      }
    }
  }

  // Archetype 2: Office building with window grid
  function drawOfficeBuilding(ctx, width, height, seed = Date.now()) {
    const random = seededRandom(seed);
    const colorIndex = Math.floor(random() * BUILDING_COLORS.primary.length);
    const buildingColor = BUILDING_COLORS.primary[colorIndex];
    const darkColor = BUILDING_COLORS.secondary[colorIndex];

    ctx.fillStyle = buildingColor;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = darkColor;
    ctx.fillRect(0, 0, width, height * 0.1);

    const windowWidth = width * 0.12;
    const windowHeight = height * 0.06;
    const windowGapX = width * 0.04;
    const windowGapY = height * 0.03;
    const startX = width * 0.08;
    const startY = height * 0.15;
    const cols = Math.floor(
      (width - 2 * startX) / (windowWidth + windowGapX)
    );
    const rows = Math.floor((height - startY) / (windowHeight + windowGapY));

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const windowState = random();
        ctx.fillStyle =
          windowState < 0.6
            ? BUILDING_COLORS.windows[0]
            : BUILDING_COLORS.windows[2];
        const posX = startX + x * (windowWidth + windowGapX);
        const posY = startY + y * (windowHeight + windowGapY);
        ctx.fillRect(posX, posY, windowWidth, windowHeight);
      }
    }

    ctx.fillStyle = darkColor;
    ctx.fillRect(
      width * 0.35,
      height - height * 0.15,
      width * 0.3,
      height * 0.15
    );
  }

  // Archetype 3: Apartment building with balconies
  function drawApartmentBuilding(ctx, width, height, seed = Date.now()) {
    const random = seededRandom(seed);
    const colorIndex = Math.floor(random() * BUILDING_COLORS.primary.length);
    const buildingColor = BUILDING_COLORS.primary[colorIndex];
    const darkColor = BUILDING_COLORS.secondary[colorIndex];

    ctx.fillStyle = buildingColor;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = darkColor;
    ctx.fillRect(width * 0.1, 0, width * 0.8, height * 0.05);
    ctx.fillRect(0, height - height * 0.08, width, height * 0.08);

    const unitWidth = width * 0.25;
    const unitHeight = height * 0.15;
    const startX = width * 0.08;
    const startY = height * 0.1;
    const cols = 3;
    const rows = 5;

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const posX = startX + x * unitWidth;
        const posY = startY + y * unitHeight;

        const windowState = random();
        ctx.fillStyle =
          windowState < 0.7
            ? BUILDING_COLORS.windows[0]
            : BUILDING_COLORS.windows[2];

        ctx.fillRect(
          posX + unitWidth * 0.2,
          posY + unitHeight * 0.2,
          unitWidth * 0.6,
          unitHeight * 0.6
        );

        ctx.fillStyle = darkColor;
        ctx.fillRect(
          posX,
          posY + unitHeight * 0.8,
          unitWidth,
          unitHeight * 0.1
        );

        ctx.fillStyle = "#777";
        ctx.fillRect(
          posX,
          posY + unitHeight * 0.7,
          unitWidth * 0.05,
          unitHeight * 0.1
        );
        ctx.fillRect(
          posX + unitWidth * 0.95,
          posY + unitHeight * 0.7,
          unitWidth * 0.05,
          unitHeight * 0.1
        );
        ctx.fillRect(
          posX + unitWidth * 0.5,
          posY + unitHeight * 0.7,
          unitWidth * 0.05,
          unitHeight * 0.1
        );
      }
    }

    ctx.fillStyle = darkColor;
    ctx.fillRect(
      width * 0.35,
      height - height * 0.08,
      width * 0.3,
      height * 0.08
    );
  }

  // Archetype 4: Commercial shop building
  function drawShopBuilding(ctx, width, height, seed = Date.now()) {
    const random = seededRandom(seed);
    const colorIndex = Math.floor(random() * BUILDING_COLORS.primary.length);
    const buildingColor = BUILDING_COLORS.primary[colorIndex];
    const darkColor = BUILDING_COLORS.secondary[colorIndex];

    ctx.fillStyle = buildingColor;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = darkColor;
    ctx.fillRect(0, height - height * 0.3, width, height * 0.3);

    ctx.fillStyle = "#eee";
    ctx.fillRect(
      width * 0.1,
      height - height * 0.25,
      width * 0.35,
      height * 0.15
    );
    ctx.fillRect(
      width * 0.55,
      height - height * 0.25,
      width * 0.35,
      height * 0.15
    );

    ctx.fillStyle = "#333";
    ctx.fillRect(
      width * 0.4,
      height - height * 0.2,
      width * 0.2,
      height * 0.2
    );

    ctx.fillStyle = "#ffdd00";
    ctx.fillRect(
      width * 0.2,
      height - height * 0.35,
      width * 0.6,
      height * 0.08
    );

    const windowSize = width * 0.12;
    const windowGap = width * 0.08;
    const startX = width * 0.1;
    const rows = 3;
    const cols = 5;

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const windowState = random();
        ctx.fillStyle =
          windowState < 0.6
            ? BUILDING_COLORS.windows[0]
            : BUILDING_COLORS.windows[2];
        const posX = startX + x * windowGap;
        const posY = height * 0.1 + y * windowGap;
        ctx.fillRect(posX, posY, windowSize, windowSize);
      }
    }

    ctx.fillStyle = darkColor;
    ctx.fillRect(0, 0, width, height * 0.05);
  }

  // Archetype 5: Industrial factory building
  function drawFactoryBuilding(ctx, width, height, seed = Date.now()) {
    const random = seededRandom(seed);
    const colorIndex = Math.floor(random() * BUILDING_COLORS.primary.length);
    const buildingColor = BUILDING_COLORS.primary[colorIndex];
    const darkColor = BUILDING_COLORS.secondary[colorIndex];

    ctx.fillStyle = buildingColor;
    ctx.fillRect(0, 0, width * 0.7, height * 0.7);

    ctx.fillStyle = darkColor;
    ctx.fillRect(width * 0.7, 0, width * 0.3, height * 0.9);

    const windowSize = width * 0.07;
    const rows = 5;
    const cols = 6;

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        if (x * windowSize > width * 0.7) continue;
        const windowState = random();
        ctx.fillStyle =
          windowState < 0.4
            ? BUILDING_COLORS.windows[0]
            : BUILDING_COLORS.windows[2];

        const posX = width * 0.05 + x * windowSize * 1.5;
        const posY = height * 0.1 + y * windowSize * 1.5;

        if (posX + windowSize < width * 0.7) {
          ctx.fillRect(posX, posY, windowSize, windowSize);
        }
      }
    }

    for (let y = 0; y < 8; y++) {
      ctx.fillStyle =
        random() < 0.5
          ? BUILDING_COLORS.windows[0]
          : BUILDING_COLORS.windows[2];
      ctx.fillRect(
        width * 0.75,
        height * 0.1 + y * height * 0.09,
        width * 0.2,
        height * 0.05
      );
    }

    ctx.fillStyle = "#777";
    ctx.fillRect(width * 0.78, 0, width * 0.15, height * 0.3);

    ctx.fillStyle = "rgba(200, 200, 200, 0.7)";
    ctx.beginPath();
    ctx.arc(width * 0.85, -height * 0.05, width * 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(width * 0.9, -height * 0.12, width * 0.12, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#555";
    ctx.fillRect(width * 0.1, height * 0.5, width * 0.2, height * 0.2);
  }

  // Archetype 6: Multi-floor hotel building
  function drawHotelBuilding(ctx, width, height, seed = Date.now()) {
    const random = seededRandom(seed);
    const colorIndex = Math.floor(random() * BUILDING_COLORS.primary.length);
    const buildingColor = BUILDING_COLORS.primary[colorIndex];
    const darkColor = BUILDING_COLORS.secondary[colorIndex];

    ctx.fillStyle = buildingColor;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = darkColor;
    ctx.fillRect(0, 0, width, height * 0.05);
    ctx.fillRect(0, height - height * 0.1, width, height * 0.1);
    ctx.fillRect(width * 0.35, 0, width * 0.3, height);

    ctx.fillStyle = "#ffdd00";
    ctx.fillRect(width * 0.25, height * 0.08, width * 0.5, height * 0.06);

    const windowSize = width * 0.07;
    const windowGap = height * 0.02;
    const rows = 10;
    const colsPerSide = 3;

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < colsPerSide; x++) {
        const windowState = random();
        ctx.fillStyle =
          windowState < 0.7
            ? BUILDING_COLORS.windows[Math.floor(random() * 2)]
            : BUILDING_COLORS.windows[2];

        const posX = width * 0.05 + x * windowSize * 1.2;
        const posY = height * 0.18 + y * (windowSize + windowGap);
        ctx.fillRect(posX, posY, windowSize, windowSize);
      }
    }

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < colsPerSide; x++) {
        const windowState = random();
        ctx.fillStyle =
          windowState < 0.7
            ? BUILDING_COLORS.windows[Math.floor(random() * 2)]
            : BUILDING_COLORS.windows[2];

        const posX = width * 0.7 + x * windowSize * 1.2;
        const posY = height * 0.18 + y * (windowSize + windowGap);
        ctx.fillRect(posX, posY, windowSize, windowSize);
      }
    }

    for (let y = 0; y < rows; y++) {
      ctx.fillStyle = BUILDING_COLORS.windows[0];
      ctx.fillRect(
        width * 0.43,
        height * 0.18 + y * (windowSize + windowGap),
        width * 0.14,
        windowSize
      );
    }

    ctx.fillStyle = "#333";
    ctx.fillRect(
      width * 0.35,
      height - height * 0.1,
      width * 0.3,
      height * 0.1
    );

    ctx.fillStyle = "#ff0000";
    ctx.fillRect(
      width * 0.3,
      height - height * 0.12,
      width * 0.4,
      height * 0.02
    );
  }

  // Archetype 7: Warehouse storage building
  function drawWarehouseBuilding(ctx, width, height, seed = Date.now()) {
    const random = seededRandom(seed);
    const colorIndex = Math.floor(random() * BUILDING_COLORS.primary.length);
    const buildingColor = BUILDING_COLORS.primary[colorIndex];
    const darkColor = BUILDING_COLORS.secondary[colorIndex];

    ctx.fillStyle = buildingColor;
    ctx.fillRect(0, 0, width, height * 0.8);

    ctx.fillStyle = darkColor;
    ctx.beginPath();
    ctx.moveTo(0, height * 0.8);
    ctx.lineTo(width, height * 0.8);
    ctx.lineTo(width / 2, height * 0.6);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#555";
    ctx.fillRect(width * 0.1, height * 0.5, width * 0.25, height * 0.3);
    ctx.fillRect(width * 0.65, height * 0.5, width * 0.25, height * 0.3);

    ctx.fillStyle = darkColor;
    ctx.fillRect(width * 0.4, height * 0.6, width * 0.2, height * 0.2);

    const windowWidth = width * 0.15;
    const windowHeight = height * 0.1;
    const gaps = 5;

    for (let i = 0; i < gaps; i++) {
      ctx.fillStyle = BUILDING_COLORS.windows[2];
      const posX = width * 0.1 + i * width * 0.16;
      ctx.fillRect(posX, height * 0.2, windowWidth, windowHeight);
    }

    ctx.fillStyle = darkColor;
    for (let i = 0; i <= 5; i++) {
      ctx.fillRect(
        width * 0.1 + i * width * 0.16,
        height * 0.4,
        width * 0.03,
        height * 0.4
      );
    }
  }

  const ARCHETYPES = {
    BUILDING_BG: {
      width: 150,
      height: 400,
      draw: drawBackgroundSkyscraper,
    },
    BUILDING1: {
      width: 200,
      height: 300,
      draw: drawOfficeBuilding,
    },
    BUILDING2: {
      width: 250,
      height: 350,
      draw: drawApartmentBuilding,
    },
    BUILDING3: {
      width: 180,
      height: 280,
      draw: drawShopBuilding,
    },
    BUILDING4: {
      width: 220,
      height: 320,
      draw: drawFactoryBuilding,
    },
    BUILDING5: {
      width: 190,
      height: 260,
      draw: drawHotelBuilding,
    },
    BUILDING6: {
      width: 160,
      height: 240,
      draw: drawWarehouseBuilding,
    },
  };

  // Register building archetypes onto shared ASSETS.IMAGE
  if (SpeedGlitch.ASSETS && SpeedGlitch.ASSETS.IMAGE) {
    Object.assign(SpeedGlitch.ASSETS.IMAGE, ARCHETYPES);
  }

  SpeedGlitch.Buildings = {
    ARCHETYPES: ARCHETYPES,
    renderBuildingToImage: renderBuildingToImage,
    seededRandom: seededRandom,
  };
})(window);
