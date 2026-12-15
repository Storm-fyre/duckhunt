import * as THREE from "three";

const DUCK_TYPES = {
  normal: {
    name: "MALLARD",
    points: 100,
    hp: 1,
    speed: 7.5,
    hitRadius: 1.55,
    bodyColor: 0x7c5c43,
    headColor: 0x1e845c,
    wingColor: 0x4b749f,
    arrowClass: "",
  },
  ace: {
    name: "GOLDEN ACE",
    points: 300,
    hp: 1,
    speed: 12.2,
    hitRadius: 1.45,
    bodyColor: 0xffc83b,
    headColor: 0xfff08a,
    wingColor: 0x4be3ff,
    arrowClass: "golden",
  },
  bomber: {
    name: "ARMORED BRUTE",
    points: 250,
    hp: 2,
    speed: 6.2,
    hitRadius: 1.9,
    bodyColor: 0x2c2838,
    headColor: 0xd93855,
    wingColor: 0x78283e,
    arrowClass: "bomber",
  },
};

export const ZOOM_LEVELS = [1.0, 2.0, 3.5];
const BASE_FOV = 68;

const THEME_PALETTES = {
  dusk: {
    skyTop: 0x0b1332,
    skyMid: 0x283c72,
    skyHorizon: 0xf28b50,
    fogColor: 0x1f2848,
    fogDensity: 0.0075,
    sunDir: [-0.65, 0.24, -0.72],
    sunColor: 0xffd27d,
    sunLightColor: 0xffcb88,
    sunLightIntensity: 1.9,
    hemiSky: 0x9dc2ff,
    hemiGround: 0x2a2438,
    hemiIntensity: 1.15,
    lakeColor: 0x16314c,
    ringCenterColor: 0x4be3ff,
    ringOuterColor: 0x557aa6,
    mountainColor: 0x1b233d,
    pineColor: 0x183c38,
    cloudColor: 0xffc6a8,
    cloudEmissive: 0x3b234a,
    cloudEmissiveIntensity: 0.35,
    moteColor: 0xffdf8e,
    moteOpacity: 0.7,
    exposure: 1.15,
  },
  day: {
    skyTop: 0x1a6fe3,
    skyMid: 0x62b8ff,
    skyHorizon: 0xdff4ff,
    fogColor: 0xaedcff,
    fogDensity: 0.0048,
    sunDir: [-0.48, 0.56, -0.68],
    sunColor: 0xfff8cf,
    sunLightColor: 0xfff5dc,
    sunLightIntensity: 2.2,
    hemiSky: 0xd9f2ff,
    hemiGround: 0x4c7050,
    hemiIntensity: 1.45,
    lakeColor: 0x1e76a3,
    ringCenterColor: 0xffffff,
    ringOuterColor: 0x8be8ff,
    mountainColor: 0x3c5b6e,
    pineColor: 0x226b44,
    cloudColor: 0xffffff,
    cloudEmissive: 0x8db9e6,
    cloudEmissiveIntensity: 0.22,
    moteColor: 0xffffff,
    moteOpacity: 0.4,
    exposure: 1.04,
  },
};

const DIFFICULTY_PRESETS = {
  easy: {
    label: "EASY FLIGHT",
    speedMult: 0.78,
    scaleMult: 1.25,
    hitRadiusMult: 1.32,
    baseActive: 3,
    waveRamp: 0.9,
    maxActive: 7,
    spawnDelayMin: 0.65,
    spawnDelayBase: 1.65,
    aceChanceBoost: -0.05,
    bomberMinWave: 3,
  },
  medium: {
    label: "GOLDEN HOUR FLIGHT",
    speedMult: 1.0,
    scaleMult: 1.0,
    hitRadiusMult: 1.0,
    baseActive: 4,
    waveRamp: 1.2,
    maxActive: 9,
    spawnDelayMin: 0.45,
    spawnDelayBase: 1.35,
    aceChanceBoost: 0,
    bomberMinWave: 2,
  },
  hard: {
    label: "ACE CHALLENGE",
    speedMult: 1.28,
    scaleMult: 0.82,
    hitRadiusMult: 0.86,
    baseActive: 5,
    waveRamp: 1.4,
    maxActive: 11,
    spawnDelayMin: 0.32,
    spawnDelayBase: 1.05,
    aceChanceBoost: 0.08,
    bomberMinWave: 1,
  },
};

export class DuckShooterGame {
  constructor({ canvas, gyro, audio, ui }) {
    this.canvas = canvas;
    this.gyro = gyro;
    this.audio = audio;
    this.ui = ui;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x1f2848, 0.0075);

