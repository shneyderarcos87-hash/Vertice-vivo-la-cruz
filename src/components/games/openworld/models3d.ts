import * as THREE from 'three';
import { AvatarConfig, FaceExpression, StickKind, VehicleKind, WorldLotItem, WorldStore, formatMoney } from './types';

export function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && typeof mesh.geometry.dispose === 'function') {
      mesh.geometry.dispose();
    }
    const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
    if (!mat) return;
    const mats = Array.isArray(mat) ? mat : [mat];
    mats.forEach((m) => {
      const anyMat = m as THREE.MeshStandardMaterial;
      if (anyMat.map && typeof anyMat.map.dispose === 'function') {
        anyMat.map.dispose();
      }
      if (typeof m.dispose === 'function') {
        m.dispose();
      }
    });
  });
}

function makeCanvasLabelTexture(
  text: string,
  bgColor: string,
  textColor: string,
  borderColor?: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 112;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const r = 24;
  ctx.fillStyle = bgColor;
  ctx.beginPath();
  ctx.roundRect(12, 12, canvas.width - 24, canvas.height - 24, r);
  ctx.fill();
  if (borderColor) {
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 6;
    ctx.stroke();
  }

  ctx.fillStyle = textColor;
  ctx.font = 'bold 42px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text.slice(0, 26), canvas.width / 2, canvas.height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createNameTagSprite(
  text: string,
  bgColor = 'rgba(15, 23, 42, 0.88)',
  textColor = '#ffffff',
  borderColor = '#16b84e',
  scaleW = 3.2,
  scaleH = 0.72
): THREE.Sprite {
  const tex = makeCanvasLabelTexture(text, bgColor, textColor, borderColor);
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(scaleW, scaleH, 1);
  sprite.renderOrder = 20;
  return sprite;
}

function createFaceTexture(
  skinColor: string,
  face: FaceExpression,
  gender: 'masculino' | 'femenino' = 'masculino',
  ageGroup: 'joven' | 'adulto' | 'mayor' = 'adulto',
  photoUrl?: string | null
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const drawIllustrated = () => {
    ctx.fillStyle = skinColor;
    ctx.fillRect(0, 0, 256, 256);

    // Subtle soft shading on cheeks/jaw
    const shade = ctx.createRadialGradient(128, 120, 40, 128, 130, 130);
    shade.addColorStop(0, 'rgba(255,255,255,0.1)');
    shade.addColorStop(1, 'rgba(60,30,15,0.18)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, 256, 256);

    // Cheek blush
    ctx.fillStyle = gender === 'femenino' ? 'rgba(235, 95, 120, 0.34)' : 'rgba(220, 110, 100, 0.18)';
    ctx.beginPath();
    ctx.ellipse(68, 152, 24, 14, 0, 0, Math.PI * 2);
    ctx.ellipse(188, 152, 24, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    // Eyes with sclera + iris + pupil + highlight
    const drawEye = (cx: number, cy: number, wink = false) => {
      if (wink) {
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(cx - 20, cy + 2);
        ctx.quadraticCurveTo(cx, cy - 12, cx + 20, cy + 2);
        ctx.stroke();
        return;
      }
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.ellipse(cx, cy, 20, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3b2416';
      ctx.beginPath();
      ctx.arc(cx, cy, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#09090b';
      ctx.beginPath();
      ctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx + 4, cy - 4, 3.2, 0, Math.PI * 2);
      ctx.fill();
      // Eyelashes / lid
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = gender === 'femenino' ? 4.5 : 3;
      ctx.beginPath();
      ctx.arc(cx, cy + 1, 20, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    };
    drawEye(86, 112, false);
    drawEye(170, 112, face === 'guino');

    // Eyebrows
    ctx.strokeStyle = ageGroup === 'mayor' ? '#94a3b8' : '#1f1b18';
    ctx.lineWidth = gender === 'femenino' ? 5 : 7;
    ctx.lineCap = 'round';
    if (face === 'serio') {
      ctx.beginPath();
      ctx.moveTo(64, 86);
      ctx.lineTo(106, 94);
      ctx.moveTo(150, 94);
      ctx.lineTo(192, 86);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(64, 88);
      ctx.quadraticCurveTo(86, 74, 108, 86);
      ctx.moveTo(148, 86);
      ctx.quadraticCurveTo(170, 74, 192, 88);
      ctx.stroke();
    }

    // Subtle nose bridge & tip
    ctx.strokeStyle = 'rgba(70, 38, 22, 0.45)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(128, 118);
    ctx.lineTo(125, 148);
    ctx.quadraticCurveTo(128, 156, 136, 150);
    ctx.stroke();

    // Age character lines for mayor
    if (ageGroup === 'mayor') {
      ctx.strokeStyle = 'rgba(80, 48, 30, 0.35)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(92, 64);
      ctx.quadraticCurveTo(128, 58, 164, 64);
      ctx.stroke();
    }

    // Mouth / lips
    const lipColor = gender === 'femenino' ? '#be123c' : '#7f3535';
    ctx.strokeStyle = lipColor;
    ctx.fillStyle = lipColor;
    ctx.lineWidth = gender === 'femenino' ? 7 : 6;
    if (face === 'feliz' || face === 'guino') {
      ctx.beginPath();
      ctx.arc(128, 162, 28, 0.14 * Math.PI, 0.86 * Math.PI);
      ctx.stroke();
    } else if (face === 'sorprendido') {
      ctx.beginPath();
      ctx.ellipse(128, 180, 15, 18, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (face === 'cool') {
      ctx.beginPath();
      ctx.moveTo(104, 178);
      ctx.quadraticCurveTo(132, 190, 158, 170);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(106, 180);
      ctx.lineTo(150, 180);
      ctx.stroke();
    }
  };

  drawIllustrated();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  // Attempt to paint real profile photo onto the avatar face cleanly (CORS-safe fallback)
  if (photoUrl) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        ctx.fillStyle = skinColor;
        ctx.fillRect(0, 0, 256, 256);
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(128, 128, 114, 118, 0, 0, Math.PI * 2);
        ctx.clip();
        const scale = Math.max(256 / img.width, 256 / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.drawImage(img, (256 - w) / 2, (256 - h) / 2, w, h);
        ctx.restore();
        tex.needsUpdate = true;
      } catch {
        drawIllustrated();
        tex.needsUpdate = true;
      }
    };
    img.src = photoUrl;
  }

  return tex;
}

export interface AvatarRig {
  group: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  bodyPivot: THREE.Group;
  flyHalo: THREE.Mesh;
  jetpackGroup: THREE.Group;
  jetFlameLeft: THREE.Mesh;
  jetFlameRight: THREE.Mesh;
  stickPivot: THREE.Group;
  chatSprite: THREE.Sprite | null;
}

function buildStickMesh(kind: StickKind): THREE.Group {
  const g = new THREE.Group();
  const colors: Record<StickKind, { main: string; grip: string; emissive: string; ei: number; metal: number }> = {
    madera: { main: '#a16207', grip: '#1f2937', emissive: '#000000', ei: 0, metal: 0.08 },
    neon: { main: '#16b84e', grip: '#0f172a', emissive: '#16b84e', ei: 0.65, metal: 0.35 },
    dorado: { main: '#ffd62e', grip: '#78350f', emissive: '#f59e0b', ei: 0.45, metal: 0.92 },
    titanio: { main: '#38bdf8', grip: '#0f172a', emissive: '#0ea5e9', ei: 0.55, metal: 0.88 },
  };
  const cfg = colors[kind];
  const shaftMat = new THREE.MeshStandardMaterial({
    color: cfg.main,
    emissive: cfg.emissive,
    emissiveIntensity: cfg.ei,
    roughness: kind === 'madera' ? 0.72 : 0.25,
    metalness: cfg.metal,
  });
  const gripMat = new THREE.MeshStandardMaterial({ color: cfg.grip, roughness: 0.85 });

  // Handle in palm
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.34, 8), gripMat);
  handle.position.y = 0.08;
  // Barrel tapers thicker towards tip like a real baseball bat / palo
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.042, 0.92, 10), shaftMat);
  barrel.position.y = 0.7;
  barrel.castShadow = true;
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), shaftMat);
  tip.position.y = 1.16;
  g.add(handle, barrel, tip);
  // Point forward (+Z) from hand
  g.rotation.x = Math.PI * 0.42;
  return g;
}

