/**
 * 3D 肌肉解剖台的内核（M9-14）。
 *
 * 只在浏览器里跑：由 `MuscleAtlas3D` 动态 import，所以 three 不会进首屏 bundle。
 * 这里刻意把「场景」与「React」分开：
 *   · 这个文件只认 DOM 容器和几个回调，方便以后把同一套场景塞进别的页面；
 *   · `project(slug)` / `getBounds(slug)` 是留给后续动作卡、器械标记、个人数据浮层
 *     的接口——以后要在某块肌肉旁边挂 HTML 标签，直接调它拿屏幕坐标即可。
 *
 * 模型约定（scripts/atlas-export-v3.py --no-body 产出）：
 *   · 只要 60 个肌肉节点，节点名就是 slug（和数据里的 slug 一致），没有人体外壳；
 *   · 仍带 22 根骨骼（setPose / clearPose 给后续动作回放留的）；
 *   · 米制、y 轴向上、脚底在 y=0、正面朝 +Z。
 */

import * as THREE from "three";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

export const ATLAS_MODEL_URL = "/models/muscles.glb";
export const ATLAS_DRACO_PATH = "/models/draco/";

export type AtlasViewName = "front" | "back" | "left" | "right";

interface EngineOptions {
  container: HTMLElement;
  onProgress?: (ratio: number, loaded: number, total: number) => void;
  onReady?: (info: { triangles: number; nodes: number }) => void;
  onError?: (error: Error) => void;
  onHover?: (slug: string | null, x: number, y: number) => void;
  onPick?: (slug: string | null) => void;
  reducedMotion?: boolean;
}

export interface AtlasEngine {
  setFocus: (slug: string | null, options?: { animate?: boolean }) => void;
  /** 不换镜头，只把一组肌肉换成高亮材质（按锻炼部位搜索时用）。 */
  setHighlight: (slugs: readonly string[] | null) => void;
  setView: (view: AtlasViewName) => void;
  reset: () => void;
  setAutoRotate: (enabled: boolean) => void;
  /** 把某块肌肉的中心投影成容器内的 CSS 像素坐标（浮层标注用）。 */
  project: (slug: string) => { x: number; y: number; visible: boolean } | null;
  /** 某块肌肉的世界包围盒（以后挂点、放大镜、器械锚点用）。 */
  getBounds: (slug: string) => { center: [number, number, number]; size: [number, number, number] } | null;
  /** 模型里有哪些骨骼（"thigh-l" 这类归一化名字）。 */
  listBones: () => string[];
  /** 按骨骼名给一组欧拉角（弧度，XYZ），做姿势演示/动作回放。 */
  setPose: (pose: Record<string, [number, number, number]>) => void;
  /** 回到绑定姿势（A-pose）。 */
  clearPose: () => void;
  resize: () => void;
  dispose: () => void;
}

