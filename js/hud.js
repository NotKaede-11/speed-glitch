(function (global) {
  "use strict";

  const SpeedGlitch = (global.SpeedGlitch = global.SpeedGlitch || {});

  function padNumber(num, numZeros, char) {
    const padChar = char !== undefined ? String(char) : "0";
    const n = Math.floor(Math.abs(num));
    const str = String(n);
    if (str.length >= numZeros) return str;
    return padChar.repeat(numZeros - str.length) + str;
  }

  function formatLapTime(ms) {
    const totalSeconds = Math.max(0, ms) / 1000;
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = Math.floor(totalSeconds % 60);
    const milliseconds = Math.floor((totalSeconds % 1) * 1000);
    return `${minutes}'${padNumber(seconds, 2)}"${padNumber(milliseconds, 3)}`;
  }

  function createHUD() {
    const els = {
      hud: document.getElementById("hud"),
      time: document.getElementById("time"),
      score: document.getElementById("score"),
      lap: document.getElementById("lap"),
      difficulty: document.getElementById("difficulty"),
      muteBtn: document.getElementById("hudMuteBtn"),
      pauseMuteBtn: document.getElementById("pauseMuteButton"),
      tacho: document.getElementById("tacho"),
      speedText: document.querySelector("#tacho .speed-text"),
      speedValue: document.querySelector("#tacho .speedometer-value"),
      boostHud: document.getElementById("boostHud"),
      boostFill: document.getElementById("boostFill"),
      boostStatus: document.getElementById("boostStatus"),
      nearMissToast: document.getElementById("nearMissToast"),
      impactFlash: document.getElementById("impactFlash"),
      progressContainer: document.getElementById("progressBarContainer"),
      progressBar: document.getElementById("progressBar"),
      progressPlayerIcon: document.getElementById("progressPlayerIcon"),
      pauseMenu: document.getElementById("pauseMenu"),
      home: document.getElementById("home"),
      title: document.getElementById("gameTitle"),
      text: document.getElementById("text"),
      difficultySelect: document.getElementById("difficultySelect"),
      highscore: document.getElementById("highscore"),
      controlsMuteHint: document.getElementById("controlsMuteState"),
    };

    let nearMissTimeout = null;

    function setDifficultyBadge(difficulty) {
      if (!els.difficulty) return;
      els.difficulty.className = "hud-difficulty " + difficulty;
      els.difficulty.textContent = difficulty.toUpperCase();
    }

    function updateMuteUI(isMuted) {
      const label = isMuted ? "AUDIO: OFF" : "AUDIO: ON";
      if (els.muteBtn) {
        els.muteBtn.textContent = isMuted ? "MUTED" : "SFX ON";
        els.muteBtn.setAttribute("aria-pressed", String(isMuted));
        els.muteBtn.classList.toggle("is-muted", isMuted);
      }
      if (els.pauseMuteBtn) {
        els.pauseMuteBtn.textContent = isMuted ? "UNMUTE AUDIO" : "MUTE AUDIO";
      }
      if (els.controlsMuteHint) {
        els.controlsMuteHint.textContent = label;
      }
    }

    function updateTelemetry(state) {
      if (els.time) {
        els.time.textContent = padNumber(Math.ceil(state.countdown), 3);
      }
      if (els.score) {
        els.score.textContent = padNumber(state.scoreVal | 0, 8);
      }
      if (els.lap) {
        els.lap.textContent = state.lapText;
      }

      const currentSpeed = state.speed | 0;
      if (els.speedText) {
        els.speedText.textContent = String(currentSpeed);
      }
      if (els.speedValue) {
        const gaugeMax = state.gaugeMaxSpeed || state.maxSpeed || 200;
        const speedPercent = Math.min(currentSpeed / gaugeMax, 1);
        const dashLength = 126;
        const dashValue = dashLength * speedPercent;
        els.speedValue.style.strokeDasharray = `${dashValue} ${
          dashLength - dashValue
        }`;
        els.speedValue.classList.toggle("is-boosting", Boolean(state.isBoosting));
      }
    }

    function updateBoost(charge, active, minToStart) {
      if (!els.boostHud) return;
      const pct = Math.max(0, Math.min(100, charge));
      const ready = pct >= (minToStart || 25);

      if (els.boostFill) {
        els.boostFill.style.width = `${pct.toFixed(1)}%`;
      }
      els.boostHud.classList.toggle("is-ready", ready && !active);
      els.boostHud.classList.toggle("is-active", Boolean(active));

      if (els.boostStatus) {
        if (active) {
          els.boostStatus.textContent = "GLITCH!";
        } else if (ready) {
          els.boostStatus.textContent = "READY";
        } else {
          els.boostStatus.textContent = `${Math.floor(pct)}%`;
        }
      }
    }

    function showNearMiss(bonus, streak) {
      if (!els.nearMissToast) return;
      if (nearMissTimeout) {
        global.clearTimeout(nearMissTimeout);
        nearMissTimeout = null;
      }

      const streakHtml =
        streak >= 2
          ? `<span class="near-miss-streak">${streak}x STREAK</span>`
          : "";
      els.nearMissToast.innerHTML =
        `<span class="near-miss-main">NEAR MISS +${bonus}</span>` + streakHtml;
      els.nearMissToast.classList.remove("is-visible");
      // Force reflow so rapid consecutive near misses re-trigger animation cleanly
      void els.nearMissToast.offsetWidth;
      els.nearMissToast.classList.add("is-visible");

      nearMissTimeout = global.setTimeout(() => {
        if (els.nearMissToast) {
          els.nearMissToast.classList.remove("is-visible");
        }
      }, 1050);
    }

    function clearNearMiss() {
      if (nearMissTimeout) {
        global.clearTimeout(nearMissTimeout);
        nearMissTimeout = null;
      }
      if (els.nearMissToast) {
        els.nearMissToast.classList.remove("is-visible");
      }
    }

    function setImpactFlash(alpha) {
      if (!els.impactFlash) return;
      els.impactFlash.style.opacity = alpha > 0.01 ? alpha.toFixed(3) : "0";
    }

    function updateProgress(scoreVal, mapLength, visible) {
      if (!els.progressContainer) return;
      if (!visible) {
        els.progressContainer.style.display = "none";
        return;
      }
      const progressPercent = Math.max(
        0,
        Math.min(100, (scoreVal / mapLength) * 100)
      );
      if (els.progressBar) {
        els.progressBar.style.height = `${progressPercent}%`;
      }
      if (els.progressPlayerIcon) {
        els.progressPlayerIcon.style.bottom = `calc(${progressPercent}% - 18px)`;
      }
      els.progressContainer.style.display = "flex";
    }

    function renderDifficultyRecords() {
      const records = SpeedGlitch.STORAGE.getAllRecords();
      document.querySelectorAll(".difficulty-record").forEach((el) => {
        const diff = el.getAttribute("data-record-difficulty");
        const rec = records[diff];
        if (!rec) return;
        const lapStr = rec.bestLapText || "--'--\"---";
        const scoreStr =
          rec.highScore > 0 ? padNumber(rec.highScore, 6) : "------";
        el.innerHTML =
          `<span>BEST ${lapStr}</span>` + `<span>HI ${scoreStr}</span>`;
      });
    }

    function renderTitleRecords() {
      if (!els.highscore) return;
      const records = SpeedGlitch.STORAGE.getAllRecords();
      const diffs = SpeedGlitch.DIFFICULTY_LIST;
      els.highscore.innerHTML = diffs
        .map((diff) => {
          const rec = records[diff];
          const lapStr = rec.bestLapText || "--'--\"---";
          const scoreStr =
            rec.highScore > 0 ? padNumber(rec.highScore, 6) : "------";
          return (
            `<div class="record-pill record-${diff}">` +
            `<span class="record-diff">${diff.toUpperCase()}</span>` +
            `<span class="record-val">LAP ${lapStr}</span>` +
            `<span class="record-val">HI ${scoreStr}</span>` +
            `</div>`
          );
        })
        .join("");
    }

    function renderCountdown(num) {
      if (!els.text) return;
      els.text.style.display = "block";
      els.text.classList.remove("blink");
      els.text.innerHTML = `<span class="countdown-number">${num}</span>`;
    }

    function renderResultOverlay(kind, summary) {
      if (!els.text) return;
      const isFinish = kind === "finish";
      const headingClass = isFinish ? "result-finish" : "result-timeup";
      const headingText = isFinish ? "FINISH!" : "TIME UP!";

      const badges = [];
      if (summary.isNewRecord) badges.push("NEW RECORD!");
      if (summary.isNewBestLap) badges.push("BEST LAP");
      if (summary.isNewHighScore) badges.push("HIGH SCORE");

      const badgeHtml = badges.length
        ? `<div class="result-badges">${badges
            .map((b) => `<span class="result-badge">${b}</span>`)
            .join("")}</div>`
        : "";

      const bestLapDisplay =
        summary.record.bestLapText || (isFinish ? summary.lapText : "--'--\"---");
      const highScoreDisplay = padNumber(summary.record.highScore, 8);
      const streakDisplay =
        summary.bestNearMissStreak > 0
          ? `${summary.bestNearMissStreak}x`
          : "0x";

      els.text.style.display = "block";
      els.text.classList.remove("blink");
      els.text.innerHTML =
        `<div class="result-panel">` +
        `<div class="result-heading ${headingClass}">${headingText}</div>` +
        `<div class="result-mode">${summary.difficulty.toUpperCase()} MODE</div>` +
        badgeHtml +
        `<div class="result-grid">` +
        `<div class="result-row"><span>SCORE</span><strong>${summary.finalScore}</strong></div>` +
        `<div class="result-row"><span>FINAL TIME</span><strong>${summary.lapText}</strong></div>` +
        `<div class="result-row"><span>TOP SPEED</span><strong>${summary.topSpeed} km/h</strong></div>` +
        `<div class="result-row"><span>AVG SPEED</span><strong>${summary.avgSpeed} km/h</strong></div>` +
        `<div class="result-row"><span>CRASHES</span><strong>${summary.crashCount}</strong></div>` +
        `<div class="result-row"><span>BEST STREAK</span><strong>${streakDisplay}</strong></div>` +
        `<div class="result-row"><span>BEST LAP</span><strong>${bestLapDisplay}</strong></div>` +
        `<div class="result-row"><span>HIGH SCORE</span><strong>${highScoreDisplay}</strong></div>` +
        `</div>` +
        `<div class="result-actions">` +
        `<button type="button" class="result-btn result-btn-primary" data-result-action="restart">PLAY AGAIN [R]</button>` +
        `<a href="index.html" class="result-btn result-btn-secondary">CHANGE CAR</a>` +
        `</div>` +
        `<div class="result-prompt">PRESS C TO CHANGE DIFFICULTY</div>` +
        `</div>`;
    }

    function renderFinishOverlay(summary) {
      renderResultOverlay("finish", summary);
    }

    function renderTimeUpOverlay(summary) {
      renderResultOverlay("timeup", summary);
    }

    function setPaused(paused) {
      if (!els.pauseMenu) return;
      els.pauseMenu.style.display = paused ? "flex" : "none";
      els.pauseMenu.setAttribute("aria-hidden", String(!paused));
    }

    function showTitleScreen() {
      clearNearMiss();
      setImpactFlash(0);
      if (els.title) els.title.style.display = "block";
      if (els.difficultySelect) els.difficultySelect.style.display = "none";
      if (els.text) {
        els.text.style.display = "block";
        els.text.textContent = "PRESS C OR CLICK TO INSERT COIN";
        els.text.classList.add("blink");
      }
      if (els.hud) els.hud.style.display = "none";
      if (els.home) els.home.style.display = "block";
      if (els.tacho) els.tacho.style.display = "block";
      renderTitleRecords();
    }

    function showDifficultyScreen() {
      clearNearMiss();
      if (els.title) els.title.style.display = "block";
      if (els.text) els.text.style.display = "none";
      if (els.difficultySelect) els.difficultySelect.style.display = "block";
      renderDifficultyRecords();
    }

    function showGameplayHUD() {
      if (els.home) els.home.style.display = "none";
      if (els.hud) els.hud.style.display = "block";
      if (els.tacho) els.tacho.style.display = "block";
    }

    function showEndScreen() {
      clearNearMiss();
      setImpactFlash(0);
      if (els.tacho) els.tacho.style.display = "none";
      if (els.title) els.title.style.display = "none";
      if (els.difficultySelect) els.difficultySelect.style.display = "none";
      if (els.home) els.home.style.display = "block";
      renderTitleRecords();
    }

    return {
      els: els,
      padNumber: padNumber,
      formatLapTime: formatLapTime,
      setDifficultyBadge: setDifficultyBadge,
      updateMuteUI: updateMuteUI,
      updateTelemetry: updateTelemetry,
      updateBoost: updateBoost,
      showNearMiss: showNearMiss,
      clearNearMiss: clearNearMiss,
      setImpactFlash: setImpactFlash,
      updateProgress: updateProgress,
      renderDifficultyRecords: renderDifficultyRecords,
      renderTitleRecords: renderTitleRecords,
      renderCountdown: renderCountdown,
      renderFinishOverlay: renderFinishOverlay,
      renderTimeUpOverlay: renderTimeUpOverlay,
      setPaused: setPaused,
      showTitleScreen: showTitleScreen,
      showDifficultyScreen: showDifficultyScreen,
      showGameplayHUD: showGameplayHUD,
      showEndScreen: showEndScreen,
    };
  }

  SpeedGlitch.HUD = {
    create: createHUD,
    padNumber: padNumber,
    formatLapTime: formatLapTime,
  };
})(window);