export function buildAvatarMesh(config: AvatarConfig): AvatarRig {
  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  const skinMat = new THREE.MeshStandardMaterial({ color: config.skinColor, roughness: 0.68, metalness: 0.02 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: config.shirtColor, roughness: 0.78, metalness: 0.04 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: config.pantsColor, roughness: 0.84, metalness: 0.05 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: config.shoeColor, roughness: 0.42, metalness: 0.15 });
  const hairMat = new THREE.MeshStandardMaterial({ color: config.hairColor, roughness: 0.72, metalness: 0.06 });
  const accMat = new THREE.MeshStandardMaterial({
    color: config.accessoryColor,
    roughness: config.accessory === 'corona' ? 0.18 : 0.45,
    metalness: config.accessory === 'corona' ? 0.92 : 0.18,
  });

  const isFemale = config.gender === 'femenino';
  const ageScale = config.ageGroup === 'joven' ? 0.88 : config.ageGroup === 'mayor' ? 0.97 : 1.0;

  // Scale full rig realistically (~1.82m tall for adult compared to realistic doors, cars & buildings)
  bodyPivot.scale.setScalar(ageScale * 0.86);

  // Soft contact shadow disk at feet
  const shadowDisk = new THREE.Mesh(
    new THREE.CircleGeometry(0.48, 20),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.34, depthWrite: false })
  );
  shadowDisk.rotation.x = -Math.PI / 2;
  shadowDisk.position.y = 0.03;
  group.add(shadowDisk);

  // Legs (articulated rounded cylinders for realism)
  const makeLeg = (x: number) => {
    const leg = new THREE.Group();
    leg.position.set(x, 0.78, 0);
    const thigh = new THREE.Mesh(
      new THREE.CylinderGeometry(isFemale ? 0.115 : 0.125, isFemale ? 0.095 : 0.108, 0.64, 10),
      pantsMat
    );
    thigh.position.y = -0.32;
    thigh.castShadow = true;
    leg.add(thigh);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.15, 0.33), shoeMat);
    shoe.position.set(0, -0.69, 0.06);
    shoe.castShadow = true;
    leg.add(shoe);
    return leg;
  };
  const leftLeg = makeLeg(isFemale ? -0.14 : -0.16);
  const rightLeg = makeLeg(isFemale ? 0.14 : 0.16);
  bodyPivot.add(leftLeg, rightLeg);

  // Sculpted torso (masculino = broader chest, femenino = slim waist + hips)
  const torsoH = config.outfitStyle === 'hoodie' || config.outfitStyle === 'chaqueta' ? 0.76 : 0.7;
  const shoulderR = isFemale ? 0.25 : 0.34;
  const waistR = isFemale ? 0.22 : 0.28;
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(shoulderR, waistR, torsoH, 12), shirtMat);
  torso.scale.set(1.06, 1, 0.68);
  torso.position.y = 1.16;
  torso.castShadow = true;
  bodyPivot.add(torso);

  if (isFemale) {
    const hip = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.29, 0.24, 12), pantsMat);
    hip.scale.set(1.05, 1, 0.72);
    hip.position.y = 0.84;
    hip.castShadow = true;
    bodyPivot.add(hip);
  }

  if (config.outfitStyle === 'chaqueta') {
    const stripeMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4, metalness: 0.2 });
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.12, 0.4), stripeMat);
    collar.position.set(0, 1.5, 0);
    bodyPivot.add(collar);
    const zipper = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.7, 0.02), new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.85, roughness: 0.2 }));
    zipper.position.set(0, 1.15, 0.19);
    bodyPivot.add(zipper);
  } else if (config.outfitStyle === 'hoodie') {
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.05), shirtMat.clone());
    (pocket.material as THREE.MeshStandardMaterial).color.offsetHSL(0, 0, -0.08);
    pocket.position.set(0, 0.96, 0.19);
    bodyPivot.add(pocket);
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.22, 0.28), shirtMat);
    hood.position.set(0, 1.54, -0.14);
    bodyPivot.add(hood);
  } else if (config.outfitStyle === 'deportivo') {
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.66, 0.14, 0.38),
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 })
    );
    stripe.position.set(0, 1.24, 0);
    bodyPivot.add(stripe);
  }

  // Arms
  const makeArm = (x: number) => {
    const arm = new THREE.Group();
    arm.position.set(x, 1.46, 0);
    const sleeveLen = config.outfitStyle === 'camiseta' ? 0.26 : 0.5;
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.2, sleeveLen, 0.2), shirtMat);
    sleeve.position.y = -sleeveLen / 2;
    sleeve.castShadow = true;
    arm.add(sleeve);
    const forearmLen = 0.62 - sleeveLen;
    if (forearmLen > 0.05) {
      const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.17, forearmLen, 0.17), skinMat);
      forearm.position.y = -sleeveLen - forearmLen / 2;
      arm.add(forearm);
    }
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.16), skinMat);
    hand.position.y = -0.66;
    arm.add(hand);
    return arm;
  };
  const leftArm = makeArm(-0.44);
  const rightArm = makeArm(0.44);
  // Attach equipped Palo / Bate to right hand
  const stickPivot = new THREE.Group();
  stickPivot.position.set(0, -0.64, 0.04);
  stickPivot.add(buildStickMesh(config.equippedStick || 'madera'));
  rightArm.add(stickPivot);
  bodyPivot.add(leftArm, rightArm);

  // Flying energy ring beneath feet (visible only when airborne/flying)
  const flyHalo = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.92, 24),
    new THREE.MeshBasicMaterial({
      color: '#16b84e',
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  flyHalo.rotation.x = -Math.PI / 2;
  flyHalo.position.y = 0.06;
  flyHalo.visible = false;
  group.add(flyHalo);

  // 3D Jetpack strapped to the avatar's back (shown when flying!)
  const jetpackGroup = new THREE.Group();
  const jpMetal = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.85, roughness: 0.28 });
  const jpAccent = new THREE.MeshStandardMaterial({ color: '#ffd62e', metalness: 0.65, roughness: 0.25 });
  const jpTankL = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.58, 12), jpMetal);
  jpTankL.position.set(-0.14, 1.18, -0.28);
  const jpTankR = jpTankL.clone();
  jpTankR.position.x = 0.14;
  const jpBridge = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.14), jpAccent);
  jpBridge.position.set(0, 1.24, -0.26);
  const flameMat = new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.88 });
  const jetFlameLeft = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.55, 8), flameMat);
  jetFlameLeft.rotation.x = Math.PI;
  jetFlameLeft.position.set(-0.14, 0.66, -0.28);
  const jetFlameRight = jetFlameLeft.clone();
  jetFlameRight.position.x = 0.14;
  jetpackGroup.add(jpTankL, jpTankR, jpBridge, jetFlameLeft, jetFlameRight);
  jetpackGroup.visible = false;
  bodyPivot.add(jetpackGroup);

  // Neck & sculpted realistic Head with face photo / illustrated realistic portrait
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.115, 0.18, 12), skinMat);
  neck.position.y = 1.6;
  bodyPivot.add(neck);

  const faceTex = createFaceTexture(
    config.skinColor,
    config.face,
    config.gender || 'masculino',
    config.ageGroup || 'adulto',
    config.photoUrl || null
  );
  const faceMat = new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.56, metalness: 0.02 });
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 18, 14), skinMat);
  head.scale.set(0.95, 1.06, 0.96);
  head.position.y = 1.92;
  head.castShadow = true;
  bodyPivot.add(head);

  // Curved front face portrait panel so profile photo / illustrated face reads crisply
  const facePanel = new THREE.Mesh(new THREE.CircleGeometry(0.24, 18), faceMat);
  facePanel.position.set(0, 1.92, 0.255);
  bodyPivot.add(facePanel);

  // Subtle side ears
  const earL = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), skinMat);
  earL.position.set(-0.285, 1.92, 0);
  const earR = earL.clone();
  earR.position.x = 0.285;
  bodyPivot.add(earL, earR);

  // Hair styles (6 distinct silhouettes)
  if (config.hairStyle === 'corto') {
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.18, 0.6), hairMat);
    cap.position.y = 2.2;
    bodyPivot.add(cap);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.34, 0.14), hairMat);
    back.position.set(0, 2.02, -0.25);
    bodyPivot.add(back);
  } else if (config.hairStyle === 'ondulado') {
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.22, 0.62), hairMat);
    top.position.y = 2.22;
    bodyPivot.add(top);
    const left = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.32, 0.48), hairMat);
    left.position.set(-0.3, 2.04, -0.02);
    const right = left.clone();
    right.position.x = 0.3;
    bodyPivot.add(left, right);
  } else if (config.hairStyle === 'largo') {
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.2, 0.62), hairMat);
    top.position.y = 2.22;
    const cascade = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.85, 0.22), hairMat);
    cascade.position.set(0, 1.76, -0.24);
    bodyPivot.add(top, cascade);
  } else if (config.hairStyle === 'cola') {
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.18, 0.6), hairMat);
    top.position.y = 2.21;
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 0.48, 8), hairMat);
    tail.position.set(0, 1.88, -0.4);
    tail.rotation.x = 0.45;
    bodyPivot.add(top, tail);
  } else if (config.hairStyle === 'afro') {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 12), hairMat);
    puff.position.set(0, 2.15, -0.04);
    puff.castShadow = true;
    bodyPivot.add(puff);
  } else if (config.hairStyle === 'crestas') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.12, 0.56), hairMat);
    base.position.y = 2.2;
    bodyPivot.add(base);
    for (let i = -1; i <= 1; i += 1) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 6), hairMat);
      spike.position.set(0, 2.34, i * 0.16);
      bodyPivot.add(spike);
    }
  }

  // Accessories (7 options)
  if (config.accessory === 'gorra') {
    const dome = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.18, 0.62), accMat);
    dome.position.y = 2.26;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.06, 0.34), accMat);
    visor.position.set(0, 2.18, 0.36);
    bodyPivot.add(dome, visor);
  } else if (config.accessory === 'gafas') {
    const glassMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.12, metalness: 0.85 });
    const lLens = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.06), glassMat);
    lLens.position.set(-0.14, 1.95, 0.3);
    const rLens = lLens.clone();
    rLens.position.x = 0.14;
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 0.05), accMat);
    bridge.position.set(0, 1.97, 0.3);
    bodyPivot.add(lLens, rLens, bridge);
  } else if (config.accessory === 'audifonos') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.045, 8, 16, Math.PI), accMat);
    band.position.y = 2.02;
    const lCup = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 12), accMat);
    lCup.rotation.z = Math.PI / 2;
    lCup.position.set(-0.33, 1.94, 0);
    const rCup = lCup.clone();
    rCup.position.x = 0.33;
    bodyPivot.add(band, lCup, rCup);
  } else if (config.accessory === 'mochila') {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.56, 0.24), accMat);
    pack.position.set(0, 1.15, -0.3);
    pack.castShadow = true;
    bodyPivot.add(pack);
  } else if (config.accessory === 'sombrero') {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.58, 0.06, 18), accMat);
    brim.position.y = 2.22;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.24, 16), accMat);
    crown.position.y = 2.36;
    bodyPivot.add(brim, crown);
  } else if (config.accessory === 'corona') {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.24, 0.16, 12), accMat);
    ring.position.y = 2.32;
    bodyPivot.add(ring);
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.18, 4), accMat);
      tip.position.set(Math.cos(a) * 0.2, 2.46, Math.sin(a) * 0.2);
      bodyPivot.add(tip);
    }
  }

  // Name tag floating clearly above head
  const nameTag = createNameTagSprite(
    config.displayName || 'Vecino',
    'rgba(15, 23, 42, 0.88)',
    '#ffffff',
    '#16b84e',
    2.9,
    0.66
  );
  nameTag.position.y = 2.95;
  group.add(nameTag);

  return { group, leftLeg, rightLeg, leftArm, rightArm, bodyPivot, flyHalo, jetpackGroup, jetFlameLeft, jetFlameRight, stickPivot, chatSprite: null };
}