const MUSCLE_COLOR = 0x7e1f16;

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/** 一团很淡的接触阴影，给模型“落地”感；比实时阴影便宜且不会跟着转。 */
function makeContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const gradient = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, "rgba(52, 26, 16, 0.55)");
    gradient.addColorStop(0.45, "rgba(52, 26, 16, 0.22)");
    gradient.addColorStop(1, "rgba(52, 26, 16, 0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export async function createAtlasEngine(options: EngineOptions): Promise<AtlasEngine> {
  const { container, reducedMotion = false } = options;
  const callbacks = options;

  let width = Math.max(container.clientWidth, 320);
  let height = Math.max(container.clientHeight, 320);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: "high-performance",
  });
  const coarsePointer = window.matchMedia?.("(pointer: coarse)").matches ?? false;
  const maxPixelRatio = coarsePointer ? 1.75 : 2;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxPixelRatio));
  renderer.setSize(width, height, false);
  renderer.setClearAlpha(0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.style.display = "block";
  renderer.domElement.style.width = "100%";
  renderer.domElement.style.height = "100%";
  renderer.domElement.style.touchAction = "none";
  renderer.domElement.setAttribute("aria-hidden", "true");
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, width / height, 0.05, 40);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.075;
  controls.enablePan = false;
  controls.minDistance = 0.35;
  controls.maxDistance = 8;
  controls.minPolarAngle = 0.16;
  controls.maxPolarAngle = Math.PI - 0.16;
  controls.rotateSpeed = 0.85;
  controls.zoomSpeed = 0.9;
  controls.autoRotateSpeed = 0.55;

  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const envTexture = pmrem.fromScene(room, 0.04).texture;
  scene.environment = envTexture;
  scene.environmentIntensity = 0.62;
  room.dispose?.();
  pmrem.dispose();

  const hemi = new THREE.HemisphereLight(0xfff2e6, 0x4a2c20, 0.5);
  scene.add(hemi);
  const keyLight = new THREE.DirectionalLight(0xfff3e4, 1.85);
  keyLight.position.set(-1.4, 4.2, 2.4);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.left = -1.6;
  keyLight.shadow.camera.right = 1.6;
  keyLight.shadow.camera.top = 3.3;
  keyLight.shadow.camera.bottom = -0.4;
  keyLight.shadow.camera.near = 0.2;
  keyLight.shadow.camera.far = 9;
  keyLight.shadow.bias = -0.0002;
  keyLight.shadow.normalBias = 0.02;
  scene.add(keyLight);
  const fillLight = new THREE.DirectionalLight(0x9dbeff, 0.42);
  fillLight.position.set(2.6, 1.4, 1.1);
  scene.add(fillLight);
  const rimLight = new THREE.DirectionalLight(0xffb488, 1.15);
  rimLight.position.set(1.5, 2.1, -2.7);
  scene.add(rimLight);

  const contactTexture = makeContactShadowTexture();
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.55, 1.0),
    new THREE.MeshBasicMaterial({
      map: contactTexture,
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
    }),
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.002;
  contactShadow.renderOrder = -1;
  scene.add(contactShadow);

  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(4, 4),
    new THREE.ShadowMaterial({ color: 0x2a160e, opacity: 0.11 }),
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.003;
  shadowPlane.receiveShadow = false;
  // 地面投影容易变成第二个人影，画面里只留一层接触阴影。
  shadowPlane.visible = false;
  scene.add(shadowPlane);

  const muscleMaterial = new THREE.MeshPhysicalMaterial({
    color: MUSCLE_COLOR,
    roughness: 0.48,
    metalness: 0,
    clearcoat: 0.12,
    clearcoatRoughness: 0.55,
    sheen: 0.12,
    sheenColor: new THREE.Color(0xff8a66),
    sheenRoughness: 0.6,
    envMapIntensity: 0.45,
  });
  const dimMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x5b1a13,
    roughness: 0.66,
    metalness: 0,
    clearcoat: 0.05,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
    envMapIntensity: 0.4,
  });
  const hoverMaterial = new THREE.MeshPhysicalMaterial({
    color: 0xb8422f,
    roughness: 0.45,
    clearcoat: 0.2,
    emissive: new THREE.Color(0xff5220),
    emissiveIntensity: 0.16,
    envMapIntensity: 0.7,
  });
  const accentMaterial = new THREE.MeshPhysicalMaterial({
    color: 0xbf3a12,
    roughness: 0.55,
    clearcoat: 0,
    emissive: new THREE.Color(0x6e1000),
    emissiveIntensity: 0.18,
    envMapIntensity: 0.35,
  });

  const customMaterials = [muscleMaterial, dimMaterial, hoverMaterial, accentMaterial];

  const loader = new GLTFLoader();
  const draco = new DRACOLoader();
  draco.setDecoderPath(ATLAS_DRACO_PATH);
  loader.setDRACOLoader(draco);

  const gltf = await new Promise<Awaited<ReturnType<GLTFLoader["loadAsync"]>>>((resolve, reject) => {
    loader.load(
      ATLAS_MODEL_URL,
      resolve,
      (event) => {
        const total = event.total || 0;
        const ratio = total > 0 ? Math.min(1, event.loaded / total) : 0;
        callbacks.onProgress?.(ratio, event.loaded, total);
      },
      (error) => reject(error instanceof Error ? error : new Error(String(error))),
    );
  }).catch((error: unknown) => {
    draco.dispose();
    throw error;
  });

  const root = gltf.scene;
  root.name = "atlas-root";
  scene.add(root);

  const muscleMeshes = new Map<string, THREE.Mesh[]>();
  let triangleCount = 0;

  // 骨架：v3 模型带 22 根骨骼，后续「选中动作 → 演示标准动作」就靠它。
  const bones = new Map<string, THREE.Bone>();
  const restPose = new Map<string, THREE.Quaternion>();
  root.traverse((object) => {
    if (!object.name) return;
    const bone = object as THREE.Bone;
    if (!bone.isBone) return;
    // 骨骼名的大小写/点/下划线/连字符都不可靠：glTF 里是 `thigh.l`，
    // three 的 GLTFLoader sanitize 之后变成 `thighl`。统一压成小写字母数字。
    const key = object.name.toLowerCase().replace(/[^a-z0-9]/g, "");
    bones.set(key, bone);
    restPose.set(key, bone.quaternion.clone());
  });

  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    const geometry = mesh.geometry as THREE.BufferGeometry;
    const count = geometry.index ? geometry.index.count : geometry.attributes.position?.count ?? 0;
    triangleCount += count / 3;

    // 肌肉节点的名字就是 slug；glTF 里偶尔会带 `.001` / `_1` 这类后缀（导出器会把点去掉，
    // 变成 `latissimus-dorsi001`），统一归一化再当键。
    const slug = mesh.name.replace(/[._-]?\d+$/, "");
    if (!slug) return;
    mesh.material = muscleMaterial;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    const list = muscleMeshes.get(slug) ?? [];
    list.push(mesh);
    muscleMeshes.set(slug, list);
  });

  // 模型里可能有一个空 Group 包着所有节点；如果 slug 落在 Group 上，继续向下找 mesh。
  for (const slug of muscleMeshes.keys()) {
    const object = root.getObjectByName(slug);
    if (!object) continue;
    const meshes: THREE.Mesh[] = [];
    object.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (mesh.isMesh) meshes.push(mesh);
    });
    if (meshes.length > 0) muscleMeshes.set(slug, meshes);
  }

  if (muscleMeshes.size === 0) {
    throw new Error("模型里没有找到肌肉节点");
  }

  /** slug -> 世界包围盒（惰性算一次；静态模型不需要反复算）。 */
  const boundsCache = new Map<string, THREE.Box3>();
  const boundsOf = (slug: string): THREE.Box3 | null => {
    const cached = boundsCache.get(slug);
    if (cached) return cached;
    const meshes = muscleMeshes.get(slug);
    if (!meshes || meshes.length === 0) return null;
    const box = new THREE.Box3();
    for (const mesh of meshes) {
      mesh.updateWorldMatrix(true, false);
      box.expandByObject(mesh);
    }
    boundsCache.set(slug, box);
    return box;
  };

  // 相机取景用全部肌肉的几何包围盒，而不是 setFromObject：模型带骨架时
  // root 的包围盒会把骨骼节点算进去（读到 3.4m，是人体高度的两倍）。
  const bodyBounds = new THREE.Box3();
  let hasBodyBounds = false;
  for (const meshes of muscleMeshes.values()) {
    for (const mesh of meshes) {
      const geometry = mesh.geometry;
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      if (geometry.boundingBox) {
        bodyBounds.union(geometry.boundingBox);
        hasBodyBounds = true;
      }
    }
  }
  if (!hasBodyBounds) bodyBounds.setFromObject(root);
  // 肌肉层没有头和脚，补一点余量，让画面接近「整个人」的构图。
  // 只剩肌肉层：包围盒顶是颈肌、底是脚踝肌腱，按它收紧取景。
  const bodyHeight = Math.max(bodyBounds.max.y - bodyBounds.min.y, 1) * 1.06;
  const bodyCenterY = (bodyBounds.max.y + bodyBounds.min.y) / 2;
  // 接触阴影落到模型最低点，否则肌肉层（脚踝以下没有网格）会像浮在空中。
  contactShadow.position.y = bodyBounds.min.y + 0.002;

  let focusSlug: string | null = null;
  let highlightSlugs: Set<string> | null = null;
  let hoverSlug: string | null = null;
  let autoRotate = !reducedMotion;
  let disposed = false;
  let visible = true;

  const resetCamera = (animate: boolean) => {
    const aspect = width / Math.max(height, 1);
    const fov = aspect < 0.85 ? 34 : 30;
    const margin = aspect < 0.85 ? 1.52 : 1.32;
    const distance = (bodyHeight * margin) / (2 * Math.tan(THREE.MathUtils.degToRad(fov / 2)));
    const direction = new THREE.Vector3(0.34, 0.08, 1).normalize();
    const target = new THREE.Vector3(0, bodyCenterY + bodyHeight * 0.015, 0);
    const position = target.clone().addScaledVector(direction, distance);
    camera.fov = fov;
    camera.updateProjectionMatrix();
    moveCameraTo(position, target, animate ? 620 : 0);
  };

  interface CameraTween {
    fromPosition: THREE.Vector3;
    toPosition: THREE.Vector3;
    fromTarget: THREE.Vector3;
    toTarget: THREE.Vector3;
    start: number;
    duration: number;
  }
  let tween: CameraTween | null = null;

  function moveCameraTo(position: THREE.Vector3, target: THREE.Vector3, duration: number) {
    if (duration <= 0 || reducedMotion) {
      tween = null;
      camera.position.copy(position);
      controls.target.copy(target);
      controls.update();
      return;
    }
    tween = {
      fromPosition: camera.position.clone(),
      toPosition: position.clone(),
      fromTarget: controls.target.clone(),
      toTarget: target.clone(),
      start: performance.now(),
      duration,
    };
    controls.enabled = false;
  }

  // 取景距离：按包围球 + 20cm 人体上下文算，别把肩/腰全裁出画面。
  // 竖屏时水平视角窄得多，取 min(垂直, 水平)，否则手机上一放大就切边。
  const focusDistanceFor = (box: THREE.Box3) => {
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    const halfV = THREE.MathUtils.degToRad(camera.fov / 2);
    const halfH = Math.atan(Math.tan(halfV) * camera.aspect);
    const fit = Math.max(0.08, Math.min(halfV, halfH));
    const radius = sphere.radius + 0.2;
    return THREE.MathUtils.clamp((radius / Math.sin(fit)) * 1.06, 0.7, 4.0);
  };

  const focusOn = (slug: string | null, animate = true) => {
    focusSlug = slug;
    if (!slug) {
      resetCamera(animate);
      return;
    }
    const box = boundsOf(slug);
    if (!box) return;
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    const center = sphere.center.clone();
    const distance = focusDistanceFor(box);

    const direction = new THREE.Vector3();
    if (center.z > 0.035) {
      direction.set(Math.sign(center.x || 1) * 0.42, 0.14, 0.95);
    } else if (center.z < -0.035) {
      direction.set(Math.sign(center.x || 1) * 0.42, 0.14, -0.95);
    } else {
      direction.set(Math.sign(center.x || 1) * 0.95, 0.14, 0.36);
    }
    direction.normalize();

    const target = center.clone();
    target.y += sphere.radius * 0.08;
    const position = target.clone().addScaledVector(direction, distance);
    moveCameraTo(position, target, animate ? 680 : 0);
  };

  const applyMaterials = () => {
    const hasSelection = Boolean(focusSlug) || Boolean(highlightSlugs);
    for (const [slug, meshes] of muscleMeshes) {
      let material: THREE.Material = muscleMaterial;
      const highlighted = highlightSlugs ? highlightSlugs.has(slug) : slug === focusSlug;
      if (highlighted) material = accentMaterial;
      else if (hasSelection) material = dimMaterial;
      else if (hoverSlug && slug === hoverSlug) material = hoverMaterial;
      for (const mesh of meshes) mesh.material = material;
    }
  };

  const shadowOnGround = () => {
    shadowPlane.visible = false;
    contactShadow.position.y = 0.002;
  };

  applyMaterials();
  shadowOnGround();
  resetCamera(false);

  // 首帧先把 shader 编译掉，避免第一次选中时卡一下。
  renderer.compile(scene, camera);

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const muscleMeshList: THREE.Mesh[] = [];
  for (const meshes of muscleMeshes.values()) muscleMeshList.push(...meshes);

  const setRayFromEvent = (event: PointerEvent) => {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
  };

  const slugOfMesh = (mesh: THREE.Object3D): string | null => {
    let current: THREE.Object3D | null = mesh;
    while (current) {
      const name = current.name.replace(/_\d+$/, "");
      if (muscleMeshes.has(name)) return name;
      current = current.parent;
    }
    return null;
  };

  let pointerDown: { x: number; y: number; time: number } | null = null;
  let hoverDirty = false;
  let lastHoverEvent: PointerEvent | null = null;
  let lastHoverSlug: string | null = null;

  const onPointerDown = (event: PointerEvent) => {
    pointerDown = { x: event.clientX, y: event.clientY, time: performance.now() };
    if (tween) {
      tween = null;
      controls.enabled = true;
    }
  };

  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerType === "touch") return;
    lastHoverEvent = event;
    hoverDirty = true;
  };

  const onPointerLeave = () => {
    lastHoverEvent = null;
    hoverDirty = false;
    if (lastHoverSlug !== null) {
      lastHoverSlug = null;
      hoverSlug = null;
      applyMaterials();
      callbacks.onHover?.(null, 0, 0);
    }
    renderer.domElement.style.cursor = "grab";
  };

  const onPointerUp = (event: PointerEvent) => {
    const down = pointerDown;
    pointerDown = null;
    if (!down) return;
    const moved = Math.hypot(event.clientX - down.x, event.clientY - down.y);
    if (moved > 6 || performance.now() - down.time > 700) return;
    setRayFromEvent(event);
    const hit = raycaster.intersectObjects(muscleMeshList, false)[0];
    callbacks.onPick?.(hit ? slugOfMesh(hit.object) : null);
  };

  const onDoubleClick = () => {
    resetCamera(true);
  };

  const rendererElement = renderer.domElement;
  rendererElement.style.cursor = "grab";
  rendererElement.addEventListener("pointerdown", onPointerDown);
  rendererElement.addEventListener("pointermove", onPointerMove);
  rendererElement.addEventListener("pointerup", onPointerUp);
  rendererElement.addEventListener("pointerleave", onPointerLeave);
  rendererElement.addEventListener("dblclick", onDoubleClick);

  const onPointerDownCursor = () => {
    rendererElement.style.cursor = "grabbing";
  };
  const onPointerUpCursor = () => {
    rendererElement.style.cursor = "grab";
  };
  rendererElement.addEventListener("pointerdown", onPointerDownCursor);
  rendererElement.addEventListener("pointerup", onPointerUpCursor);

  const onKeyDown = (event: KeyboardEvent) => {
    const step = Math.PI / 18;
    const offset = camera.position.clone().sub(controls.target);
    const spherical = new THREE.Spherical().setFromVector3(offset);
    let handled = true;
    if (event.key === "ArrowLeft") spherical.theta -= step;
    else if (event.key === "ArrowRight") spherical.theta += step;
    else if (event.key === "ArrowUp") spherical.phi = Math.max(0.2, spherical.phi - step);
    else if (event.key === "ArrowDown") spherical.phi = Math.min(Math.PI - 0.2, spherical.phi + step);
    else if (event.key === "+" || event.key === "=") spherical.radius = Math.max(0.4, spherical.radius * 0.9);
    else if (event.key === "-" || event.key === "_") spherical.radius = Math.min(8, spherical.radius * 1.1);
    else if (event.key === "Escape") callbacks.onPick?.(null);
    else handled = false;
    if (!handled) return;
    event.preventDefault();
    tween = null;
    controls.enabled = true;
    camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(spherical));
    controls.update();
  };
  rendererElement.tabIndex = 0;
  rendererElement.style.outline = "none";
  rendererElement.addEventListener("keydown", onKeyDown);

  const resize = () => {
    const nextWidth = container.clientWidth;
    const nextHeight = container.clientHeight;
    if (!nextWidth || !nextHeight) return;
    width = nextWidth;
    height = nextHeight;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxPixelRatio));
    renderer.setSize(width, height, false);
  };
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(container);

  const intersectionObserver = new IntersectionObserver(
    (entries) => {
      visible = entries.some((entry) => entry.isIntersecting);
    },
    { rootMargin: "120px" },
  );
  intersectionObserver.observe(container);

  const clock = new THREE.Clock();
  let lastHoverCheck = 0;

  const tick = () => {
    if (disposed) return;
    if (!visible || document.hidden) {
      renderer.setAnimationLoop(null);
      window.setTimeout(() => {
        if (!disposed) renderer.setAnimationLoop(tick);
      }, 350);
      clock.getDelta();
      return;
    }

    clock.getDelta();
    const now = performance.now();

    if (tween) {
      const progress = Math.min(1, (now - tween.start) / tween.duration);
      const eased = easeInOutCubic(progress);
      camera.position.lerpVectors(tween.fromPosition, tween.toPosition, eased);
      controls.target.lerpVectors(tween.fromTarget, tween.toTarget, eased);
      if (progress >= 1) {
        tween = null;
        controls.enabled = true;
      }
    }

    if (hoverDirty && lastHoverEvent && now - lastHoverCheck > 55) {
      hoverDirty = false;
      lastHoverCheck = now;
      setRayFromEvent(lastHoverEvent);
      const hit = raycaster.intersectObjects(muscleMeshList, false)[0];
      const nextSlug = hit ? slugOfMesh(hit.object) : null;
      if (nextSlug !== lastHoverSlug) {
        lastHoverSlug = nextSlug;
        hoverSlug = nextSlug;
        applyMaterials();
        const rect = container.getBoundingClientRect();
        callbacks.onHover?.(
          nextSlug,
          lastHoverEvent.clientX - rect.left,
          lastHoverEvent.clientY - rect.top,
        );
        rendererElement.style.cursor = nextSlug ? "pointer" : "grab";
      }
    }

    const pulse = 0.2 + Math.sin(now * 0.0024) * 0.07;
    accentMaterial.emissiveIntensity = pulse;

    controls.autoRotate = autoRotate && !focusSlug && !tween && !pointerDown;
    controls.update();
    renderer.render(scene, camera);
  };
  renderer.setAnimationLoop(tick);

  const onVisibilityChange = () => {
    if (!document.hidden && !disposed) renderer.setAnimationLoop(tick);
  };
  document.addEventListener("visibilitychange", onVisibilityChange);

  callbacks.onReady?.({ triangles: Math.round(triangleCount), nodes: muscleMeshes.size });

  return {
    setFocus(slug, focusOptions) {
      // 先记下 slug 再刷材质：applyMaterials 读的是 focusSlug，
      // 顺序反了就会出现「镜头对着它、身上却不亮」。
      focusSlug = slug;
      highlightSlugs = slug ? new Set([slug]) : null;
        applyMaterials();
      focusOn(slug, focusOptions?.animate ?? true);
    },
    setHighlight(slugs) {
      // 整组高亮（按锻炼部位搜出来的那几块）：不改镜头，只换材质。
      const next = slugs && slugs.length ? new Set(slugs) : null;
      highlightSlugs = next;
      focusSlug = null;
      applyMaterials();
      if (!next) resetCamera(true);
    },
    setView(view) {
      const aspect = width / Math.max(height, 1);
      const margin = aspect < 0.85 ? 1.52 : 1.32;
      const distance = (bodyHeight * margin) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
      const focusBox = focusSlug ? boundsOf(focusSlug) : null;
      const target = new THREE.Vector3(0, bodyCenterY + bodyHeight * 0.015, 0);
      const directions: Record<AtlasViewName, THREE.Vector3> = {
        front: new THREE.Vector3(0, 0.06, 1),
        back: new THREE.Vector3(0, 0.06, -1),
        left: new THREE.Vector3(-1, 0.06, 0),
        right: new THREE.Vector3(1, 0.06, 0),
      };
      const position = target.clone().addScaledVector(directions[view].normalize(), distance);
      // 视角按钮只改变观察方向，不清掉已经选中的肌肉。
      if (focusBox) {
        const center = focusBox.getCenter(new THREE.Vector3());
        const sphere = focusBox.getBoundingSphere(new THREE.Sphere());
        const dir = position.clone().sub(target).normalize();
        const focusDistance = focusDistanceFor(focusBox);
        const focusTarget = center.clone();
        focusTarget.y += sphere.radius * 0.08;
        moveCameraTo(focusTarget.clone().addScaledVector(dir, focusDistance), focusTarget, 620);
        return;
      }
      moveCameraTo(position, target, 620);
      hoverSlug = null;
    },
    reset() {
      focusSlug = null;
      highlightSlugs = null;
      hoverSlug = null;
      applyMaterials();
      resetCamera(true);
    },
    setAutoRotate(enabled) {
      autoRotate = enabled;
    },
    project(slug) {
      const box = boundsOf(slug);
      if (!box) return null;
      const center = box.getCenter(new THREE.Vector3());
      const projected = center.clone().project(camera);
      const inFront = projected.z > -1 && projected.z < 1;
      return {
        x: ((projected.x + 1) / 2) * width,
        y: ((-projected.y + 1) / 2) * height,
        visible: inFront,
      };
    },
    getBounds(slug) {
      const box = boundsOf(slug);
      if (!box) return null;
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      return {
        center: [center.x, center.y, center.z],
        size: [size.x, size.y, size.z],
      };
    },
    listBones() {
      return [...bones.keys()];
    },
    setPose(pose) {
      const euler = new THREE.Euler();
      for (const [name, angles] of Object.entries(pose)) {
        const key = name.toLowerCase().replace(/[^a-z0-9]/g, "");
        const bone = bones.get(key);
        const rest = restPose.get(key);
        if (!bone || !rest) continue;
        euler.set(angles[0], angles[1], angles[2], "XYZ");
        bone.quaternion.copy(rest).multiply(new THREE.Quaternion().setFromEuler(euler));
      }
      // 蒙皮矩阵要在渲染前更新，否则第一帧还是旧姿势。
      root.updateMatrixWorld(true);
    },
    clearPose() {
      for (const [key, bone] of bones) {
        const rest = restPose.get(key);
        if (rest) bone.quaternion.copy(rest);
      }
      root.updateMatrixWorld(true);
    },
    resize,
    dispose() {
      if (disposed) return;
      disposed = true;
      renderer.setAnimationLoop(null);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      rendererElement.removeEventListener("pointerdown", onPointerDown);
      rendererElement.removeEventListener("pointermove", onPointerMove);
      rendererElement.removeEventListener("pointerup", onPointerUp);
      rendererElement.removeEventListener("pointerleave", onPointerLeave);
      rendererElement.removeEventListener("dblclick", onDoubleClick);
      rendererElement.removeEventListener("pointerdown", onPointerDownCursor);
      rendererElement.removeEventListener("pointerup", onPointerUpCursor);
      rendererElement.removeEventListener("keydown", onKeyDown);
      controls.dispose();
      for (const material of customMaterials) material.dispose();
      root.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (mesh.isMesh) mesh.geometry.dispose();
      });
      contactTexture.dispose();
      contactShadow.geometry.dispose();
      (contactShadow.material as THREE.Material).dispose();
      shadowPlane.geometry.dispose();
      (shadowPlane.material as THREE.Material).dispose();
      envTexture.dispose();
      draco.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
