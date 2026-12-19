import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { dotField, lettering, pool, RIPPLES, Spring } from './kit';

export interface StageOptions {
  /** Without motion: things are where they belong, at once. */
  still: boolean;
  /** Where the controls over the scene belong, in pixels of the canvas. */
  onAnchors: (points: { x: number; y: number }[]) => void;
}

/** Something solid: its middle on the floor, and its size. */
export interface Solid {
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
}

interface View {
  azimuth: number;
  elevation: number;
}

/** What a stage puts into the world, and how it moves. */
export interface Cast {
  wide: View;
  compact: View;
  /** Moves things to where they belong at this width. Called before anything below is read. */
  arrange?: (compact: boolean) => void;
  /** Points that have to be in the picture. */
  corners: (compact: boolean) => [x: number, y: number, z: number][];
  /** Lettering on the floor. */
  signs: (compact: boolean) => [text: string, x: number, z: number][];
  /** What stands on the floor, which has no dots under it. */
  footprints: Omit<Solid, 'height'>[];
  /** What has a control floating over it. */
  anchors: Solid[];
  /** Sets targets from the state. Called before every frame. */
  direct: () => void;
  /** Moves everything on by one small step. */
  simulate: (dt: number) => void;
  /** Puts everything where its target is. */
  settle: () => void;
  /** Writes the result into the scene, once per frame. */
  pose: (dt: number) => void;
}

const STEP = 1 / 120;