export function buildVehicleMesh(kind: VehicleKind, colorHex: string): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: colorHex,
    roughness: 0.32,
    metalness: 0.45,
    clearcoat: 0.7,
    clearcoatRoughness: 0.2,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: '#1a1d21', roughness: 0.9, metalness: 0.05 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.22, metalness: 0.9 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#1e3a5f', roughness: 0.12, metalness: 0.6, transparent: true, opacity: 0.82 });
  const lampMat = new THREE.MeshStandardMaterial({ color: '#fff7c2', emissive: '#ffd62e', emissiveIntensity: 0.9, roughness: 0.2 });

  const makeWheel = (radius: number, width: number, x: number, y: number, z: number) => {
    const w = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 16), tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, width + 0.02, 12), chromeMat);
    rim.rotation.z = Math.PI / 2;
    w.add(tire, rim);
    w.position.set(x, y, z);
    return w;
  };

  if (kind === 'bicicleta') {
    g.add(makeWheel(0.46, 0.1, 0, 0.46, -0.78), makeWheel(0.46, 0.1, 0, 0.46, 0.78));
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1.55), bodyMat);
    frame.position.set(0, 0.76, 0);
    const fork = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.72, 0.1), chromeMat);
    fork.position.set(0, 0.9, 0.68);
    fork.rotation.x = -0.22;
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.08, 0.08), chromeMat);
    handle.position.set(0, 1.24, 0.62);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.36), tireMat);
    seat.position.set(0, 1.06, -0.35);
    g.add(frame, fork, handle, seat);
  } else if (kind === 'moto') {
    g.add(makeWheel(0.48, 0.22, 0, 0.48, -0.88), makeWheel(0.48, 0.22, 0, 0.48, 0.88));
    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.56, 1.35), bodyMat);
    tank.position.set(0, 0.88, 0.08);
    tank.castShadow = true;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.95), tireMat);
    seat.position.set(0, 1.06, -0.45);
    const cowl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.34), bodyMat);
    cowl.position.set(0, 1.16, 0.72);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.1), lampMat);
    lamp.position.set(0, 1.16, 0.92);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 0.08), chromeMat);
    bar.position.set(0, 1.36, 0.62);
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.85, 8), chromeMat);
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(0.32, 0.55, -0.58);
    g.add(tank, seat, cowl, lamp, bar, exhaust);
  } else if (kind === 'carro') {
    g.add(
      makeWheel(0.46, 0.28, -0.95, 0.46, 1.25),
      makeWheel(0.46, 0.28, 0.95, 0.46, 1.25),
      makeWheel(0.46, 0.28, -0.95, 0.46, -1.25),
      makeWheel(0.46, 0.28, 0.95, 0.46, -1.25)
    );
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.72, 3.85), bodyMat);
    chassis.position.set(0, 0.78, 0);
    chassis.castShadow = true;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.68, 2.05), bodyMat);
    cabin.position.set(0, 1.44, -0.22);
    cabin.castShadow = true;
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.52, 2.1), glassMat);
    windshield.position.set(0, 1.4, -0.22);
    const lLamp = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.18, 0.08), lampMat);
    lLamp.position.set(-0.66, 0.88, 1.94);
    const rLamp = lLamp.clone();
    rLamp.position.x = 0.66;
    const tailMat = new THREE.MeshStandardMaterial({ color: '#ef3340', emissive: '#b91c1c', emissiveIntensity: 0.5 });
    const lTail = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.18, 0.08), tailMat);
    lTail.position.set(-0.66, 0.88, -1.94);
    const rTail = lTail.clone();
    rTail.position.x = 0.66;
    g.add(chassis, cabin, windshield, lLamp, rLamp, lTail, rTail);
  } else if (kind === 'camion') {
    g.add(
      makeWheel(0.58, 0.36, -1.16, 0.58, 1.85),
      makeWheel(0.58, 0.36, 1.16, 0.58, 1.85),
      makeWheel(0.58, 0.36, -1.16, 0.58, -1.65),
      makeWheel(0.58, 0.36, 1.16, 0.58, -1.65)
    );
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.26, 1.85, 1.85), bodyMat);
    cab.position.set(0, 1.56, 1.75);
    cab.castShadow = true;
    const glass = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.68, 0.12), glassMat);
    glass.position.set(0, 1.92, 2.66);
    const cargo = new THREE.Mesh(
      new THREE.BoxGeometry(2.38, 2.15, 3.65),
      new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.55, metalness: 0.15 })
    );
    cargo.position.set(0, 1.92, -1.15);
    cargo.castShadow = true;
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.32, 0.3), chromeMat);
    bumper.position.set(0, 0.68, 2.75);
    const lLamp = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.2, 0.08), lampMat);
    lLamp.position.set(-0.76, 0.96, 2.7);
    const rLamp = lLamp.clone();
    rLamp.position.x = 0.76;
    g.add(cab, glass, cargo, bumper, lLamp, rLamp);
  } else {
    // Volqueta (dump truck)
    g.add(
      makeWheel(0.68, 0.42, -1.24, 0.68, 1.95),
      makeWheel(0.68, 0.42, 1.24, 0.68, 1.95),
      makeWheel(0.68, 0.42, -1.24, 0.68, -1.2),
      makeWheel(0.68, 0.42, 1.24, 0.68, -1.2),
      makeWheel(0.68, 0.42, -1.24, 0.68, -2.55),
      makeWheel(0.68, 0.42, 1.24, 0.68, -2.55)
    );
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.36, 5.4), tireMat);
    chassis.position.set(0, 0.88, -0.15);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.26, 1.65, 1.75), bodyMat);
    cab.position.set(0, 1.82, 1.9);
    cab.castShadow = true;
    const glass = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.58, 0.1), glassMat);
    glass.position.set(0, 2.1, 2.76);
    const bed = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.48, 3.65), bodyMat);
    bed.position.set(0, 1.84, -1.1);
    bed.castShadow = true;
    const load = new THREE.Mesh(
      new THREE.BoxGeometry(2.15, 0.42, 3.25),
      new THREE.MeshStandardMaterial({ color: '#78716c', roughness: 0.95 })
    );
    load.position.set(0, 2.52, -1.1);
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.1, 8), chromeMat);
    pipe.position.set(1.18, 2.25, 0.95);
    const lLamp = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.2, 0.1), lampMat);
    lLamp.position.set(-0.78, 1.25, 2.8);
    const rLamp = lLamp.clone();
    rLamp.position.x = 0.78;
    g.add(chassis, cab, glass, bed, load, pipe, lLamp, rLamp);
  }

  const scaleMap: Record<VehicleKind, number> = {
    bicicleta: 1.12,
    moto: 1.18,
    carro: 1.24,
    camion: 1.26,
    volqueta: 1.26,
  };
  g.scale.setScalar(scaleMap[kind] || 1.2);

  return g;
}

