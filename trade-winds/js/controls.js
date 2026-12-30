export function createControls() {
  const keys = new Set();
  const state = {
    rudder: 0,
    sheet: 0.42,
    sheetHeld: 0,
    autoTrim: false,
    resetQueued: false,
    pointerRudder: 0,
  };

  function onKey(e, down) {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " ", "a", "d", "w", "s", "r"].includes(k) || k === " ") {
      e.preventDefault();
    }
    if (down) keys.add(k);
    else keys.delete(k);
    if (down && (k === " " || k === "Spacebar")) {
      state.autoTrim = !state.autoTrim;
    }
    if (down && k === "r") state.resetQueued = true;
  }

  window.addEventListener("keydown", (e) => onKey(e, true));
  window.addEventListener("keyup", (e) => onKey(e, false));

  function bindHold(el, value) {
    const start = (ev) => {
      ev.preventDefault();
      state.pointerRudder = value;
      el.classList.add("active");
    };
    const end = () => {
      if (state.pointerRudder === value) state.pointerRudder = 0;
      el.classList.remove("active");
    };
    el.addEventListener("pointerdown", start);
    el.addEventListener("pointerup", end);
    el.addEventListener("pointerleave", end);
    el.addEventListener("pointercancel", end);
  }

  document.querySelectorAll("[data-rudder]").forEach((el) => {
    bindHold(el, Number(el.getAttribute("data-rudder")));
  });

  const slider = document.getElementById("sheet-slider");
  slider.addEventListener("input", () => {
    state.sheet = Number(slider.value) / 100;
    state.autoTrim = false;
  });

  document.getElementById("btn-autotrim").addEventListener("click", () => {
    state.autoTrim = !state.autoTrim;
  });

  function sample(dt, boat) {
    let rudder = state.pointerRudder;
    if (keys.has("a") || keys.has("ArrowLeft")) rudder -= 1;
    if (keys.has("d") || keys.has("ArrowRight")) rudder += 1;
    rudder = Math.max(-1, Math.min(1, rudder));

    let sheetDelta = 0;
    if (keys.has("w") || keys.has("ArrowUp")) sheetDelta -= 0.55;
    if (keys.has("s") || keys.has("ArrowDown")) sheetDelta += 0.55;
    if (sheetDelta !== 0) {
      state.autoTrim = false;
      state.sheet = Math.max(0.05, Math.min(1, state.sheet + sheetDelta * dt));
      slider.value = String(Math.round(state.sheet * 100));
    } else if (!state.autoTrim) {
      state.sheet = Number(slider.value) / 100;
    } else {
      state.sheet = boat.sheet;
      slider.value = String(Math.round(boat.sheet * 100));
    }

    const reset = state.resetQueued;
    state.resetQueued = false;
    return {
      rudder,
      sheet: state.sheet,
      autoTrim: state.autoTrim,
      reset,
    };
  }

  function syncFromBoat(boat) {
    state.sheet = boat.sheet;
    slider.value = String(Math.round(boat.sheet * 100));
  }

  function setAutoTrim(on) {
    state.autoTrim = on;
  }

  return { sample, syncFromBoat, setAutoTrim, state };
}
