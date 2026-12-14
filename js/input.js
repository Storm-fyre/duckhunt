export class InputManager {
  constructor({ onFire, onZoomStep, onRecenter, onDragDelta, isGyroActive, onLog }) {
    this.onFire = onFire;
    this.onZoomStep = onZoomStep;
    this.onRecenter = onRecenter;
    this.onDragDelta = onDragDelta;
    this.isGyroActive = isGyroActive;
    this.onLog = onLog;

    this.logs = [];
    this.lastWheelAt = 0;

    // Desktop drag tracking when gyro isn't active
    this.dragging = false;
    this.downPointerId = null;
    this.downX = 0;
    this.downY = 0;
    this.lastX = 0;
    this.lastY = 0;
    this.dragMoved = false;

    this._bind();
  }

  _isHudTarget(target) {
    return Boolean(target && target.closest && target.closest(".hud-interactive"));
  }

  _record(entry) {
    this.logs.unshift(entry);
    if (this.logs.length > 3) {
      this.logs.pop();
    }
    this.onLog?.(this.logs.join("  |  "));
  }

  _bind() {
    window.addEventListener("pointerdown", (e) => {
      if (this._isHudTarget(e.target)) return;

      this._record(`down:${e.pointerType} b=${e.button} mask=${e.buttons}`);

      if (e.button === 0) {
        if (this.isGyroActive()) {
          // On physical rig with gyro active, every left-click fires instantly
          this.onFire?.();
        } else {
          // On PC fallback, support drag-to-look and click-to-shoot
          this.dragging = true;
          this.downPointerId = e.pointerId;
          this.downX = e.clientX;
          this.downY = e.clientY;
          this.lastX = e.clientX;
          this.lastY = e.clientY;
          this.dragMoved = false;
        }
      } else if (e.button === 1) {
        e.preventDefault();
        this.onRecenter?.();
      } else if (e.button === 2) {
        e.preventDefault();
        this.onZoomStep?.(1);
      }
    });

    window.addEventListener("pointermove", (e) => {
      if (!this.dragging || e.pointerId !== this.downPointerId) return;
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;

      if (Math.hypot(e.clientX - this.downX, e.clientY - this.downY) > 6) {
        this.dragMoved = true;
      }

      this.onDragDelta?.(dx, dy);
    });

    const endDrag = (e) => {
      if (!this.dragging || e.pointerId !== this.downPointerId) return;
      const shouldShoot = !this.dragMoved && e.type === "pointerup";
      this.dragging = false;
      this.downPointerId = null;
      if (shouldShoot) {
        this.onFire?.();
      }
    };

    window.addEventListener("pointerup", endDrag);
    window.addEventListener("pointercancel", endDrag);

    window.addEventListener("auxclick", (e) => {
      if (this._isHudTarget(e.target)) return;
      e.preventDefault();
      this._record(`aux b=${e.button}`);
    });

    window.addEventListener("contextmenu", (e) => {
      if (this._isHudTarget(e.target)) return;
      e.preventDefault();
      this._record("contextmenu:prevented");
    });

    window.addEventListener(
      "wheel",
      (e) => {
        if (this._isHudTarget(e.target)) return;
        e.preventDefault();
        const now = performance.now();
        this._record(`wheel dy=${Math.round(e.deltaY)}`);
        if (now - this.lastWheelAt < 110) return;
        this.lastWheelAt = now;

        if (e.deltaY < 0) {
          this.onZoomStep?.(1);
        } else if (e.deltaY > 0) {
          this.onZoomStep?.(-1);
        }
      },
      { passive: false }
    );

    // Keyboard shortcuts for quick desktop debugging
    window.addEventListener("keydown", (e) => {
      if (e.code === "Space") {
        e.preventDefault();
        this.onFire?.();
      } else if (e.code === "KeyR") {
        this.onRecenter?.();
      } else if (e.code === "KeyZ") {
        this.onZoomStep?.(1);
      }
    });
  }
}