export function buildCatMesh(color: string, name: string): {
  group: THREE.Group;
  tail: THREE.Mesh;
} {
  const g = new THREE.Group();
  const furMat = new THREE.MeshStandardMaterial({ color, roughness: 0.78, metalness: 0.04 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.3 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#22c55e', emissive: '#16a34a', emissiveIntensity: 0.35, roughness: 0.2 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.56), furMat);
  body.position.set(0, 0.32, 0);
  body.castShadow = true;
  g.add(body);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.25, 0.26), furMat);
  head.position.set(0, 0.5, 0.28);
  head.castShadow = true;
  g.add(head);

  const earGeo = new THREE.ConeGeometry(0.065, 0.14, 4);
  const lEar = new THREE.Mesh(earGeo, furMat);
  lEar.position.set(-0.09, 0.67, 0.27);
  lEar.rotation.y = Math.PI / 4;
  const rEar = lEar.clone();
  rEar.position.x = 0.09;
  g.add(lEar, rEar);

  const lEye = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.03), eyeMat);
  lEye.position.set(-0.07, 0.52, 0.41);
  const rEye = lEye.clone();
  rEye.position.x = 0.07;
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.04), darkMat);
  nose.position.set(0, 0.46, 0.42);
  g.add(lEye, rEye, nose);

  const legOffsets = [
    [-0.1, 0.18],
    [0.1, 0.18],
    [-0.1, -0.18],
    [0.1, -0.18],
  ];
  legOffsets.forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.08), furMat);
    leg.position.set(lx, 0.11, lz);
    g.add(leg);
  });

  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.06), furMat);
  tail.position.set(0, 0.52, -0.32);
  tail.rotation.x = -0.35;
  g.add(tail);

  const tag = createNameTagSprite(`🐱 ${name}`, 'rgba(30, 41, 59, 0.88)', '#f8fafc', '#38bdf8', 1.75, 0.42);
  tag.position.y = 1.05;
  g.add(tag);

  return { group: g, tail };
}

