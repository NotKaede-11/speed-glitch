(function (global) {
  "use strict";

  const SpeedGlitch = global.SpeedGlitch;
  const CARS = SpeedGlitch.CARS;
  const CAR_ORDER = SpeedGlitch.CAR_ORDER;
  const STORAGE = SpeedGlitch.STORAGE;
  const DIFFICULTY_LIST = SpeedGlitch.DIFFICULTY_LIST;
  const ArcadeAudio = SpeedGlitch.ArcadeAudio;

  const introScreen = document.getElementById("introScreen");
  const tooBadScreen = document.getElementById("tooBadScreen");
  const carSelectionScreen = document.getElementById("carSelectionScreen");
  const yesButton = document.getElementById("yesButton");
  const noButton = document.getElementById("noButton");
  const proceedButton = document.getElementById("proceedButton");
  const muteButton = document.getElementById("menuMuteBtn");
  const carCards = Array.from(document.querySelectorAll(".car-option"));
  const recordsStrip = document.getElementById("menuRecords");

  let focusedCarIndex = Math.max(
    0,
    CAR_ORDER.indexOf(STORAGE.getSelectedCar())
  );

  const audio = new ArcadeAudio({
    autoTheme: true,
    onMuteChange: updateMuteButton,
  });

  function updateMuteButton(isMuted) {
    if (!muteButton) return;
    muteButton.textContent = isMuted ? "[M] AUDIO: OFF" : "[M] AUDIO: ON";
    muteButton.setAttribute("aria-pressed", String(isMuted));
    muteButton.classList.toggle("is-muted", isMuted);
  }

  function padScore(num) {
    const str = String(Math.floor(Math.abs(num || 0)));
    return str.length >= 6 ? str : "0".repeat(6 - str.length) + str;
  }

  function renderRecords() {
    if (!recordsStrip) return;
    const records = STORAGE.getAllRecords();
    recordsStrip.innerHTML = DIFFICULTY_LIST.map((diff) => {
      const rec = records[diff];
      const lapStr = rec.bestLapText || "--'--\"---";
      const scoreStr = rec.highScore > 0 ? padScore(rec.highScore) : "------";
      return (
        `<div class="record-badge record-${diff}">` +
        `<span class="record-tier">${diff.toUpperCase()}</span>` +
        `<span class="record-metric">BEST ${lapStr}</span>` +
        `<span class="record-metric">HI ${scoreStr}</span>` +
        `</div>`
      );
    }).join("");
  }

  function highlightCar(index, shouldFocus) {
    if (!carCards.length) return;
    focusedCarIndex = (index + carCards.length) % carCards.length;
    carCards.forEach((card, i) => {
      const isSelected = i === focusedCarIndex;
      card.classList.toggle("is-selected", isSelected);
      card.setAttribute("aria-pressed", String(isSelected));
      if (isSelected && shouldFocus) {
        card.focus();
      }
    });
  }

  function launchCar(carId) {
    if (!CARS[carId]) return;
    audio.unlock();
    audio.play("select");
    STORAGE.setSelectedCar(carId);
    global.location.href = "game.html";
  }

  function showCarSelection() {
    audio.unlock();
    audio.play("select");
    document.body.classList.remove("is-intro");
    introScreen.classList.add("hidden");
    tooBadScreen.classList.add("hidden");
    carSelectionScreen.classList.remove("hidden");
    renderRecords();
    highlightCar(focusedCarIndex, true);
  }

  function showTooBadScreen() {
    audio.unlock();
    audio.play("honk");
    introScreen.classList.add("hidden");
    tooBadScreen.classList.remove("hidden");
    if (proceedButton) proceedButton.focus();
  }

  if (yesButton) yesButton.addEventListener("click", showCarSelection);
  if (noButton) noButton.addEventListener("click", showTooBadScreen);
  if (proceedButton) proceedButton.addEventListener("click", showCarSelection);

  if (muteButton) {
    muteButton.addEventListener("click", () => {
      audio.toggleMute();
    });
  }

  carCards.forEach((card, index) => {
    card.addEventListener("mouseenter", () => {
      highlightCar(index, false);
    });
    card.addEventListener("focus", () => {
      highlightCar(index, false);
    });
    card.addEventListener("click", () => {
      launchCar(card.getAttribute("data-car"));
    });
  });

  global.addEventListener("keydown", (e) => {
    if (e.code === "KeyM") {
      e.preventDefault();
      audio.toggleMute();
      return;
    }

    const onCarSelect =
      carSelectionScreen && !carSelectionScreen.classList.contains("hidden");
    if (!onCarSelect) return;

    if (e.code === "ArrowRight" || e.code === "KeyD") {
      e.preventDefault();
      audio.unlock();
      audio.play("select");
      highlightCar(focusedCarIndex + 1, true);
    } else if (e.code === "ArrowLeft" || e.code === "KeyA") {
      e.preventDefault();
      audio.unlock();
      audio.play("select");
      highlightCar(focusedCarIndex - 1, true);
    } else if (e.code === "Enter" || e.code === "Space") {
      e.preventDefault();
      const activeCard = carCards[focusedCarIndex];
      if (activeCard) {
        launchCar(activeCard.getAttribute("data-car"));
      }
    }
  });

  updateMuteButton(audio.isMuted());
  renderRecords();
  highlightCar(focusedCarIndex, false);
})(window);
