/**
 * WebGL2 / WebGL 分区柔性骨骼网格渲染器（告别“整体缩放射线史莱姆感”）
 *
 * 原理：
 * 将 512x512 透明全身立绘细分为 20x28 顶点网格，按人体解剖权重分区驱动：
 * - 脚部（v > 0.84）站立态严格贴地锁定，绝不橡胶拉扯
 * - 头部（v < 0.56）绕脖颈枢纽独立微转，实时跟随全局鼠标位置（带阻尼弹簧惯性）
 * - 呆毛与猫耳（v < 0.28）附带延迟弹性随动
 * - 两侧卷发与猫尾（hairWingZone）独立波浪二级飘动
 * - 拖拽 / 抛飞态以领口（v = 0.22）为悬点，按真实横向拖拽速度弯曲摆荡
 */

const COLS = 20;
const ROWS = 28;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

const VERT_SRC = `
attribute vec2 a_pos;
attribute vec2 a_uv;
varying vec2 v_uv;
void main() {
  v_uv = a_uv;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FRAG_SRC = `
precision mediump float;
uniform sampler2D u_tex;
uniform float u_dim;
varying vec2 v_uv;
void main() {
  vec4 c = texture2D(u_tex, v_uv);
  // Premultiplied color dim for cozy sleep mode
  gl_FragColor = vec4(c.rgb * u_dim, c.a);
}
`;

export class PetRigRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.canvas.width = 512;
    this.canvas.height = 512;
    this.gl = canvas.getContext("webgl", {
      alpha: true,
      premultipliedAlpha: true,
      antialias: true,
      preserveDrawingBuffer: false,
    });

    this.textures = new Map();
    this.currentMood = "idle";
    this.active = true;

    // Live spring states
    this.lookX = 0;
    this.lookY = 0;
    this.targetLookX = 0;
    this.targetLookY = 0;

    this.facing = 1;       // +1 normal, -1 flipped horizontally
    this.targetFacing = 1;

    this.dragVx = 0;
    this.smoothDragVx = 0;
    this.pendulumAngle = 0;
    this.pendulumVel = 0;

    this.isWalking = false;
    this.walkPhase = 0;
    this.isDragging = false;
    this.isAirborne = false;

    // One-shot damped spring impulses (petting / alert hop / landing impact)
    this.hopTime = 99;
    this.hopStrength = 0;
    this.boopTime = 99;
    this.boopStrength = 0;
    this.landTime = 99;
    this.landStrength = 0;

    this._lastFrame = performance.now();
    this._t = 0;

    if (this.gl) {
      this._initGL();
      this._startLoop();
    }
  }

  _compile(type, src) {
    const gl = this.gl;
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    return sh;
  }

  _initGL() {
    const gl = this.gl;
    const prog = gl.createProgram();
    gl.attachShader(prog, this._compile(gl.VERTEX_SHADER, VERT_SRC));
    gl.attachShader(prog, this._compile(gl.FRAGMENT_SHADER, FRAG_SRC));
    gl.linkProgram(prog);
    gl.useProgram(prog);
    this.prog = prog;

    this.aPos = gl.getAttribLocation(prog, "a_pos");
    this.aUv = gl.getAttribLocation(prog, "a_uv");
    this.uTex = gl.getUniformLocation(prog, "u_tex");
    this.uDim = gl.getUniformLocation(prog, "u_dim");

    const vCount = (COLS + 1) * (ROWS + 1);
    this.baseU = new Float32Array(vCount);
    this.baseV = new Float32Array(vCount);
    this.posData = new Float32Array(vCount * 2);
    this.uvData = new Float32Array(vCount * 2);

    let idx = 0;
    for (let r = 0; r <= ROWS; r++) {
      const v = r / ROWS;
      for (let c = 0; c <= COLS; c++) {
        const u = c / COLS;
        this.baseU[idx] = u;
        this.baseV[idx] = v;
        this.uvData[idx * 2] = u;
        this.uvData[idx * 2 + 1] = v;
        idx++;
      }
    }

    const indices = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const i0 = r * (COLS + 1) + c;
        const i1 = i0 + 1;
        const i2 = i0 + (COLS + 1);
        const i3 = i2 + 1;
        indices.push(i0, i2, i1, i1, i2, i3);
      }
    }
    this.indexCount = indices.length;

    this.posBuf = gl.createBuffer();
    this.uvBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.uvBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.uvData, gl.STATIC_DRAW);

    this.idxBuf = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.idxBuf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);
  }

  loadSprite(mood, url) {
    if (!this.gl) return;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const gl = this.gl;
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      this.textures.set(mood, tex);
    };
    img.src = url;
  }

  setMood(mood) {
    if (mood !== this.currentMood) {
      this.currentMood = mood;
      if (mood === "alert") {
        // Trigger ONE celebratory hop instead of infinite bouncing
        this.hopTime = 0;
        this.hopStrength = 1.0;
      } else if (mood === "happy") {
        this.boopTime = 0;
        this.boopStrength = 0.9;
      }
    }
  }

  setCursorOffset(nx, ny) {
    this.targetLookX = clamp(nx, -1, 1);
    this.targetLookY = clamp(ny, -1, 1);
  }

  setFacing(dir) {
    this.targetFacing = dir < 0 ? -1 : 1;
  }

  setWalking(walking) {
    this.isWalking = Boolean(walking);
    if (!walking) this.targetFacing = 1;
  }

  setDragging(dragging) {
    this.isDragging = Boolean(dragging);
    if (!dragging) this.dragVx = 0;
  }

  setAirborne(airborne) {
    this.isAirborne = Boolean(airborne);
    if (!airborne) this.dragVx = 0;
  }

  setDragVelocity(vx) {
    this.dragVx = clamp(vx, -1800, 1800);
  }

  triggerBoop(strength = 0.8) {
    this.boopTime = 0;
    this.boopStrength = strength;
  }

  triggerLanding(strength = 0.85) {
    this.landTime = 0;
    this.landStrength = clamp(strength, 0.3, 1.3);
  }

  setActive(active) {
    this.active = Boolean(active);
  }

  _startLoop() {
    const frame = (now) => {
      const dt = Math.min(0.04, Math.max(0.004, (now - this._lastFrame) / 1000));
      this._lastFrame = now;
      if (this.active) {
        this._step(dt);
        this._draw();
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  _step(dt) {
    this._t += dt;
    this.hopTime += dt;
    this.boopTime += dt;
    this.landTime += dt;

    // Smooth cursor look-at damping
    const lookLerp = 1 - Math.exp(-7.5 * dt);
    this.lookX += (this.targetLookX - this.lookX) * lookLerp;
    this.lookY += (this.targetLookY - this.lookY) * lookLerp;

    // Smooth horizontal turn
    const faceLerp = 1 - Math.exp(-14 * dt);
    this.facing += (this.targetFacing - this.facing) * faceLerp;

    // Real spring pendulum for drag/airborne velocity
    const velLerp = 1 - Math.exp(-12 * dt);
    this.smoothDragVx += (this.dragVx - this.smoothDragVx) * velLerp;
    const targetPend = (this.isDragging || this.isAirborne)
      ? clamp(-this.smoothDragVx / 1600, -0.34, 0.34)
      : 0;
    const springForce = (targetPend - this.pendulumAngle) * 78.0 - this.pendulumVel * 9.5;
    this.pendulumVel += springForce * dt;
    this.pendulumAngle += this.pendulumVel * dt;

    // Decay dragVx if no new move events arrive
    this.dragVx *= Math.exp(-9 * dt);

    if (this.isWalking) {
      this.walkPhase += dt * 9.2;
    } else {
      this.walkPhase *= Math.exp(-8 * dt);
    }
  }

  _draw() {
    const gl = this.gl;
    const tex = this.textures.get(this.currentMood) || this.textures.get("idle");
    if (!tex) return;

    const t = this._t;
    const mood = this.currentMood;
    const isSleep = mood === "sleep";
    const isWorking = mood === "working";
    const isThinking = mood === "thinking";
    const isReading = mood === "reading";
    const isError = mood === "error";
    const isHappy = mood === "happy";
    const isHanging = this.isDragging || this.isAirborne || mood === "drag";

    // Natural organic layered rhythm (non-repetitive)
    const breathe = Math.sin(t * (isSleep ? 1.45 : 2.15));
    const microWave = Math.sin(t * 1.37) * 0.6 + Math.sin(t * 2.23 + 1.1) * 0.4;
    const breeze = Math.sin(t * 2.4) * 0.65 + Math.sin(t * 4.1 + 0.7) * 0.35;

    // Head look & tilt (disabled during deep sleep)
    const lookGain = isSleep ? 0.0 : isWorking ? 0.35 : 1.0;
    const headRot =
      this.lookX * 0.062 * lookGain +
      microWave * (isThinking ? 0.042 : isHappy ? 0.055 : isSleep ? 0.015 : 0.022) +
      (isWorking ? Math.sin(t * 7.5) * 0.012 : 0) +
      (isError ? Math.sin(t * 15.0) * 0.018 : 0);

    const headShiftX = this.lookX * 0.013 * lookGain;
    const headShiftY = -this.lookY * 0.008 * lookGain + (isWorking ? Math.sin(t * 9.2) * 0.003 : 0);

    // One-shot celebratory hop (2 crisp hops then stops!)
    let hopY = 0;
    if (this.hopTime < 0.95) {
      const p1 = this.hopTime < 0.46 ? Math.sin((this.hopTime / 0.46) * Math.PI) : 0;
      const p2 = this.hopTime >= 0.46 && this.hopTime < 0.88 ? Math.sin(((this.hopTime - 0.46) / 0.42) * Math.PI) * 0.55 : 0;
      hopY = -(p1 + p2) * 0.055 * this.hopStrength;
    }

    // One-shot tactile headpat nod (not jelly stretch!)
    const boopNod = this.boopTime < 0.65
      ? Math.exp(-this.boopTime * 6.5) * Math.sin(this.boopTime * 19.0) * 0.06 * this.boopStrength
      : 0;

    // One-shot soft landing cushion
    const landDip = this.landTime < 0.5
      ? Math.exp(-this.landTime * 8.5) * Math.sin(this.landTime * 16.0) * 0.032 * this.landStrength
      : 0;

    // Walking step cadence (crisp alternating foot lift + slight forward lean, NO slime stretch)
    const walkStepLift = this.isWalking ? -Math.abs(Math.sin(this.walkPhase)) * 0.024 : 0;
    const walkSway = this.isWalking ? Math.sin(this.walkPhase) * 0.038 : 0;
    const walkLean = this.isWalking ? 0.022 * (this.facing >= 0 ? 1 : -1) : 0;

    const vCount = (COLS + 1) * (ROWS + 1);
    const cosH = Math.cos(headRot + boopNod);
    const sinH = Math.sin(headRot + boopNod);

    // Neck pivot in UV space
    const neckX = 0.5;
    const neckY = 0.54;
    // Collar scruff pivot for dangling
    const scruffY = 0.21;

    for (let i = 0; i < vCount; i++) {
      const u = this.baseU[i];
      const v = this.baseV[i];
      let x = u;
      let y = v;

      if (isHanging) {
        // Rigid collar-scruff pendulum rotation (keeps legs & boots crisp, zero rubber distortion!)
        const rx = u - 0.5;
        const ry = v - scruffY;
        const ang = this.pendulumAngle + Math.sin(t * 4.2) * 0.028;
        const cP = Math.cos(ang);
        const sP = Math.sin(ang);
        x = 0.5 + rx * cP - ry * sP;
        y = scruffY + rx * sP + ry * cP - 0.025;
        // Subtle secondary lag ONLY on outer flowing hair waves
        const sideDist = Math.abs(u - 0.5);
        const hairEdge = smoothstep(0.18, 0.34, sideDist) * smoothstep(0.28, 0.48, v) * smoothstep(0.82, 0.64, v);
        if (hairEdge > 0.001) {
          x += Math.sin(ang) * 0.045 * hairEdge;
        }
      } else {
        // Standing / sitting biomechanical rigging (boots locked to floor!)
        const feetAnchor = smoothstep(0.92, 0.74, v);
        const headZone = smoothstep(0.61, 0.42, v);
        const earAhogeZone = smoothstep(0.30, 0.08, v);
        const sideDist = Math.abs(u - 0.5);
        const hairWingZone =
          smoothstep(0.14, 0.30, sideDist) *
          smoothstep(0.24, 0.44, v) *
          smoothstep(0.86, 0.66, v);
        const torsoZone = smoothstep(0.76, 0.60, v) * smoothstep(0.46, 0.56, v);

        // 1. Rotate head cleanly around neck pivot (face never squashes!)
        if (headZone > 0.001) {
          const rx = x - neckX;
          const ry = y - neckY;
          const nx = neckX + rx * cosH - ry * sinH + headShiftX;
          const ny = neckY + rx * sinH + ry * cosH + headShiftY;
          x += (nx - x) * headZone;
          y += (ny - y) * headZone;
        }

        // 2. Subtle chest breathing (ONLY torso + gentle head ride, ZERO leg stretching)
        if (!isWorking) {
          const chestLift = breathe * (isSleep ? 0.0055 : 0.0038);
          y -= chestLift * (torsoZone * 0.8 + headZone * 0.45);
          // Tiny rib expansion horizontally
          x += (u - 0.5) * breathe * 0.005 * torsoZone;
        } else {
          // Sitting on cushion typing: keep cushion/feet (v > 0.74) rock solid!
          const upperFocus = smoothstep(0.74, 0.48, v);
          const typeTap = Math.sin(t * 18.0) * 0.0022 * torsoZone;
          y += typeTap - breathe * 0.003 * upperFocus;
          x += Math.sin(t * 9.0) * 0.003 * upperFocus;
        }

        // 3. Secondary motion on flowing wavy hair tips & cat tail (delayed wave!)
        if (hairWingZone > 0.001) {
          const phase = v * 6.5 + (u < 0.5 ? 0 : 1.4);
          const hairSway = (Math.sin(t * 2.6 - phase) * 0.009 + breeze * 0.005) * hairWingZone;
          const walkTrail = this.isWalking ? -0.022 * this.facing * hairWingZone : 0;
          x += hairSway + walkTrail;
          y += Math.cos(t * 2.6 - phase) * 0.0035 * hairWingZone;
        }

        // 4. Cat ears & ahoge spring follow-through
        if (earAhogeZone > 0.001) {
          x += Math.sin(t * 3.1 - 0.8) * 0.006 * earAhogeZone;
        }

        // 5. Walking step sway & forward lean
        if (this.isWalking) {
          const pivotY = 0.94;
          const ry = y - pivotY;
          const rx = x - 0.5;
          const cW = Math.cos(walkSway);
          const sW = Math.sin(walkSway);
          x = 0.5 + rx * cW - ry * sW + walkLean * feetAnchor;
          y = pivotY + rx * sW + ry * cW + walkStepLift;
        }

        // 6. One-shot hop or soft landing cushion
        y += hopY + landDip * feetAnchor;

        // 7. Sleep cozy slight drowsy lean
        if (isSleep) {
          x += -0.012 * headZone;
          y += 0.012 * headZone;
        }
      }

      // Apply smooth horizontal turn around center x = 0.5
      const flippedX = 0.5 + (x - 0.5) * this.facing;

      // Convert UV [0..1] to WebGL NDC [-1..1]
      this.posData[i * 2] = flippedX * 2.0 - 1.0;
      this.posData[i * 2 + 1] = 1.0 - y * 2.0;
    }

    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT);

    gl.useProgram(this.prog);
    gl.uniform1f(this.uDim, isSleep ? 0.94 : 1.0);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(this.uTex, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.posBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.posData, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(this.aPos);
    gl.vertexAttribPointer(this.aPos, 2, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.uvBuf);
    gl.enableVertexAttribArray(this.aUv);
    gl.vertexAttribPointer(this.aUv, 2, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.idxBuf);
    gl.drawElements(gl.TRIANGLES, this.indexCount, gl.UNSIGNED_SHORT, 0);
  }
}