export function buildLotMesh(lot: WorldLotItem): THREE.Group {
  const g = new THREE.Group();
  const isBuilt = Boolean(lot.ownerId && lot.builtName);

  if (isBuilt) {
    // Built player local/store on this lot
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(lot.w - 0.8, 0.36, lot.d - 0.8),
      new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.9 })
    );
    base.position.y = 0.18;
    base.receiveShadow = true;
    const h = 6.2;
    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(lot.w - 2.2, h, lot.d - 2.4),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.78 })
    );
    wall.position.y = h / 2 + 0.36;
    wall.castShadow = true;
    wall.receiveShadow = true;
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(lot.w - 1.6, 0.65, lot.d - 1.8),
      new THREE.MeshStandardMaterial({ color: '#16b84e', roughness: 0.55, metalness: 0.15 })
    );
    roof.position.y = h + 0.68;
    roof.castShadow = true;
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 3.0, 0.25),
      new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.4 })
    );
    door.position.set(0, 1.86, (lot.d - 2.4) / 2 + 0.08);
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(lot.w - 2.8, 0.35, 1.35),
      new THREE.MeshStandardMaterial({ color: '#ffd62e', roughness: 0.45 })
    );
    awning.position.set(0, 3.55, (lot.d - 2.4) / 2 + 0.65);
    const tag = createNameTagSprite(
      `🏬 ${lot.builtName}`,
      'rgba(13, 59, 32, 0.94)',
      '#ffd62e',
      '#16b84e',
      4.6,
      0.86
    );
    tag.position.y = h + 2.3;
    g.add(base, wall, roof, door, awning, tag);
  } else {
    // Green sellable parcel with corner stakes & "EN VENTA" sign
    const grassPad = new THREE.Mesh(
      new THREE.BoxGeometry(lot.w, 0.18, lot.d),
      new THREE.MeshStandardMaterial({ color: '#4d9a3e', roughness: 0.96 })
    );
    grassPad.position.y = 0.09;
    grassPad.receiveShadow = true;
    g.add(grassPad);

    const fenceMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.6 });
    const postGeo = new THREE.BoxGeometry(0.28, 1.3, 0.28);
    const hw = lot.w / 2 - 0.3;
    const hd = lot.d / 2 - 0.3;
    [
      [-hw, -hd],
      [hw, -hd],
      [-hw, hd],
      [hw, hd],
    ].forEach(([px, pz]) => {
      const post = new THREE.Mesh(postGeo, fenceMat);
      post.position.set(px, 0.72, pz);
      post.castShadow = true;
      g.add(post);
    });

    const railX = new THREE.BoxGeometry(lot.w - 0.6, 0.12, 0.12);
    const railZ = new THREE.BoxGeometry(0.12, 0.12, lot.d - 0.6);
    const rN = new THREE.Mesh(railX, fenceMat);
    rN.position.set(0, 1.05, -hd);
    const rS = new THREE.Mesh(railX, fenceMat);
    rS.position.set(0, 1.05, hd);
    const rW = new THREE.Mesh(railZ, fenceMat);
    rW.position.set(-hw, 1.05, 0);
    const rE = new THREE.Mesh(railZ, fenceMat);
    rE.position.set(hw, 1.05, 0);
    g.add(rN, rS, rW, rE);

    const signPole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 2.4, 8),
      new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.5 })
    );
    signPole.position.set(0, 1.2, 0);
    g.add(signPole);

    const tag = createNameTagSprite(
      `🌿 ${lot.label} · $${Math.round(lot.price / 1000)}k`,
      'rgba(13, 59, 32, 0.92)',
      '#bbf7d0',
      '#ffd62e',
      4.4,
      0.84
    );
    tag.position.y = 3.1;
    g.add(tag);
  }

  return g;
}