/** The dark hall every demo takes place in: lights, the floor of dots, a camera that frames itself, and the loop. */
export function createWorld(canvas: HTMLCanvasElement, { still, onAnchors }: StageOptions) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(20, 1, 1, 120);

  const generator = new THREE.PMREMGenerator(renderer);
  const environment = generator.fromScene(new RoomEnvironment(), 0.04);
  generator.dispose();
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.6;

  const key = new THREE.DirectionalLight('#fff6ee', 2.5);
  key.position.set(-5, 12, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.radius = 5;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  Object.assign(key.shadow.camera, { left: -13, right: 10, top: 9, bottom: -9, near: 1, far: 30 });
  // Draws the far edges out of the dark.
  const back = new THREE.DirectionalLight('#dcd4ff', 0.7);
  const fill = new THREE.DirectionalLight('#cfd3ff', 0.7);
  fill.position.set(2, 3, 12);

  const field = dotField();
  const sheen = pool(26, 17, new THREE.Color('#3a3346'));
  sheen.material.opacity = 0.5;
  sheen.position.y = 0.005;
  scene.add(key, back, fill, sheen, field.points);

  let time = 0;
  let wave = 0;
  let compact: boolean | undefined;
  const lean = { x: new Spring(0), y: new Spring(0) };

  /** A wave through the floor. */
  function ripple(x: number, z: number, tone: THREE.Color) {
    if (still) return;
    field.material.uniforms.waves!.value[wave].set(x, z, time);
    field.material.uniforms.tones!.value[wave].copy(tone);
    wave = (wave + 1) % RIPPLES;
  }

  function run(cast: Cast) {
    const signs: THREE.Mesh[] = [];

    function paintSigns() {
      for (const sign of signs.splice(0)) {
        sign.removeFromParent();
        sign.geometry.dispose();
        const material = sign.material as THREE.MeshBasicMaterial;
        material.map?.dispose();
        material.dispose();
      }
      for (const [text, x, z] of cast.signs(compact!)) {
        const sign = lettering(text, compact ? 0.78 : 0.56);
        sign.position.set(x, 0.015, z);
        signs.push(sign);
        scene.add(sign);
      }
      const area = (x: number, z: number, width: number, depth: number) =>
        new THREE.Box2(new THREE.Vector2(x - width / 2, z - depth / 2), new THREE.Vector2(x + width / 2, z + depth / 2));
      field.clear([
        ...cast.footprints.map(({ x, z, width, depth }) => area(x, z, width, depth)),
        ...signs.map((sign) => {
          const { width, height: depth } = (sign.geometry as THREE.PlaneGeometry).parameters;
          return area(sign.position.x + width / 2, sign.position.z, width, depth * 0.5);
        }),
      ]);
    }

    // ── Camera ──
    const centre = new THREE.Vector3();
    const probe = new THREE.Vector3();
    const sideways = new THREE.Vector3();
    const upward = new THREE.Vector3();
    let distance = 40;
    let view = cast.wide;

    function aim(dx = 0, dy = 0) {
      const a = view.azimuth + dx;
      const e = view.elevation + dy;
      camera.position
        .set(-Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e))
        .multiplyScalar(distance)
        .add(centre);
      camera.lookAt(centre);
      camera.updateMatrixWorld();
    }

    /** Finds the distance and the centre at which everything that matters just fits. */
    function frame() {
      const corners = cast.corners(compact!);
      const margin = { x: compact ? 0.95 : 0.96, top: 0.8, bottom: -0.94 };
      for (let round = 0; round < 24; round++) {
        aim();
        camera.updateProjectionMatrix();
        const box = { left: Infinity, right: -Infinity, bottom: Infinity, top: -Infinity };
        for (const [x, y, z] of corners) {
          probe.set(x, y, z).project(camera);
          box.left = Math.min(box.left, probe.x);
          box.right = Math.max(box.right, probe.x);
          box.bottom = Math.min(box.bottom, probe.y);
          box.top = Math.max(box.top, probe.y);
        }
        const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * distance;
        sideways.setFromMatrixColumn(camera.matrixWorld, 0);
        upward.setFromMatrixColumn(camera.matrixWorld, 1);
        centre.addScaledVector(sideways, ((box.left + box.right) / 2) * half * camera.aspect);
        centre.addScaledVector(upward, ((box.top + box.bottom) / 2 - (margin.top + margin.bottom) / 2) * half);
        distance *= Math.max((box.right - box.left) / (2 * margin.x), (box.top - box.bottom) / (margin.top - margin.bottom));
      }
      aim();
      onAnchors(
        cast.anchors.map((solid) => {
          // Above the highest corner, in line with the left edge.
          let top = -1;
          let edge = 1;
          for (const [dx, dz] of [
            [-0.5, -0.5],
            [0.5, -0.5],
            [-0.5, 0.5],
            [0.5, 0.5],
          ] as const) {
            probe.set(solid.x + dx * solid.width, solid.height, solid.z + dz * solid.depth).project(camera);
            top = Math.max(top, probe.y);
            edge = Math.min(edge, probe.x);
          }
          return { x: Math.max(16, ((edge + 1) / 2) * canvas.clientWidth), y: ((1 - top) / 2) * canvas.clientHeight };
        }),
      );
    }

    // ── Loop ──
    let running = false;
    let request = 0;
    let last = 0;
    let rest = 0;

    function draw(dt: number) {
      time += dt;
      cast.direct();
      if (still) cast.settle();
      else {
        rest = Math.min(rest + dt, 0.1);
        for (; rest >= STEP; rest -= STEP) {
          cast.simulate(STEP);
          lean.x.step(STEP, 1.1);
          lean.y.step(STEP, 1.1);
        }
      }
      cast.pose(dt);
      field.material.uniforms.time!.value = time;
      aim(lean.x.value, lean.y.value);
      renderer.render(scene, camera);
    }

    function loop(now: number) {
      if (!running) return;
      request = requestAnimationFrame(loop);
      draw(Math.min((now - last) / 1000, 0.1));
      last = now;
    }

    return {
      /** The scene turns a little towards the pointer. Both go from -1 to 1. */
      look(x: number, y: number) {
        if (still) return;
        lean.x.target = -x * 0.05;
        lean.y.target = y * 0.03;
      },
      resize() {
        const { clientWidth: width, clientHeight: height } = canvas.parentElement!;
        if (width === 0 || height === 0) return;
        renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
        renderer.setSize(width, height);
        const small = width < 560;
        if (small !== compact) {
          compact = small;
          view = small ? cast.compact : cast.wide;
          // The room is turned with the viewer, or its lamps would sit as a grey sheen on every flat top.
          scene.environmentRotation.y = 0.82 - view.azimuth;
          back.position.set(Math.sin(view.azimuth + 0.7) * 11, 4, -Math.cos(view.azimuth + 0.7) * 11);
          cast.arrange?.(small);
          paintSigns();
        }
        camera.aspect = width / height;
        frame();
        field.material.uniforms.size!.value = (renderer.getPixelRatio() * height * 1.5) / distance / 7;
        if (!running) draw(0);
      },
      play() {
        if (running) return;
        running = true;
        last = performance.now();
        request = requestAnimationFrame(loop);
      },
      pause() {
        running = false;
        cancelAnimationFrame(request);
      },
      dispose() {
        running = false;
        cancelAnimationFrame(request);
        scene.traverse((object) => {
          const mesh = object as THREE.Mesh;
          mesh.geometry?.dispose();
          for (const material of [mesh.material].flat()) material?.dispose();
        });
        environment.dispose();
        renderer.dispose();
      },
    };
  }

  return {
    scene,
    still,
    ripple,
    run,
    /** Seconds the scene has been running for. */
    get time() {
      return time;
    },
    /** Whether the stage is as narrow as a phone. */
    get compact() {
      return !!compact;
    },
  };
}