    this.camera = new THREE.PerspectiveCamera(
      BASE_FOV,
      window.innerWidth / window.innerHeight,
      0.1,
      400
    );
    this.camera.position.set(0, 1.65, 0);

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    this.ducks = [];
    this.feathers = [];
    this.tracers = [];
    this.splashes = [];
    this.buoys = [];
    this.clouds = [];
    this.rangeRings = [];

    this.theme = "day";
    this.difficulty = "medium";

    this.score = 0;
    this.hits = 0;
    this.shots = 0;
    this.streak = 0;
    this.wave = 1;
    this.waveKills = 0;
    this.killsPerWave = 8;

    this.zoomIndex = 0;
    this.currentFov = BASE_FOV;
    this.lastShotAt = 0;

    this.running = false;
    this.paused = false;
    this.elapsed = 0;
    this.spawnTimer = 0;
    this.fpsFrames = 0;
    this.fpsTimer = 0;
    this.currentFps = 60;

    this.raycaster = new THREE.Raycaster();
    this._tempVec = new THREE.Vector3();
    this._tempLocal = new THREE.Vector3();
    this.featherGeo = new THREE.PlaneGeometry(0.28, 0.14);

    this._buildEnvironment();
    this.setTheme(this.theme);
    this._bindResize();
  }

  _bindResize() {
    window.addEventListener("resize", () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  _buildEnvironment() {
    // Sunset / twilight gradient sky dome
    const skyGeo = new THREE.SphereGeometry(240, 32, 20);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x0b1332) },
        midColor: { value: new THREE.Color(0x283c72) },
        horizonColor: { value: new THREE.Color(0xf28b50) },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 horizonColor;
        varying vec3 vWorldPos;
        void main() {
          float h = normalize(vWorldPos).y;
          vec3 col = mix(horizonColor, midColor, smoothstep(-0.04, 0.25, h));
          col = mix(col, topColor, smoothstep(0.22, 0.78, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.scene.add(new THREE.Mesh(skyGeo, this.skyMat));

    // Glowing Sun Disc (slightly West-North-West so lighting hits ducks cleanly)
    const sunDir = new THREE.Vector3(-0.65, 0.24, -0.72).normalize();
    this.sunMat = new THREE.MeshBasicMaterial({ color: 0xffd27d, fog: false });
    this.sunMesh = new THREE.Mesh(new THREE.CircleGeometry(14, 24), this.sunMat);
    this.sunMesh.position.copy(sunDir).multiplyScalar(195);
    this.sunMesh.lookAt(0, 1.65, 0);
    this.scene.add(this.sunMesh);

    // Lighting
    this.hemiLight = new THREE.HemisphereLight(0x9dc2ff, 0x2a2438, 1.15);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffcb88, 1.9);
    this.sunLight.position.copy(sunDir).multiplyScalar(90);
    this.scene.add(this.sunLight);

    // Muzzle flash point light attached near player
    this.muzzleLight = new THREE.PointLight(0xffcb6b, 0, 14);
    this.muzzleLight.position.set(0, 1.6, 0);
    this.scene.add(this.muzzleLight);

    // Lake Surface
    const lakeGeo = new THREE.CircleGeometry(110, 64);
    lakeGeo.rotateX(-Math.PI / 2);
    this.lakeMat = new THREE.MeshStandardMaterial({
      color: 0x16314c,
      roughness: 0.22,
      metalness: 0.55,
    });
    const lake = new THREE.Mesh(lakeGeo, this.lakeMat);
    lake.position.y = -1.8;
    this.scene.add(lake);

    // Subtle concentric range rings on water to anchor 360 depth
    [16, 32, 52].forEach((radius, idx) => {
      const ringGeo = new THREE.RingGeometry(radius - 0.08, radius + 0.08, 72);
      ringGeo.rotateX(-Math.PI / 2);
      const isCenter = idx === 1;
      const ringMat = new THREE.MeshBasicMaterial({
        color: isCenter ? 0x4be3ff : 0x557aa6,
        transparent: true,
        opacity: isCenter ? 0.26 : 0.14,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.y = -1.78;
      this.scene.add(ring);
      this.rangeRings.push({ mat: ringMat, isCenter });
    });

    // 360° Mountains & Pine Tree Shoreline
    this.mountainMat = new THREE.MeshStandardMaterial({
      color: 0x1b233d,
      roughness: 0.95,
      flatShading: true,
    });
    this.pineMat = new THREE.MeshStandardMaterial({
      color: 0x183c38,
      roughness: 0.9,
      flatShading: true,
    });
    const trunkMat = new THREE.MeshStandardMaterial({
      color: 0x4a3123,
      roughness: 0.95,
    });

    for (let i = 0; i < 36; i++) {
      const angle = (i / 36) * Math.PI * 2;
      const dist = 82 + (i % 3) * 9;
      const h = 14 + ((i * 7) % 16);
      const r = 10 + ((i * 5) % 8);
      const mtn = new THREE.Mesh(new THREE.ConeGeometry(r, h, 5), this.mountainMat);
      mtn.position.set(Math.cos(angle) * dist, h * 0.5 - 2.2, Math.sin(angle) * dist);
      mtn.rotation.y = i * 0.7;
      this.scene.add(mtn);
    }

    for (let i = 0; i < 48; i++) {
      const angle = (i / 48) * Math.PI * 2 + 0.05;
      const dist = 56 + (i % 4) * 3.2;
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 2.2, 6), trunkMat);
      trunk.position.y = 1.1;
      const crown1 = new THREE.Mesh(new THREE.ConeGeometry(1.7, 4.4, 6), this.pineMat);
      crown1.position.y = 3.8;
      const crown2 = new THREE.Mesh(new THREE.ConeGeometry(1.25, 3.4, 6), this.pineMat);
      crown2.position.y = 5.6;
      tree.add(trunk, crown1, crown2);
      tree.position.set(Math.cos(angle) * dist, -1.8, Math.sin(angle) * dist);
      const s = 0.8 + (i % 4) * 0.25;
      tree.scale.setScalar(s);
      this.scene.add(tree);
    }

    // 4 Cardinal Glowing Buoy Beacons (N / E / S / W)
    const cardinals = [
      { angle: 0, color: 0x4be3ff }, // North (-Z)
      { angle: Math.PI / 2, color: 0xffcf56 }, // East (+X)
      { angle: Math.PI, color: 0xff5d73 }, // South (+Z)
      { angle: -Math.PI / 2, color: 0x44e596 }, // West (-X)
    ];

    cardinals.forEach((c, idx) => {
      const buoy = new THREE.Group();
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.65, 0.85, 0.7, 10),
        new THREE.MeshStandardMaterial({ color: 0x26344d, roughness: 0.5 })
      );
      const mast = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.1, 2.4, 8),
        new THREE.MeshStandardMaterial({ color: 0xcfd8ea })
      );
      mast.position.y = 1.4;
      const beacon = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.42, 0),
        new THREE.MeshBasicMaterial({ color: c.color })
      );
      beacon.position.y = 2.75;
      buoy.add(base, mast, beacon);

      const dist = 32;
      buoy.position.set(Math.sin(c.angle) * dist, -1.65, -Math.cos(c.angle) * dist);
      buoy.userData = { phase: idx * 1.4, beacon };
      this.scene.add(buoy);
      this.buoys.push(buoy);
    });

    // Stylized Low-Poly Clouds around 360°
    this.cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffc6a8,
      emissive: 0x3b234a,
      emissiveIntensity: 0.35,
      roughness: 0.9,
      flatShading: true,
    });
    for (let i = 0; i < 18; i++) {
      const group = new THREE.Group();
      const puffs = 3 + (i % 2);
      for (let p = 0; p < puffs; p++) {
        const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(3.5 - p * 0.5, 0), this.cloudMat);
        puff.position.set((p - 1) * 3.1, (p % 2) * 0.9, 0);
        group.add(puff);
      }
      const angle = (i / 18) * Math.PI * 2;
      const dist = 88 + (i % 3) * 14;
      const y = 22 + (i % 5) * 4.5;
      group.position.set(Math.cos(angle) * dist, y, Math.sin(angle) * dist);
      group.lookAt(0, y, 0);
      group.userData = { angle, dist, y, speed: 0.012 + (i % 3) * 0.004 };
      this.scene.add(group);
      this.clouds.push(group);
    }

    // Floating Ambient Golden Motes
    const moteCount = 150;
    const moteGeo = new THREE.BufferGeometry();
    const motePos = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 6 + Math.random() * 28;
      motePos[i * 3] = Math.cos(a) * r;
      motePos[i * 3 + 1] = Math.random() * 14 - 0.5;
      motePos[i * 3 + 2] = Math.sin(a) * r;
    }
    moteGeo.setAttribute("position", new THREE.BufferAttribute(motePos, 3));
    this.moteMat = new THREE.PointsMaterial({
      color: 0xffdf8e,
      size: 0.16,
      transparent: true,
      opacity: 0.7,
    });
    this.motes = new THREE.Points(moteGeo, this.moteMat);
    this.scene.add(this.motes);
  }

  setTheme(theme) {
    const palette = THEME_PALETTES[theme];
    if (!palette) return;
    this.theme = theme;

    this.skyMat.uniforms.topColor.value.setHex(palette.skyTop);
    this.skyMat.uniforms.midColor.value.setHex(palette.skyMid);
    this.skyMat.uniforms.horizonColor.value.setHex(palette.skyHorizon);

    this.scene.fog.color.setHex(palette.fogColor);
    this.scene.fog.density = palette.fogDensity;

    const sunDir = new THREE.Vector3(...palette.sunDir).normalize();
    this.sunMat.color.setHex(palette.sunColor);
    this.sunMesh.position.copy(sunDir).multiplyScalar(195);
    this.sunMesh.lookAt(0, 1.65, 0);

    this.sunLight.position.copy(sunDir).multiplyScalar(90);
    this.sunLight.color.setHex(palette.sunLightColor);
    this.sunLight.intensity = palette.sunLightIntensity;

    this.hemiLight.color.setHex(palette.hemiSky);
    this.hemiLight.groundColor.setHex(palette.hemiGround);
    this.hemiLight.intensity = palette.hemiIntensity;

    this.lakeMat.color.setHex(palette.lakeColor);
    for (const r of this.rangeRings) {
      r.mat.color.setHex(r.isCenter ? palette.ringCenterColor : palette.ringOuterColor);
    }

    this.mountainMat.color.setHex(palette.mountainColor);
    this.pineMat.color.setHex(palette.pineColor);
    this.cloudMat.color.setHex(palette.cloudColor);
    this.cloudMat.emissive.setHex(palette.cloudEmissive);
    this.cloudMat.emissiveIntensity = palette.cloudEmissiveIntensity;

    this.moteMat.color.setHex(palette.moteColor);
    this.moteMat.opacity = palette.moteOpacity;

    this.renderer.toneMappingExposure = palette.exposure;
    document.body.classList.toggle("theme-day", theme === "day");
  }

  setDifficulty(difficulty) {
    if (DIFFICULTY_PRESETS[difficulty]) {
      this.difficulty = difficulty;
    }
  }

  _createDuckMesh(kind) {
    const cfg = DUCK_TYPES[kind];
    const group = new THREE.Group();

    const bodyMat = new THREE.MeshStandardMaterial({
      color: cfg.bodyColor,
      roughness: 0.45,
      metalness: kind === "ace" ? 0.45 : 0.1,
      emissive: kind === "ace" ? 0x553b00 : 0x000000,
      emissiveIntensity: kind === "ace" ? 0.45 : 0,
      flatShading: true,
    });
    const headMat = new THREE.MeshStandardMaterial({
      color: cfg.headColor,
      roughness: 0.35,
      metalness: kind === "ace" ? 0.5 : 0.15,
      emissive: kind === "bomber" ? 0x450918 : 0x000000,
      flatShading: true,
    });
    const wingMat = new THREE.MeshStandardMaterial({
      color: cfg.wingColor,
      roughness: 0.4,
      flatShading: true,
    });
    const billMat = new THREE.MeshStandardMaterial({
      color: 0xff8c2b,
      roughness: 0.35,
      flatShading: true,
    });

    // Body (+Z is forward for duck model)
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.62, 10, 8), bodyMat);
    body.scale.set(0.78, 0.72, 1.35);
    group.add(body);

    // White collar on Mallard
    if (kind === "normal") {
      const collar = new THREE.Mesh(
        new THREE.TorusGeometry(0.28, 0.06, 6, 12),
        new THREE.MeshStandardMaterial({ color: 0xf4f7ff })
      );
      collar.position.set(0, 0.25, 0.62);
      collar.rotation.x = Math.PI * 0.35;
      group.add(collar);
    }

    // Neck + Head
    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.34, 0), headMat);
    head.position.set(0, 0.42, 0.78);
    group.add(head);

    // Bill
    const bill = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.46, 5), billMat);
    bill.rotation.x = Math.PI / 2;
    bill.scale.set(1.2, 1, 0.55);
    bill.position.set(0, 0.38, 1.16);
    group.add(bill);

    // Tail
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.55, 5), wingMat);
    tail.rotation.x = -Math.PI * 0.38;
    tail.position.set(0, 0.15, -0.92);
    group.add(tail);

    // Hinged Wings
    const wingGeo = new THREE.BoxGeometry(1.15, 0.08, 0.55);
    const leftPivot = new THREE.Group();
    leftPivot.position.set(0.32, 0.14, 0.05);
    const leftWing = new THREE.Mesh(wingGeo, wingMat);
    leftWing.position.set(0.56, 0, 0);
    leftPivot.add(leftWing);

    const rightPivot = new THREE.Group();
    rightPivot.position.set(-0.32, 0.14, 0.05);
    const rightWing = new THREE.Mesh(wingGeo, wingMat);
    rightWing.position.set(-0.56, 0, 0);
    rightPivot.add(rightWing);

    group.add(leftPivot, rightPivot);

    const diff = DIFFICULTY_PRESETS[this.difficulty] || DIFFICULTY_PRESETS.medium;
    const baseScale = kind === "bomber" ? 1.32 : kind === "ace" ? 0.92 : 1.0;
    group.scale.setScalar(baseScale * diff.scaleMult);

    return { group, leftPivot, rightPivot };
  }

  _pickDuckKind() {
    const diff = DIFFICULTY_PRESETS[this.difficulty] || DIFFICULTY_PRESETS.medium;
    const r = Math.random();
    const aceThreshold = Math.max(0.06, Math.min(0.32, 0.14 + this.wave * 0.03 + diff.aceChanceBoost));
    if (r < aceThreshold) {
      return "ace";
    }
    if (this.wave >= diff.bomberMinWave && r > 0.78 - Math.min(0.18, this.wave * 0.03)) {
      return "bomber";
    }
    return "normal";
  }

  spawnDuck(forceAroundBack = false) {
    const diff = DIFFICULTY_PRESETS[this.difficulty] || DIFFICULTY_PRESETS.medium;
    const kind = this._pickDuckKind();
    const cfg = DUCK_TYPES[kind];
    const { group, leftPivot, rightPivot } = this._createDuckMesh(kind);

    // Pick azimuth: optionally bias behind/to the sides of camera to encourage 360 turning!
    const camFwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    const camAzimuth = Math.atan2(camFwd.x, camFwd.z);
    let spawnAzimuth;
    if (forceAroundBack) {
      const offset = (Math.random() < 0.5 ? 1 : -1) * (Math.PI * 0.55 + Math.random() * Math.PI * 0.42);
      spawnAzimuth = camAzimuth + offset;
    } else {
      spawnAzimuth = Math.random() * Math.PI * 2;
    }

    const radius = 22 + Math.random() * 20;
    const baseY = 3.2 + Math.random() * 11.5;
    const direction = Math.random() < 0.5 ? 1 : -1;
    const speed = cfg.speed * diff.speedMult * (1 + (this.wave - 1) * 0.06);

    const duck = {
      kind,
      cfg,
      hp: cfg.hp,
      hitRadius: cfg.hitRadius * diff.hitRadiusMult,
      group,
      leftPivot,
      rightPivot,
      azimuth: spawnAzimuth,
      angularSpeed: (speed / radius) * direction,
      radius,
      baseRadius: radius,
      baseY,
      bobAmp: kind === "ace" ? 2.6 : 1.35,
      bobFreq: kind === "ace" ? 2.4 : 1.3,
      phase: Math.random() * Math.PI * 2,
      flapPhase: Math.random() * Math.PI * 2,
      state: "flying", // 'flying' | 'falling'
      fallVelY: 0,
      spinVel: 0,
      prevPos: new THREE.Vector3(),
    };

    this._positionDuck(duck, 0);
    duck.prevPos.copy(duck.group.position);
    this.scene.add(group);
    this.ducks.push(duck);

    // 3D spatial quack so you hear ducks spawning behind/beside you
    this.audio.playQuackAt(
      group.position.x,
      group.position.y,
      group.position.z,
      kind
    );
  }

  _positionDuck(duck, dt) {
    duck.azimuth += duck.angularSpeed * dt;
    duck.phase += duck.bobFreq * dt;
    duck.flapPhase += (duck.kind === "ace" ? 18 : 13) * dt;

    const r =
      duck.baseRadius +
      Math.sin(duck.phase * 0.7) * (duck.kind === "bomber" ? 4.5 : 2.5);
    const x = Math.sin(duck.azimuth) * r;
    const z = Math.cos(duck.azimuth) * r;
    const y = Math.max(1.2, duck.baseY + Math.sin(duck.phase) * duck.bobAmp);

    duck.prevPos.copy(duck.group.position);
    duck.group.position.set(x, y, z);

    if (dt > 0) {
      const lookTarget = duck.group.position
        .clone()
        .add(duck.group.position.clone().sub(duck.prevPos));
      duck.group.lookAt(lookTarget);
    }

    const flap = Math.sin(duck.flapPhase) * 0.78;
    duck.leftPivot.rotation.z = flap;
    duck.rightPivot.rotation.z = -flap;
  }

  _clearActiveEntities() {
    this.ducks.forEach((d) => this.scene.remove(d.group));
    this.ducks = [];

    this.feathers.forEach((f) => {
      this.scene.remove(f.mesh);
      f.mesh.material.dispose();
    });
    this.feathers = [];

    this.tracers.forEach((t) => {
      this.scene.remove(t.line);
      t.line.geometry.dispose();
      t.line.material.dispose();
    });
    this.tracers = [];

    this.splashes.forEach((s) => {
      this.scene.remove(s.mesh);
      s.mesh.geometry.dispose();
      s.mesh.material.dispose();
    });
    this.splashes = [];
  }

  start() {
    this.running = true;
    this.paused = false;
    this.score = 0;
    this.hits = 0;
    this.shots = 0;
    this.streak = 0;
    this.wave = 1;
    this.waveKills = 0;
    this._syncHudStats();

    this._clearActiveEntities();

    const diff = DIFFICULTY_PRESETS[this.difficulty] || DIFFICULTY_PRESETS.medium;
    // Seed initial 360 flight
    this.spawnDuck(false);
    this.spawnDuck(false);
    this.spawnDuck(true);
    this.spawnDuck(true);
    this.ui.showWaveBanner(`WAVE 1 — ${diff.label}`);
    this.audio.playWaveChime();
  }

  setPaused(paused) {
    this.paused = Boolean(paused);
    if (this.paused) {
      this.ui.renderEdgeArrows([]);
    }
  }

  stop() {
    this.running = false;
    this.paused = false;
    this._clearActiveEntities();
    this.ui.renderEdgeArrows([]);
  }

  stepZoom(dir = 1) {
    if (dir > 0) {
      this.zoomIndex = (this.zoomIndex + 1) % ZOOM_LEVELS.length;
    } else {
      this.zoomIndex = (this.zoomIndex - 1 + ZOOM_LEVELS.length) % ZOOM_LEVELS.length;
    }
    const zoom = ZOOM_LEVELS[this.zoomIndex];
    this.audio.playZoomClick(zoom);
    this.ui.setZoomDisplay(zoom, this.zoomIndex + 1);
  }

  fire() {
    if (!this.running || this.paused) return;
    const now = performance.now();
    if (now - this.lastShotAt < 125) return;
    this.lastShotAt = now;

    this.shots += 1;
    const zoom = ZOOM_LEVELS[this.zoomIndex];
    this.audio.playShot(zoom);
    this.gyro.addRecoil(0.022 / Math.sqrt(zoom), 0.012);
    this.ui.triggerReticleRecoil();

    // Muzzle flash
    this.muzzleLight.position.copy(this.camera.position);
    this.muzzleLight.intensity = 4.2;

    // Ray straight through center reticle (0, 0)
    this.raycaster.setFromCamera(new THREE.Vector2(0, 0), this.camera);
    const ray = this.raycaster.ray;

    let bestDuck = null;
    let bestDist = Infinity;

    for (const duck of this.ducks) {
      if (duck.state !== "flying") continue;
      const toDuck = duck.group.position.clone().sub(ray.origin);
      const along = toDuck.dot(ray.direction);
      if (along < 1.5 || along > 110) continue;

      const closestPt = ray.origin.clone().addScaledVector(ray.direction, along);
      const perpDist = closestPt.distanceTo(duck.group.position);

      // Slightly generous radius at medium/long distance for gyro fun
      const effectiveRadius = duck.hitRadius + along * 0.015;
      if (perpDist <= effectiveRadius && along < bestDist) {
        bestDist = along;
        bestDuck = duck;
      }
    }

    const tracerEnd = bestDuck
      ? bestDuck.group.position.clone()
      : ray.origin.clone().addScaledVector(ray.direction, 65);
    this._spawnTracer(tracerEnd, Boolean(bestDuck));

    if (bestDuck) {
      const damage = bestDuck.kind === "bomber" && zoom >= 2.0 ? 2 : 1;
      bestDuck.hp -= damage;

      if (bestDuck.hp <= 0) {
        this.hits += 1;
        this.streak += 1;
        const mult = Math.min(5, 1 + Math.floor((this.streak - 1) / 2));
        const earned = bestDuck.cfg.points * mult;
        this.score += earned;
        this.waveKills += 1;

        this.audio.playHit(this.streak, bestDuck.kind === "ace");
        this.ui.flashHitmarker(true);
        this._spawnFeathers(bestDuck.group.position, bestDuck.cfg);

        const label =
          bestDuck.kind === "ace"
            ? `+${earned} ACE!`
            : mult > 1
            ? `+${earned} x${mult}`
            : `+${earned}`;
        const popupType = bestDuck.kind === "ace" ? "ace" : "normal";
        this._emitWorldPopup(bestDuck.group.position, label, popupType);

        bestDuck.state = "falling";
        bestDuck.fallVelY = 1.8;
        bestDuck.spinVel = (Math.random() < 0.5 ? 1 : -1) * 11;

        if (this.waveKills >= this.killsPerWave) {
          this.wave += 1;
          this.waveKills = 0;
          this.audio.playWaveChime();
          const titles = [
            "CROSSWIND FLOCK",
            "GOLDEN SWARM",
            "TWILIGHT BLITZ",
            "SKY ACE STORM",
          ];
          const title = titles[(this.wave - 2) % titles.length];
          this.ui.showWaveBanner(`WAVE ${this.wave} — ${title}`);
        }
      } else {
        // Armor hit on bomber
        this.hits += 1;
        this.audio.playArmorClink();
        this.ui.flashHitmarker(false);
        this._spawnFeathers(bestDuck.group.position, bestDuck.cfg, 6);
        this._emitWorldPopup(bestDuck.group.position, "ARMOR CRACK!", "armor");
      }
    } else {
      this.streak = 0;
    }

    this._syncHudStats();
  }

  _spawnTracer(endPoint, isHit) {
    // Start slightly below/right of camera to feel connected to shoulder bar
    const startOffset = new THREE.Vector3(0.08, -0.18, -0.45).applyQuaternion(
      this.camera.quaternion
    );
    const startPoint = this.camera.position.clone().add(startOffset);

    const geom = new THREE.BufferGeometry().setFromPoints([startPoint, endPoint]);
    const mat = new THREE.LineBasicMaterial({
      color: isHit ? 0xffcf56 : 0x7af0ff,
      transparent: true,
      opacity: 0.95,
    });
    const line = new THREE.Line(geom, mat);
    this.scene.add(line);
    this.tracers.push({ line, life: 0.09, maxLife: 0.09 });
  }

  _spawnFeathers(origin, cfg, count = 16) {
    for (let i = 0; i < count; i++) {
      const color = i % 3 === 0 ? cfg.headColor : i % 2 === 0 ? cfg.wingColor : 0xfff0c2;
      const mat = new THREE.MeshBasicMaterial({
        color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(this.featherGeo, mat);
      mesh.position.copy(origin);
      const speed = 3 + Math.random() * 7;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI - Math.PI * 0.35;
      const vel = new THREE.Vector3(
        Math.cos(theta) * Math.cos(phi) * speed,
        Math.sin(phi) * speed + 2.5,
        Math.sin(theta) * Math.cos(phi) * speed
      );
      this.scene.add(mesh);
      this.feathers.push({
        mesh,
        vel,
        rotSpeed: new THREE.Vector3(
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14
        ),
        life: 0.9 + Math.random() * 0.4,
        maxLife: 1.3,
      });
    }
  }

  _spawnSplash(x, z) {
    const ringGeo = new THREE.RingGeometry(0.25, 0.5, 24);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xa6ecff,
      transparent: true,
      opacity: 0.85,
    });
    const mesh = new THREE.Mesh(ringGeo, ringMat);
    mesh.position.set(x, -1.75, z);
    this.scene.add(mesh);
    this.splashes.push({ mesh, life: 0.55, maxLife: 0.55 });
  }

  _emitWorldPopup(worldPos, text, kind) {
    const projected = worldPos.clone().project(this.camera);
    const x = (projected.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-projected.y * 0.5 + 0.5) * window.innerHeight;
    this.ui.spawnPopup(x, y, text, kind);
  }

  _syncHudStats() {
    const acc = this.shots > 0 ? Math.round((this.hits / this.shots) * 100) : 100;
    const mult = Math.min(5, 1 + Math.floor(Math.max(0, this.streak - 1) / 2));
    this.ui.updateStats({
      score: this.score,
      hits: this.hits,
      acc,
      wave: this.wave,
      streak: mult,
    });
  }

  _updateEdgeIndicators() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const pad = 26;
    const arrows = [];

    for (const duck of this.ducks) {
      if (duck.state !== "flying") continue;

      this._tempLocal.copy(duck.group.position).applyMatrix4(this.camera.matrixWorldInverse);
      const inFront = this._tempLocal.z < -0.2;

      if (inFront) {
        this._tempVec.copy(duck.group.position).project(this.camera);
        if (Math.abs(this._tempVec.x) <= 0.94 && Math.abs(this._tempVec.y) <= 0.94) {
          continue; // Duck is visibly inside the viewport
        }
      }

      // Compute screen direction in camera plane (+X right, +Y up)
      let dirX = this._tempLocal.x;
      let dirY = this._tempLocal.y;
      if (Math.hypot(dirX, dirY) < 0.05) {
        dirX = dirX >= 0 ? 1 : -1;
        dirY = 0;
      }

      const angle = Math.atan2(-dirY, dirX); // screen coordinates (+Y down)
      const halfW = w * 0.5 - pad;
      const halfH = h * 0.5 - pad;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const scale = Math.min(
        Math.abs(cos) > 0.001 ? halfW / Math.abs(cos) : Infinity,
        Math.abs(sin) > 0.001 ? halfH / Math.abs(sin) : Infinity
      );

      arrows.push({
        x: w * 0.5 + cos * scale,
        y: h * 0.5 + sin * scale,
        deg: THREE.MathUtils.radToDeg(angle) + 90,
        cls: duck.cfg.arrowClass,
      });
    }

    this.ui.renderEdgeArrows(arrows);
  }

  update(dt) {
    // Update 360 gyro aim & spatial audio listener
    this.gyro.update(this.camera, dt);
    this.audio.syncListener(this.camera);

    // Smooth camera zoom FOV
    const targetFov = BASE_FOV / ZOOM_LEVELS[this.zoomIndex];
    if (Math.abs(this.currentFov - targetFov) > 0.02) {
      this.currentFov = THREE.MathUtils.lerp(this.currentFov, targetFov, Math.min(1, dt * 14));
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    if (!this.paused) {
      this.elapsed += dt;

      // Decay muzzle flash
      if (this.muzzleLight.intensity > 0.01) {
        this.muzzleLight.intensity *= Math.exp(-dt * 28);
      } else {
        this.muzzleLight.intensity = 0;
      }

      // Animate buoys, clouds, ambient motes
      for (const buoy of this.buoys) {
        buoy.position.y = -1.65 + Math.sin(this.elapsed * 2.1 + buoy.userData.phase) * 0.14;
        buoy.userData.beacon.rotation.y += dt * 1.4;
      }

      for (const cloud of this.clouds) {
        cloud.userData.angle += cloud.userData.speed * dt;
        const { angle, dist, y } = cloud.userData;
        cloud.position.set(Math.cos(angle) * dist, y, Math.sin(angle) * dist);
        cloud.lookAt(0, y, 0);
      }

      this.motes.rotation.y += dt * 0.02;

      // Spawn & update ducks
      if (this.running) {
        const diff = DIFFICULTY_PRESETS[this.difficulty] || DIFFICULTY_PRESETS.medium;
        const targetActive = Math.min(
          diff.maxActive,
          diff.baseActive + Math.floor((this.wave - 1) * diff.waveRamp)
        );
        const flyingCount = this.ducks.filter((d) => d.state === "flying").length;
        this.spawnTimer -= dt;
        if (flyingCount < targetActive && this.spawnTimer <= 0) {
          this.spawnDuck(Math.random() < 0.45);
          this.spawnTimer = Math.max(
            diff.spawnDelayMin,
            diff.spawnDelayBase - this.wave * 0.09
          );
        }
      }

      for (let i = this.ducks.length - 1; i >= 0; i--) {
        const d = this.ducks[i];
        if (d.state === "flying") {
          this._positionDuck(d, dt);
        } else {
          d.fallVelY -= 22 * dt;
          d.group.position.y += d.fallVelY * dt;
          d.group.rotation.z += d.spinVel * dt;
          d.group.rotation.x += 6 * dt;
          if (d.group.position.y <= -1.75) {
            this._spawnSplash(d.group.position.x, d.group.position.z);
            this.scene.remove(d.group);
            this.ducks.splice(i, 1);
          }
        }
      }

      // Feathers
      for (let i = this.feathers.length - 1; i >= 0; i--) {
        const f = this.feathers[i];
        f.life -= dt;
        f.vel.y -= 7.5 * dt;
        f.vel.multiplyScalar(Math.exp(-dt * 1.5));
        f.mesh.position.addScaledVector(f.vel, dt);
        f.mesh.rotation.x += f.rotSpeed.x * dt;
        f.mesh.rotation.y += f.rotSpeed.y * dt;
        f.mesh.rotation.z += f.rotSpeed.z * dt;
        f.mesh.material.opacity = Math.max(0, f.life / f.maxLife);
        if (f.life <= 0) {
          this.scene.remove(f.mesh);
          f.mesh.material.dispose();
          this.feathers.splice(i, 1);
        }
      }

      // Tracers
      for (let i = this.tracers.length - 1; i >= 0; i--) {
        const t = this.tracers[i];
        t.life -= dt;
        t.line.material.opacity = Math.max(0, t.life / t.maxLife);
        if (t.life <= 0) {
          this.scene.remove(t.line);
          t.line.geometry.dispose();
          t.line.material.dispose();
          this.tracers.splice(i, 1);
        }
      }

      // Water splashes
      for (let i = this.splashes.length - 1; i >= 0; i--) {
        const s = this.splashes[i];
        s.life -= dt;
        const progress = 1 - s.life / s.maxLife;
        s.mesh.scale.setScalar(1 + progress * 4.2);
        s.mesh.material.opacity = Math.max(0, 0.85 * (1 - progress));
        if (s.life <= 0) {
          this.scene.remove(s.mesh);
          s.mesh.geometry.dispose();
          s.mesh.material.dispose();
          this.splashes.splice(i, 1);
        }
      }
    }

    this.renderer.render(this.scene, this.camera);

    // Update UI compass, directional chevrons, and FPS
    this.ui.updateCompass(this.gyro.headingDeg);
    if (this.running && !this.paused) {
      this._updateEdgeIndicators();
    } else {
      this.ui.renderEdgeArrows([]);
    }

    this.fpsFrames += 1;
    this.fpsTimer += dt;
    if (this.fpsTimer >= 0.4) {
      this.currentFps = Math.round(this.fpsFrames / this.fpsTimer);
      this.fpsFrames = 0;
      this.fpsTimer = 0;
    }
  }
}