export function buildPuppyMesh(color: string, collarColor: string, name: string): {
  group: THREE.Group;
  tail: THREE.Mesh;
} {
  const g = new THREE.Group();
  const furMat = new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.02 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.3 });
  const collarMat = new THREE.MeshStandardMaterial({ color: collarColor, roughness: 0.4, metalness: 0.2 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.36, 0.72), furMat);
  body.position.set(0, 0.42, 0);
  body.castShadow = true;
  g.add(body);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.34, 0.36), furMat);
  head.position.set(0, 0.66, 0.34);
  head.castShadow = true;
  g.add(head);

  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.18), furMat);
  snout.position.set(0, 0.58, 0.56);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.05), darkMat);
  nose.position.set(0, 0.62, 0.65);
  const lEar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.24, 0.12), furMat);
  lEar.position.set(-0.22, 0.64, 0.3);
  const rEar = lEar.clone();
  rEar.position.x = 0.22;
  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 0.34), collarMat);
  collar.position.set(0, 0.52, 0.24);
  g.add(snout, nose, lEar, rEar, collar);

  const legOffsets = [
    [-0.15, 0.22],
    [0.15, 0.22],
    [-0.15, -0.22],
    [0.15, -0.22],
  ];
  legOffsets.forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.28, 0.11), furMat);
    leg.position.set(lx, 0.14, lz);
    g.add(leg);
  });

  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.3, 0.08), furMat);
  tail.position.set(0, 0.6, -0.38);
  tail.rotation.x = -0.55;
  g.add(tail);

  const tag = createNameTagSprite(`🐶 ${name}`, 'rgba(13, 59, 32, 0.9)', '#ffd62e', '#ffd62e', 1.8, 0.45);
  tag.position.y = 1.2;
  g.add(tag);

  return { group: g, tail };
}

