import * as THREE from "three";

const ZEE = new THREE.Vector3(0, 0, 1);
const UP = new THREE.Vector3(0, 1, 0);
const RIGHT = new THREE.Vector3(1, 0, 0);
const Q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5)); // -90 deg X
const Q0 = new THREE.Quaternion();
const ALIGNED_QUAT = new THREE.Quaternion();
const EULER = new THREE.Euler();
const FWD = new THREE.Vector3();

function normalizeAngle(rad) {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export class GyroAimController {
  constructor() {
    this.isSecure = Boolean(window.isSecureContext);
    this.hasGyro = false;
    this.eventCount = 0;
    this.lastEventTime = 0;

    // 1.0 = true 1:1 room scale, 1.8 = seated horizontal boost
    this.yawScale = 1.0;

    this.rawQuat = new THREE.Quaternion();
    this.targetQuat = new THREE.Quaternion();
    this.smoothQuat = new THREE.Quaternion();

    this.hasYawAnchor = false;
    this.anchorRawYaw = 0;
    this.baseWorldYaw = 0;
    this.lastStableRawYaw = 0;
    this.accumulatedRawYaw = 0;
    this.pitchOffset = 0;

    // Desktop drag fallback (used automatically when gyro events aren't arriving)
    this.dragYaw = 0;
    this.dragPitch = 0;

    // Kick offset from weapon recoil (decaying pitch kick)
    this.recoilPitch = 0;
    this.recoilRoll = 0;

    this.headingDeg = 0;
    this.pitchDeg = 0;

    this._onOrientation = this._handleOrientation.bind(this);
    this._listening = false;
  }

  async start() {
    if (
      typeof DeviceOrientationEvent !== "undefined" &&
      typeof DeviceOrientationEvent.requestPermission === "function"
    ) {
      try {
        const res = await DeviceOrientationEvent.requestPermission();
        if (res !== "granted") {
          return { granted: false, reason: `Permission ${res}` };
        }
      } catch (err) {
        return { granted: false, reason: err?.message || "Permission error" };
      }
    }

    if (!this._listening) {
      window.addEventListener("deviceorientation", this._onOrientation, true);
      this._listening = true;
    }

    return { granted: true, reason: "Listening" };
  }

  stop() {
    if (this._listening) {
      window.removeEventListener("deviceorientation", this._onOrientation, true);
      this._listening = false;
    }
  }

  setYawScale(scale) {
    if (this.yawScale === scale) return;
    const prevHeading = this._currentWorldYaw();
    this.yawScale = scale;
    // Keep camera pointing in the same world direction across mode toggle
    if (this.hasGyro) {
      this.baseWorldYaw = prevHeading;
      this.anchorRawYaw = this.lastStableRawYaw;
      this.accumulatedRawYaw = 0;
    }
  }

  recenter() {
    if (this.hasGyro) {
      this.baseWorldYaw = 0;
      this.anchorRawYaw = this.lastStableRawYaw;
      this.accumulatedRawYaw = 0;
      this.hasYawAnchor = true;

      // Also zero vertical mounting/stance pitch while keeping horizon roll level
      this._buildYawAlignedQuat(ALIGNED_QUAT);
      FWD.set(0, 0, -1).applyQuaternion(ALIGNED_QUAT);
      const currentPitch = Math.asin(THREE.MathUtils.clamp(FWD.y, -1, 1));
      this.pitchOffset = THREE.MathUtils.clamp(-currentPitch, -1.15, 1.15);
    } else {
      this.dragYaw = 0;
      this.dragPitch = 0;
    }
  }

  applyDragDelta(dx, dy) {
    if (this.hasGyro) return;
    this.dragYaw -= dx * 0.0032;
    this.dragPitch = THREE.MathUtils.clamp(
      this.dragPitch - dy * 0.0028,
      -Math.PI * 0.45,
      Math.PI * 0.47
    );
  }

  addRecoil(pitchKick = 0.022, rollKick = 0.012) {
    this.recoilPitch = Math.min(0.11, this.recoilPitch + pitchKick);
    this.recoilRoll = (Math.random() - 0.5) * rollKick * 2;
  }

  _getScreenAngleRad() {
    const angle =
      (screen.orientation && typeof screen.orientation.angle === "number"
        ? screen.orientation.angle
        : window.orientation) || 0;
    return THREE.MathUtils.degToRad(angle);
  }

  _handleOrientation(event) {
    if (event.alpha === null || event.beta === null || event.gamma === null) {
      return;
    }

    const alpha = THREE.MathUtils.degToRad(event.alpha);
    const beta = THREE.MathUtils.degToRad(event.beta);
    const gamma = THREE.MathUtils.degToRad(event.gamma);
    const orient = this._getScreenAngleRad();

    EULER.set(beta, alpha, -gamma, "YXZ");
    this.rawQuat.setFromEuler(EULER);
    this.rawQuat.multiply(Q1);
    this.rawQuat.multiply(Q0.setFromAxisAngle(ZEE, -orient));

    // Extract raw horizontal heading away from zenith/nadir pole
    FWD.set(0, 0, -1).applyQuaternion(this.rawQuat);
    const horizLen = Math.hypot(FWD.x, FWD.z);

    if (horizLen > 0.22) {
      const rawYaw = Math.atan2(-FWD.x, -FWD.z);
      if (!this.hasYawAnchor) {
        this.lastStableRawYaw = rawYaw;
        this.anchorRawYaw = rawYaw;
        this.baseWorldYaw = 0;
        this.accumulatedRawYaw = 0;
        this.hasYawAnchor = true;
      } else {
        const delta = normalizeAngle(rawYaw - this.lastStableRawYaw);
        this.accumulatedRawYaw += delta;
        this.lastStableRawYaw = rawYaw;
      }
    }

    if (!this.hasGyro) {
      this.hasGyro = true;
      // Calibrate both yaw & pitch and snap smoothing on first live gyro packet
      this.recenter();
      this._buildTargetQuat();
      this.smoothQuat.copy(this.targetQuat);
    }

    this.eventCount += 1;
    this.lastEventTime = performance.now();
  }

  _currentWorldYaw() {
    if (!this.hasGyro) return this.dragYaw;
    return this.baseWorldYaw + this.accumulatedRawYaw * this.yawScale;
  }

  _buildYawAlignedQuat(outQuat) {
    if (!this.hasGyro) {
      EULER.set(this.dragPitch, this.dragYaw, 0, "YXZ");
      outQuat.setFromEuler(EULER);
      return;
    }

    if (this.yawScale === 1) {
      const yawOffset = this.baseWorldYaw - this.anchorRawYaw;
      Q0.setFromAxisAngle(UP, yawOffset);
      outQuat.copy(Q0).multiply(this.rawQuat);
      return;
    }

    // Seated Boost: keep pitch/roll physically level while scaling horizontal turn
    const invRawYaw = new THREE.Quaternion().setFromAxisAngle(
      UP,
      -this.lastStableRawYaw
    );
    const tiltQuat = invRawYaw.multiply(this.rawQuat.clone());
    const scaledYaw = this.baseWorldYaw + this.accumulatedRawYaw * this.yawScale;
    Q0.setFromAxisAngle(UP, scaledYaw);
    outQuat.copy(Q0).multiply(tiltQuat);
  }

  _buildTargetQuat() {
    this._buildYawAlignedQuat(this.targetQuat);
    if (this.hasGyro && Math.abs(this.pitchOffset) > 0.0001) {
      Q0.setFromAxisAngle(RIGHT, this.pitchOffset);
      this.targetQuat.multiply(Q0);
    }
  }

  update(camera, dt) {
    this._buildTargetQuat();

    if (this.hasGyro) {
      const alpha = Math.min(1, dt * 36);
      this.smoothQuat.slerp(this.targetQuat, alpha);
    } else {
      const alpha = Math.min(1, dt * 24);
      this.smoothQuat.slerp(this.targetQuat, alpha);
    }

    // Decay recoil
    this.recoilPitch *= Math.exp(-dt * 18);
    this.recoilRoll *= Math.exp(-dt * 16);

    camera.quaternion.copy(this.smoothQuat);
    if (this.recoilPitch > 0.0005 || Math.abs(this.recoilRoll) > 0.0005) {
      EULER.set(this.recoilPitch, 0, this.recoilRoll, "YXZ");
      Q0.setFromEuler(EULER);
      camera.quaternion.multiply(Q0);
    }

    // Compute clean compass heading (0..360, 0 = North / -Z) & pitch
    FWD.set(0, 0, -1).applyQuaternion(camera.quaternion);
    const yawRad = Math.atan2(FWD.x, -FWD.z); // clockwise from North (-Z)
    this.headingDeg = (THREE.MathUtils.radToDeg(yawRad) + 360) % 360;
    this.pitchDeg = THREE.MathUtils.radToDeg(
      Math.asin(THREE.MathUtils.clamp(FWD.y, -1, 1))
    );
  }
}
