(function (global) {
  "use strict";

  const SpeedGlitch = (global.SpeedGlitch = global.SpeedGlitch || {});

  const DIFFICULTY = {
    EASY: "easy",
    MEDIUM: "medium",
    HARD: "hard",
  };

  const DIFFICULTY_LIST = [DIFFICULTY.EASY, DIFFICULTY.MEDIUM, DIFFICULTY.HARD];

  const CAR_ORDER = ["hero", "first", "second", "third", "fourth"];

  const CARS = {
    hero: {
      id: "hero",
      name: "CLASSIC",
      tagline: "Balanced all-rounder",
      speed: 1.0,
      handling: 1.0,
      drift: 1.0,
      img: "assets/cars/player/hero.png",
      previewImg: "assets/cars/player/main.png",
      scale: 1.3,
      isSpriteSheet: true,
      ratings: { speed: 3, handling: 3, drift: 3 },
    },
    first: {
      id: "first",
      name: "MUSCLE",
      tagline: "Heavy torque & slides",
      speed: 1.1,
      handling: 0.9,
      drift: 1.2,
      img: "assets/cars/player/muscle.png",
      previewImg: "assets/cars/player/muscle.png",
      scale: 2.5,
      isSpriteSheet: false,
      ratings: { speed: 4, handling: 2, drift: 4 },
    },
    second: {
      id: "second",
      name: "SPEED",
      tagline: "Pure top-end velocity",
      speed: 1.3,
      handling: 0.8,
      drift: 0.9,
      img: "assets/cars/player/speed.png",
      previewImg: "assets/cars/player/speed.png",
      scale: 2.5,
      isSpriteSheet: false,
      ratings: { speed: 5, handling: 2, drift: 2 },
    },
    third: {
      id: "third",
      name: "DRIFT",
      tagline: "Razor-sharp cornering",
      speed: 0.9,
      handling: 1.2,
      drift: 1.4,
      img: "assets/cars/player/drift.png",
      previewImg: "assets/cars/player/drift.png",
      scale: 2.5,
      isSpriteSheet: false,
      ratings: { speed: 2, handling: 5, drift: 5 },
    },
    fourth: {
      id: "fourth",
      name: "LUXURY",
      tagline: "Fast & composed touring",
      speed: 1.2,
      handling: 1.1,
      drift: 0.8,
      img: "assets/cars/player/luxury.png",
      previewImg: "assets/cars/player/luxury.png",
      scale: 2.5,
      isSpriteSheet: false,
      ratings: { speed: 4, handling: 4, drift: 2 },
    },
  };

  const ASSETS = {
    COLOR: {
      TAR: ["#444444", "#404040"],
      RUMBLE: ["#959298", "#f5f2f6"],
      GRASS: ["#348833", "#2d7a2c"],
    },
    IMAGE: {
      TREE: {
        src: "assets/env/tree.png",
        width: 132,
        height: 192,
      },
      HERO: {
        src: "assets/cars/player/hero.png",
        width: 230,
        height: 118,
      },
      HERO_ICON: {
        src: "assets/cars/player/main.png",
      },
      CAR: {
        src: "assets/cars/npc/car04.png",
        width: 50,
        height: 36,
      },
      NPC_FIRST_FRONT: {
        src: "assets/cars/npc/rival-1.png",
        width: 50,
        height: 36,
        isReversed: true,
      },
      NPC_SECOND_FRONT: {
        src: "assets/cars/npc/rival-2.png",
        width: 52,
        height: 38,
        isReversed: true,
      },
      NPC_THIRD_FRONT: {
        src: "assets/cars/npc/rival-3.png",
        width: 50,
        height: 36,
        isReversed: true,
      },
      FINISH: {
        src: "assets/env/finish.png",
        width: 339,
        height: 180,
        offset: -0.5,
      },
      SKY: {
        src: "assets/env/sky-day.jpg",
      },
      SUNSET: {
        src: "assets/env/sky-sunset.png",
      },
      NIGHT: {
        src: "assets/env/sky-night.jpg",
      },
    },
  };

  const STORAGE_KEYS = {
    CAR: "selectedGameCar",
    MUTED: "speedGlitchMuted",
    RECORDS: "speedGlitchRecords_v1",
    LEGACY_LAP: "bestLapTime",
  };

  function createEmptyRecords() {
    return {
      easy: { bestLapMs: null, bestLapText: null, highScore: 0, bestStreak: 0 },
      medium: {
        bestLapMs: null,
        bestLapText: null,
        highScore: 0,
        bestStreak: 0,
      },
      hard: { bestLapMs: null, bestLapText: null, highScore: 0, bestStreak: 0 },
    };
  }

  function safeGetItem(key) {
    try {
      return global.localStorage.getItem(key);
    } catch (_) {
      return null;
    }
  }

  function safeSetItem(key, value) {
    try {
      global.localStorage.setItem(key, value);
    } catch (_) {
      // Storage unavailable (e.g. private browsing quota)
    }
  }

  const STORAGE = {
    getSelectedCar: function () {
      const saved = safeGetItem(STORAGE_KEYS.CAR);
      return saved && CARS[saved] ? saved : "hero";
    },

    setSelectedCar: function (carId) {
      if (CARS[carId]) {
        safeSetItem(STORAGE_KEYS.CAR, carId);
      }
    },

    isMuted: function () {
      return safeGetItem(STORAGE_KEYS.MUTED) === "true";
    },

    setMuted: function (muted) {
      safeSetItem(STORAGE_KEYS.MUTED, muted ? "true" : "false");
    },

    getAllRecords: function () {
      const defaults = createEmptyRecords();
      const raw = safeGetItem(STORAGE_KEYS.RECORDS);
      if (!raw) return defaults;

      try {
        const parsed = JSON.parse(raw);
        for (const diff of DIFFICULTY_LIST) {
          if (parsed && parsed[diff]) {
            defaults[diff] = {
              bestLapMs:
                typeof parsed[diff].bestLapMs === "number"
                  ? parsed[diff].bestLapMs
                  : null,
              bestLapText:
                typeof parsed[diff].bestLapText === "string"
                  ? parsed[diff].bestLapText
                  : null,
              highScore:
                typeof parsed[diff].highScore === "number"
                  ? parsed[diff].highScore
                  : 0,
              bestStreak:
                typeof parsed[diff].bestStreak === "number"
                  ? parsed[diff].bestStreak
                  : 0,
            };
          }
        }
      } catch (_) {
        return defaults;
      }

      return defaults;
    },

    getDifficultyRecord: function (difficulty) {
      const all = this.getAllRecords();
      return (
        all[difficulty] || {
          bestLapMs: null,
          bestLapText: null,
          highScore: 0,
          bestStreak: 0,
        }
      );
    },

    saveRaceResult: function (difficulty, result) {
      const all = this.getAllRecords();
      const key = all[difficulty] ? difficulty : DIFFICULTY.MEDIUM;
      const rec = all[key];

      const score = Math.max(0, Math.floor(result.score || 0));
      const streak = Math.max(0, Math.floor(result.bestStreak || 0));
      let isNewHighScore = false;
      let isNewBestLap = false;

      if (score > rec.highScore) {
        rec.highScore = score;
        isNewHighScore = true;
      }

      if (streak > (rec.bestStreak || 0)) {
        rec.bestStreak = streak;
      }

      if (
        result.finished &&
        typeof result.lapMs === "number" &&
        result.lapMs > 0 &&
        (rec.bestLapMs === null || result.lapMs < rec.bestLapMs)
      ) {
        rec.bestLapMs = result.lapMs;
        rec.bestLapText = result.lapText;
        isNewBestLap = true;
        safeSetItem(STORAGE_KEYS.LEGACY_LAP, result.lapText);
      }

      safeSetItem(STORAGE_KEYS.RECORDS, JSON.stringify(all));

      return {
        isNewHighScore: isNewHighScore,
        isNewBestLap: isNewBestLap,
        isNewRecord: isNewHighScore || isNewBestLap,
        record: rec,
      };
    },
  };

  SpeedGlitch.DIFFICULTY = DIFFICULTY;
  SpeedGlitch.DIFFICULTY_LIST = DIFFICULTY_LIST;
  SpeedGlitch.CAR_ORDER = CAR_ORDER;
  SpeedGlitch.CARS = CARS;
  SpeedGlitch.ASSETS = ASSETS;
  SpeedGlitch.STORAGE = STORAGE;
})(window);