export function buildBuildingMesh(store: WorldStore): THREE.Group {
  const g = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({ color: store.wallColor, roughness: 0.88, metalness: 0.04 });
  const roofMat = new THREE.MeshStandardMaterial({ color: store.roofColor, roughness: 0.72, metalness: 0.18 });
  const trimMat = new THREE.MeshStandardMaterial({ color: store.isSupermarket ? '#16b84e' : '#475569', roughness: 0.55, metalness: 0.2 });
  const winMat = new THREE.MeshStandardMaterial({ color: '#1e3a5f', roughness: 0.18, metalness: 0.7, emissive: '#fef3c7', emissiveIntensity: 0.14 });
  const doorMat = new THREE.MeshStandardMaterial({ color: '#3b2416', roughness: 0.65 });

  // Foundation curb
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(store.w + 0.6, 0.4, store.d + 0.6),
    new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.9 })
  );
  base.position.y = 0.2;
  base.receiveShadow = true;
  g.add(base);

  // Main building volume
  const body = new THREE.Mesh(new THREE.BoxGeometry(store.w, store.h, store.d), wallMat);
  body.position.y = store.h / 2 + 0.35;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Sloped/hipped roof eaves (modern flat pavilion roof for app cubículos)
  if (store.hubKind === 'cubiculo') {
    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(store.w + 0.5, 0.55, store.d + 0.5),
      roofMat
    );
    cap.position.y = store.h + 0.62;
    cap.castShadow = true;
    g.add(cap);
    const beacon = new THREE.Mesh(
      new THREE.BoxGeometry(store.w - 0.8, 0.28, 0.28),
      new THREE.MeshBasicMaterial({ color: '#ffd62e' })
    );
    beacon.position.set(0, store.h + 0.96, store.d / 2 + 0.08);
    g.add(beacon);
    const topTag = createNameTagSprite(
      store.name,
      'rgba(15, 23, 42, 0.92)',
      '#ffd62e',
      store.roofColor,
      4.4,
      0.78
    );
    topTag.position.set(0, store.h + 2.35, 0);
    g.add(topTag);
  } else {
    const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(store.w, store.d) * 0.76, 2.6, 4), roofMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = store.h + 1.62;
    roof.scale.set(store.w / Math.max(store.w, store.d), 1, store.d / Math.max(store.w, store.d));
    roof.castShadow = true;
    g.add(roof);
  }

  // Storefront awning & door
  const awning = new THREE.Mesh(new THREE.BoxGeometry(store.w * 0.82, 0.36, 1.5), trimMat);
  awning.position.set(0, 3.2, store.d / 2 + 0.62);
  g.add(awning);

  const door = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.8, 0.18), doorMat);
  door.position.set(0, 1.75, store.d / 2 + 0.08);
  g.add(door);

  // Upper/side windows
  const wxOff = store.w * 0.28;
  [-wxOff, wxOff].forEach((wx) => {
    const win = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.35, 0.12), winMat);
    win.position.set(wx, 2.1, store.d / 2 + 0.08);
    g.add(win);
    if (store.h >= 6.8) {
      const win2 = win.clone();
      win2.position.y = 4.9;
      g.add(win2);
    }
  });

  // Crisp storefront sign above awning
  const signBg =
    store.hubKind === 'ropa'
      ? '#831843'
      : store.hubKind === 'banco'
        ? '#0f766e'
        : store.hubKind === 'actividades'
          ? '#075985'
          : store.hubKind === 'cubiculo'
            ? store.roofColor
            : store.isRealRegistered
              ? '#0d3b20'
              : '#1e293b';
  const signBorder =
    store.hubKind === 'ropa'
      ? '#f472b6'
      : store.hubKind === 'banco'
        ? '#ffd62e'
        : store.hubKind === 'actividades'
          ? '#38bdf8'
          : store.hubKind === 'cubiculo'
            ? '#ffd62e'
            : store.isRealRegistered
              ? '#ffd62e'
              : '#16b84e';
  const signPrefix =
    store.hubKind === 'ropa'
      ? '👕 '
      : store.hubKind === 'banco'
        ? '🏦 '
        : store.hubKind === 'actividades'
          ? '🎡 '
          : store.hubKind === 'cubiculo'
            ? '🧩 '
            : '';
  const signTex = makeCanvasLabelTexture(
    `${signPrefix}${store.name}`,
    signBg,
    '#ffffff',
    signBorder
  );
  const signMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(Math.min(store.w - 0.6, 9.8), 1.85),
    new THREE.MeshBasicMaterial({ map: signTex })
  );
  signMesh.position.set(0, 4.15, store.d / 2 + 0.16);
  g.add(signMesh);

  // Render real registered store/pharmacy logo plaque beside sign if available
  if (store.logoUrl) {
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    loader.load(
      store.logoUrl,
      (logoTex) => {
        logoTex.colorSpace = THREE.SRGBColorSpace;
        const logoMat = new THREE.MeshBasicMaterial({ map: logoTex, transparent: true });
        const logoPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7), logoMat);
        logoPlane.position.set(-Math.min(store.w - 2, 7.6) * 0.5, 4.15, store.d / 2 + 0.24);
        g.add(logoPlane);
      },
      undefined,
      () => {
        /* ignore broken/CORS logo cleanly */
      }
    );
  }

  if (store.hubKind === 'iglesia') {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(3.2, 6.0, 3.2), wallMat);
    tower.position.set(0, store.h + 2.8, store.d * 0.28);
    const crossMat = new THREE.MeshStandardMaterial({ color: '#ffd62e', metalness: 0.9, roughness: 0.2 });
    const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.6, 0.28), crossMat);
    vBar.position.set(0, store.h + 6.8, store.d * 0.28);
    const hBar = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.28, 0.28), crossMat);
    hBar.position.set(0, store.h + 7.2, store.d * 0.28);
    g.add(tower, vBar, hBar);
  }

  g.position.set(store.x, 0, store.z);
  return g;
}

export function buildDogFoodMesh(label: string): THREE.Group {
  const g = new THREE.Group();
  const bagMat = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.55, metalness: 0.1 });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#fef3c7', roughness: 0.45 });
  const bag = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.88, 0.42), bagMat);
  bag.position.y = 0.65;
  bag.castShadow = true;
  const bone = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.08), trimMat);
  bone.position.set(0, 0.72, 0.23);
  g.add(bag, bone);

  const glow = new THREE.Mesh(
    new THREE.CircleGeometry(0.75, 16),
    new THREE.MeshBasicMaterial({ color: '#fb923c', transparent: true, opacity: 0.28, depthWrite: false })
  );
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.05;
  g.add(glow);

  const tag = createNameTagSprite(`🦴 ${label}`, 'rgba(124, 45, 18, 0.92)', '#fed7aa', '#fb923c', 2.4, 0.48);
  tag.position.y = 1.65;
  g.add(tag);
  return g;
}

