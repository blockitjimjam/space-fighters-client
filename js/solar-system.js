import { Marker } from "./marker.js";

export class SolarSystem {
    constructor(scene, x = 0, y = 0, z = 0) {
        this.scene = scene;
        this.center = new THREE.Vector3(x, y, z);
        this.textureLoader = new THREE.TextureLoader();
        this.planets = {};
        this.planetPivots = {};

        // Orbital Periods in Earth Days
        this.orbitalData = {
            mercury: { period: 87.97, radius: 3050 },
            venus:   { period: 224.7, radius: 4500 },
            earth:   { period: 365.26, radius: 6000 },
            mars:    { period: 686.98, radius: 8500 },
            jupiter: { period: 4332.59, radius: 21000 },
            saturn:  { period: 10759.22, radius: 42900 },
            uranus:  { period: 30685.4, radius: 91100 },
            neptune: { period: 60189.0, radius: 145250 }
        };
          let sunGeometry = new THREE.SphereGeometry(981, 120, 120);
          let sunTexture = this.textureLoader.load('./assets/solar-system/sun.jpg');
          let sunMaterial = new THREE.MeshStandardMaterial({
            map: sunTexture,
            emissive: new THREE.Color(0xffffff), // Red emissive color
            emissiveIntensity: 15, // Emissive strength
            emissiveMap: sunTexture, // Optional: use the texture as an emissive map
          });
          let sun = new THREE.Mesh(sunGeometry, sunMaterial);
          sun.position.set(x, y, z);
          scene.add(sun);
            const pointLight = new THREE.PointLight(0xfff18a, 2, 200000);
    pointLight.position.set(x, y, z);
    scene.add(pointLight);

        // Sidereal rotation period in Earth days (negative = retrograde rotation)
        // and axial tilt in degrees
        this.rotationData = {
            mercury: { periodDays: 58.646,   tiltDeg: 0.034 },
            venus:   { periodDays: -243.018, tiltDeg: 177.36 },
            earth:   { periodDays: 0.99727,  tiltDeg: 23.439 },
            mars:    { periodDays: 1.02596,  tiltDeg: 25.19 },
            jupiter: { periodDays: 0.41354,  tiltDeg: 3.13 },
            saturn:  { periodDays: 0.44401,  tiltDeg: 26.73 },
            uranus:  { periodDays: -0.71833, tiltDeg: 97.77 },
            neptune: { periodDays: 0.67125,  tiltDeg: 28.32 }
        };

        // Create Planets
        this.createPlanet('mercury', 3.42, './assets/solar-system/mercury.jpg');
        this.createPlanet('venus', 8.55, './assets/solar-system/venus.jpg');
        this.createPlanet('mars', 4.77, './assets/solar-system/mars.jpg');
        this.createPlanet('jupiter', 100.89, './assets/solar-system/jupiter.jpg');
        this.createPlanet('saturn', 85.05, './assets/solar-system/saturn.jpg');
        this.createPlanet('uranus', 36.09, './assets/solar-system/uranus.jpg');
        this.createPlanet('neptune', 34.92, './assets/solar-system/neptune.jpg');

        this.setupEarth();
    }

    createPlanet(name, radius, texturePath) {
        const tiltGroup = new THREE.Group();
        const tiltDeg = this.rotationData[name]?.tiltDeg ?? 0;
        tiltGroup.rotation.z = THREE.MathUtils.degToRad(tiltDeg);

        const geometry = new THREE.SphereGeometry(radius, 120, 120);
        const texture = this.textureLoader.load(texturePath);
        const material = new THREE.MeshStandardMaterial({ map: texture });
        const planetMesh = new THREE.Mesh(geometry, material);

        tiltGroup.add(planetMesh);
        this.scene.add(tiltGroup);

        // Keep this.planets[name] pointing to the outer group so existing position/marker code works
        this.planets[name] = tiltGroup;
        this.planetPivots[name] = planetMesh;
    }

    setupEarth() {
        this.earthGroup = new THREE.Group();
        this.earthSpinGroup = new THREE.Group();

        const earthTiltDeg = this.rotationData.earth.tiltDeg;
        this.earthGroup.rotation.z = THREE.MathUtils.degToRad(earthTiltDeg);

        // Surface
        const earthGeometry = new THREE.SphereGeometry(9, 120, 120);
        const earthTexture = this.textureLoader.load('./assets/solar-system/earth.jpg');
        const earthMaterial = new THREE.MeshStandardMaterial({ map: earthTexture, roughness: 0.7 });
        this.earthMesh = new THREE.Mesh(earthGeometry, earthMaterial);

        // Clouds
        const cloudGeometry = new THREE.SphereGeometry(9.1, 120, 120);
        const cloudTexture = this.textureLoader.load("https://clouds.matteason.co.uk/images/8192x4096/clouds-alpha.png");
        const cloudMaterial = new THREE.MeshStandardMaterial({
            map: cloudTexture,
            transparent: true,
            opacity: 0.4,
            depthWrite: false,
            blending: THREE.AdditiveBlending
        });
        this.cloudMesh = new THREE.Mesh(cloudGeometry, cloudMaterial);

        // Atmosphere (doesn't need to spin with the surface)
        const atmosphereGeometry = new THREE.SphereGeometry(9.2, 120, 120);
        const atmosphereMaterial = new THREE.MeshBasicMaterial({
            color: 0x87ceeb,
            transparent: true,
            depthWrite: false,
            opacity: 0.18,
        });
        this.atmosphere = new THREE.Mesh(atmosphereGeometry, atmosphereMaterial);

        this.earthSpinGroup.add(this.earthMesh);
        this.earthSpinGroup.add(this.cloudMesh);

        this.earthGroup.add(this.earthSpinGroup);
        this.earthGroup.add(this.atmosphere);
        this.scene.add(this.earthGroup);
    }

    update() {
        const now = new Date();
        const timestamp = now.getTime();
        const daysPassed = timestamp / (1000 * 60 * 60 * 24);

        // Update non-Earth planets (orbit + time-based sidereal rotation)
        Object.keys(this.planets).forEach(name => {
            const orbit = this.orbitalData[name];
            const rot = this.rotationData[name];
            const group = this.planets[name];
            const spinMesh = this.planetPivots[name];

            if (orbit && group) {
                const angle = (daysPassed / orbit.period) * Math.PI * 2;
                group.position.set(
                    this.center.x + Math.cos(angle) * orbit.radius,
                    this.center.y,
                    this.center.z + Math.sin(angle) * orbit.radius
                );
            }

            if (rot && spinMesh && rot.periodDays !== 0) {
                // Negative periodDays naturally rotates retrograde (opposite sign)
                spinMesh.rotation.y = (daysPassed / rot.periodDays) * Math.PI * 2;
            }
        });

        // Update Earth orbit & sidereal rotation
        const earthOrbit = this.orbitalData.earth;
        const earthRot = this.rotationData.earth;
        const earthAngle = (daysPassed / earthOrbit.period) * Math.PI * 2;

        this.earthGroup.position.set(
            this.center.x + Math.cos(earthAngle) * earthOrbit.radius,
            this.center.y,
            this.center.z + Math.sin(earthAngle) * earthOrbit.radius
        );

        const siderealRotation = (daysPassed / earthRot.periodDays) * Math.PI * 2 + Math.PI;
        this.earthSpinGroup.rotation.y = siderealRotation;
    }
}