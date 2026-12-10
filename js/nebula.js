export class Nebula {
  constructor(
    scene,
    position,
    mainRadius = 100000000,
    sphereCount = 3,
    particleCount = 50,
    paletteType = 'reflection' // 'emission' | 'reflection' | 'pillars'
  ) {
    this.scene = scene;
    this.position = position.clone();
    this.mainRadius = mainRadius;
    this.sphereCount = sphereCount;
    this.particleCount = particleCount;
    this.paletteType = paletteType;
    this.clouds = [];
    this.elapsed = 0;

    // Deterministic seed from world position so the nebula stays consistent
    this.seed = this.hash(
      Math.round(this.position.x),
      Math.round(this.position.y),
      Math.round(this.position.z)
    );
    this.rng = this.createSeededRandom(this.seed);
    this.spriteTexture = this.createSoftSpriteTexture();

    this.initNebula();
  }

  createSeededRandom(seed) {
    let state = (seed % 2147483647) || 1;
    if (state <= 0) state += 2147483646;
    return () => {
      state = (state * 16807) % 2147483647;
      return (state - 1) / 2147483646;
    };
  }

  // Soft radial cloud puff so particles don't look like sharp squares
  createSoftSpriteTexture() {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    const half = size / 2;
    const gradient = ctx.createRadialGradient(half, half, 0, half, half, half);
    gradient.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
    gradient.addColorStop(0.25, 'rgba(255, 255, 255, 0.55)');
    gradient.addColorStop(0.6, 'rgba(255, 255, 255, 0.14)');
    gradient.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);

    const texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;
    return texture;
  }

  // Realistic astrophysical color palettes (HSL values in 0..1)
  getPalette(type) {
    switch (type) {
      case 'reflection':
        // Hot starlight scattered off fine dust (icy blue, cerulean, pale silver-blue)
        return [
          { h: 0.57, s: 0.75, l: 0.55 },
          { h: 0.54, s: 0.85, l: 0.42 },
          { h: 0.61, s: 0.60, l: 0.68 },
        ];
      case 'pillars':
        // Warm ionized hydrogen, sulfur gold, and deep dust indigo
        return [
          { h: 0.94, s: 0.72, l: 0.48 }, // H-alpha rose-magenta
          { h: 0.08, s: 0.82, l: 0.50 }, // Warm amber/gold
          { h: 0.52, s: 0.68, l: 0.44 }, // O-III teal accent
        ];
      case 'emission':
      default:
        // Classic emission nebula: H-alpha magenta/crimson, O-III cyan/teal, subtle violet
        return [
          { h: 0.93, s: 0.78, l: 0.46 },
          { h: 0.51, s: 0.74, l: 0.45 },
          { h: 0.78, s: 0.62, l: 0.40 },
        ];
    }
  }

  initNebula() {
    const palette = this.getPalette(this.paletteType);
    const totalParticlesPerCloud = Math.max(1, Math.floor(this.particleCount / this.sphereCount));

    for (let i = 0; i < this.sphereCount; i++) {
      // First cloud acts as a slightly larger central body; others cluster asymmetrically
      const radiusFactor = i === 0 ? 1.15 : 0.55 + this.rng() * 0.75;
      const cloudRadius = this.mainRadius * radiusFactor * 600;

      const spread = this.mainRadius * 600; // Spread clouds over a larger volume for a more natural look
      const cloudCenter = i === 0
        ? this.position.clone()
        : new THREE.Vector3(
            this.position.x + (this.rng() - 0.5) * spread,
            this.position.y + (this.rng() - 0.5) * spread * 0.7,
            this.position.z + (this.rng() - 0.5) * spread
          );

      const primarySwatch = palette[i % palette.length];
      const secondarySwatch = palette[(i + 1) % palette.length];

      this.createCloud(cloudCenter, cloudRadius, totalParticlesPerCloud, primarySwatch, secondarySwatch, i);
    }
  }

  createCloud(center, radius, count, primarySwatch, secondarySwatch, index) {
    const positions = new Float32Array(count * 3);
    const baseColors = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const phases = new Float32Array(count);

    const tempColor = new THREE.Color();

    for (let i = 0; i < count; i++) {
      // Bias radial distance inward (u^1.7) so clouds have dense cores and wispy edges
      const u = this.rng();
      const falloff = Math.pow(u, 0.4);
      const r = radius * falloff;

      const theta = this.rng() * Math.PI * 2;
      const cosPhi = this.rng() * 2 - 1;
      const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));

      // Slightly flatten along Y for a more natural filamentary cloud feel
      const lx = r * sinPhi * Math.cos(theta);
      const ly = r * cosPhi * 0.72;
      const lz = r * sinPhi * Math.sin(theta);

      positions[i * 3] = lx;
      positions[i * 3 + 1] = ly;
      positions[i * 3 + 2] = lz;

      // Blend between primary and secondary gas colors based on position & randomness
      const mixFactor = Math.min(1, Math.max(0, falloff * 0.7 + (this.rng() - 0.5) * 0.5));
      const h = THREE.MathUtils.lerp(primarySwatch.h, secondarySwatch.h, mixFactor);
      const s = THREE.MathUtils.lerp(primarySwatch.s, secondarySwatch.s, mixFactor);

      // Brighter toward the inner core, dimmer toward outer wisps
      const baseL = THREE.MathUtils.lerp(primarySwatch.l, secondarySwatch.l, mixFactor);
      const densityBrightness = THREE.MathUtils.lerp(1.25, 0.35, falloff);
      const l = Math.min(0.85, Math.max(0.08, baseL * densityBrightness));

      tempColor.setHSL(((h % 1) + 1) % 1, Math.min(1, Math.max(0, s)), l);

      baseColors[i * 3] = tempColor.r;
      baseColors[i * 3 + 1] = tempColor.g;
      baseColors[i * 3 + 2] = tempColor.b;

      colors[i * 3] = tempColor.r;
      colors[i * 3 + 1] = tempColor.g;
      colors[i * 3 + 2] = tempColor.b;

      phases[i] = this.rng() * Math.PI * 2;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const material = new THREE.PointsMaterial({
      size: Math.max(25, radius * 0.14),
      map: this.spriteTexture,
      sizeAttenuation: true,
      vertexColors: true,
      transparent: true,
      opacity: 0.25,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const points = new THREE.Points(geometry, material);
    points.position.copy(center);
    this.scene.add(points);

    this.clouds.push({
      points,
      geometry,
      material,
      baseColors,
      phases,
      driftSpeed: (0.015 + this.rng() * 0.02) * (index % 2 === 0 ? 1 : -1),
      colorShiftSpeed: 0.12 + this.rng() * 0.08,
    });
  }

  // Call this inside your animation loop with deltaTime
  animate(deltaTime) {
    if (!deltaTime) return;
    this.elapsed += deltaTime;

    const shiftColor = new THREE.Color();

    for (const cloud of this.clouds) {
      // Gentle local rotation around the cloud's own center
      cloud.points.rotation.y += deltaTime * cloud.driftSpeed;
      cloud.points.rotation.x += deltaTime * cloud.driftSpeed * 0.25;

      // Subtle, continuous color breathing/shifting over time
      const colorAttr = cloud.geometry.getAttribute('color');
      const arr = colorAttr.array;
      const base = cloud.baseColors;

      for (let i = 0; i < cloud.phases.length; i++) {
        const idx = i * 3;
        const wave = Math.sin(this.elapsed * cloud.colorShiftSpeed + cloud.phases[i]);

        shiftColor.setRGB(base[idx], base[idx + 1], base[idx + 2]);
        // Shift hue slightly and pulse lightness gently
        shiftColor.offsetHSL(wave * 0.015, 0, wave * 0.04);

        arr[idx] = shiftColor.r;
        arr[idx + 1] = shiftColor.g;
        arr[idx + 2] = shiftColor.b;
      }

      colorAttr.needsUpdate = true;
    }
  }

  hash(x, y, z) {
    const seed = (x * 73856093) ^ (y * 19349663) ^ (z * 83492791);
    return ((seed * (seed * seed * 15731 + 789221) + 1376312589) & 0x7fffffff);
  }
}