export function buildCashPickupMesh(amount: number): THREE.Group {
  const g = new THREE.Group();
  const billMat = new THREE.MeshStandardMaterial({
    color: '#16b84e',
    emissive: '#15803d',
    emissiveIntensity: 0.45,
    roughness: 0.35,
    metalness: 0.15,
  });
  const bandMat = new THREE.MeshStandardMaterial({
    color: '#ffd62e',
    emissive: '#f59e0b',
    emissiveIntensity: 0.35,
    roughness: 0.25,
    metalness: 0.85,
  });

  const bundle = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.42, 0.56), billMat);
  bundle.position.y = 1.1;
  bundle.castShadow = true;
  const strap = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.45, 0.6), bandMat);
  strap.position.y = 1.1;
  const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.08, 12), bandMat);
  coin.rotation.z = Math.PI / 2;
  coin.position.set(0, 1.56, 0);
  g.add(bundle, strap, coin);

  const glow = new THREE.Mesh(
    new THREE.CircleGeometry(0.95, 18),
    new THREE.MeshBasicMaterial({ color: '#16b84e', transparent: true, opacity: 0.28, depthWrite: false })
  );
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.05;
  g.add(glow);

  const tag = createNameTagSprite(
    `💵 ${formatMoney(amount)}`,
    'rgba(6, 78, 59, 0.92)',
    '#fef08a',
    '#16b84e',
    2.6,
    0.52
  );
  tag.position.y = 2.35;
  g.add(tag);
  return g;
}

export function buildKeyMesh(label: string): THREE.Group {
  const g = new THREE.Group();
  const gold = new THREE.MeshStandardMaterial({
    color: '#ffd62e',
    emissive: '#f59e0b',
    emissiveIntensity: 0.45,
    metalness: 0.92,
    roughness: 0.16,
  });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.12, 10, 18), gold);
  ring.position.set(0, 1.45, 0);
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.95, 0.16), gold);
  shaft.position.set(0, 0.72, 0);
  const tooth1 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.16), gold);
  tooth1.position.set(0.22, 0.44, 0);
  const tooth2 = tooth1.clone();
  tooth2.position.y = 0.68;
  g.add(ring, shaft, tooth1, tooth2);

  const glow = new THREE.Mesh(
    new THREE.CircleGeometry(1.1, 20),
    new THREE.MeshBasicMaterial({ color: '#ffd62e', transparent: true, opacity: 0.28, depthWrite: false })
  );
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.06;
  g.add(glow);

  const tag = createNameTagSprite(`🔑 ${label}`, 'rgba(120, 53, 15, 0.92)', '#fef08a', '#ffd62e', 2.8, 0.56);
  tag.position.y = 2.65;
  g.add(tag);
  return g;
}

export function buildDoorMesh(label: string): { group: THREE.Group; hinge: THREE.Group } {
  const g = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.45, metalness: 0.55 });
  const leafMat = new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.55, metalness: 0.15 });
  const lockMat = new THREE.MeshStandardMaterial({ color: '#ffd62e', metalness: 0.9, roughness: 0.2 });

  const leftPost = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.9, 0.5), frameMat);
  leftPost.position.set(-1.3, 1.95, 0);
  const rightPost = leftPost.clone();
  rightPost.position.x = 1.3;
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.45, 0.6), frameMat);
  lintel.position.set(0, 3.9, 0);
  g.add(leftPost, rightPost, lintel);

  const hinge = new THREE.Group();
  hinge.position.set(-1.08, 0, 0);
  const panel = new THREE.Mesh(new THREE.BoxGeometry(2.16, 3.65, 0.22), leafMat);
  panel.position.set(1.08, 1.82, 0);
  panel.castShadow = true;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), lockMat);
  knob.position.set(1.86, 1.65, 0.18);
  hinge.add(panel, knob);
  g.add(hinge);

  const tag = createNameTagSprite(`🚪 ${label}`, 'rgba(15, 23, 42, 0.9)', '#ffd62e', '#f59e0b', 2.9, 0.58);
  tag.position.y = 4.95;
  g.add(tag);

  return { group: g, hinge };
}

export function buildBanditMesh(name: string): { group: THREE.Group; bodyMat: THREE.MeshStandardMaterial } {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.62, metalness: 0.1 });
  const skinMat = new THREE.MeshStandardMaterial({ color: '#d8a47f', roughness: 0.7 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.85 });

  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.78, 0.28), darkMat);
  legs.position.y = 0.39;
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.76, 0.38), bodyMat);
  torso.position.y = 1.15;
  torso.castShadow = true;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.52, 0.52), skinMat);
  head.position.y = 1.85;
  const mask = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.18, 0.56), darkMat);
  mask.position.y = 1.92;
  const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 0.26, 10), darkMat);
  hat.position.y = 2.22;
  g.add(legs, torso, head, mask, hat);

  const tag = createNameTagSprite(`⚔️ ${name}`, 'rgba(127, 29, 29, 0.92)', '#fecaca', '#ef4444', 2.9, 0.58);
  tag.position.y = 2.95;
  g.add(tag);

  return { group: g, bodyMat };
}

export function buildFountainMesh(): THREE.Group {
  const g = new THREE.Group();
  const stone = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.8, metalness: 0.08 });
  const water = new THREE.MeshPhysicalMaterial({ color: '#0ea5e9', roughness: 0.12, metalness: 0.2, clearcoat: 1.0, transparent: true, opacity: 0.85 });

  const rim = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.1, 0.75, 20), stone);
  rim.position.y = 0.38;
  const pool = new THREE.Mesh(new THREE.CylinderGeometry(3.35, 3.35, 0.55, 20), water);
  pool.position.y = 0.48;
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.85, 2.2, 12), stone);
  pillar.position.y = 1.35;
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 0.7, 0.45, 16), stone);
  bowl.position.y = 2.35;
  const topJet = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 10), water);
  topJet.position.y = 2.85;
  g.add(rim, pool, pillar, bowl, topJet);
  return g;
}

export function buildTreeMesh(scale = 1, tint = '#2f6d34'): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#5b3a24', roughness: 0.92 });
  const leafMat = new THREE.MeshStandardMaterial({ color: tint, roughness: 0.82 });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 2.2, 8), trunkMat);
  trunk.position.y = 1.1;
  trunk.castShadow = true;
  const c1 = new THREE.Mesh(new THREE.ConeGeometry(2.1, 3.6, 8), leafMat);
  c1.position.y = 3.2;
  c1.castShadow = true;
  const c2 = new THREE.Mesh(new THREE.ConeGeometry(1.55, 2.8, 8), leafMat);
  c2.position.y = 4.9;
  g.add(trunk, c1, c2);
  g.scale.setScalar(scale);
  return g;
}
