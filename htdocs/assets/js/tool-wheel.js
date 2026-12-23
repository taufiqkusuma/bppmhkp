/**
 * ToolWheel (360-degree Orbital App Launcher - Vanilla JS Canvas 2D)
 * Renders all internal applications evenly spaced around a complete circular track
 * centered on the official KKP hub emblem, with zero edge clipping, smooth automatic
 * rotation, traveling comet signal, and direct 1-click launch on any disc.
 */

class ToolWheel {
  constructor(container, options = {}) {
    if (!container) {
      throw new Error("ToolWheel container element is required.");
    }
    this.container = container;
    this.items = Array.isArray(options.items) ? options.items : [];
    this.interval = options.interval ?? 2.4;
    this.autoplay = options.autoplay ?? true;
    this.pauseOnHover = options.pauseOnHover ?? true;
    this.onActiveChange = typeof options.onActiveChange === "function" ? options.onActiveChange : null;
    this.onItemClick = typeof options.onItemClick === "function" ? options.onItemClick : null;

    this.colors = {
      background: "#F8FAFC",
      surface: "#FFFFFF",
      color: "#0B2C5F",
      mutedColor: "#475569",
      accent: "#0B2C5F",
      signal: "#D97706",
      lineColor: "#CBD5E1",
      ...(options.colors || {}),
    };

    this.monoFont = options.monoFont || '"JetBrains Mono", ui-monospace, monospace';
    this.uiFont = '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';

    // Design box sized so full 360-degree orbit + labels never clip on any edge
    this.BOX_W = 580;
    this.BOX_H = 500;
    this.CX = 290;
    this.CY = 230;
    this.RING_R = 156;
    this.HUB_R = 46;
    this.HALO_R = 54;
    this.FOCUS_CY = this.CY + this.RING_R; // 386
    this.FOCUS_HALO_R = 44;
    this.DISC_R = 26;
    this.BIG = 1.44;
    this.ICON = 23;

    this.ROT_DUR = 0.68;
    this.COMET_LEN = 26;
    this.CHARS = "{}[]()<>/*@%&#:;+=01";
    this.TRACKS = [
      [155, 50, 0.32, "000000000000001111111110111111111100000011111111111110010000000000"],
      [-148, 52, 0.24, "000000000000011111111111111110100011111111111111111111110000000000"],
      [58, 53, 0.28, "000000001000111111011011111111111111101111111011001110000000000000"],
      [12, 51, 0.22, "000000000000010110011110000001111111111111111111110000000000000000"],
      [-105, 49, 0.25, "000000000000000000000100010111111111111110001111111111101111110000"],
      [-55, 51, 0.26, "000000000000000000000001111111111111111111111111001111111111000000"],
    ];

    // Load official KKP logo for the central hub
    this.hubImage = null;
    if (options.hubImageSrc && typeof Image !== "undefined") {
      const img = new Image();
      img.onload = () => {
        this.hubImage = img;
      };
      img.src = options.hubImageSrc;
    }

    this.size = { w: 0, h: 0 };
    this.hoveredIndex = null;
    this.focusRing = false;
    this.matchedIndices = null;
    this.rafId = 0;

    const start = this.mod(options.defaultActive ?? 0, Math.max(1, this.items.length));
    this.live = {
      T: 0,
      last: -1,
      rot0: start,
      rot1: start,
      animStart: -1,
      animDur: this.ROT_DUR,
      nextStepAt: 1.6, // Start first auto-rotation smoothly after 1.6s
      manualEnd: -10,
      shown: start,
      hoveringDisc: false,
      onscreen: true,
      reduced: false,
    };

    this.compilePaths();
    this.buildDom();
    this.bindEvents();
    this.startLoop();
  }

  mod(a, n) {
    return ((a % n) + n) % n;
  }

  clamp01(v) {
    return v < 0 ? 0 : v > 1 ? 1 : v;
  }

  easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  compilePaths() {
    if (typeof Path2D === "undefined") {
      this.paths = [];
      return;
    }
    this.paths = this.items.map((item) => (item.path ? new Path2D(item.path) : null));
  }

  setMatchedIndices(indicesSet) {
    this.matchedIndices = indicesSet;
  }

  setColors(nextColors) {
    this.colors = { ...this.colors, ...nextColors };
  }

  buildDom() {
    this.container.innerHTML = "";
    this.container.tabIndex = 0;
    this.container.setAttribute("role", "group");
    this.container.setAttribute("aria-roledescription", "tool wheel");
    this.container.setAttribute("aria-label", "Roda Aplikasi Internal SPPMHKP Kupang");

    this.canvas = document.createElement("canvas");
    this.canvas.setAttribute("aria-hidden", "true");
    this.canvas.style.cssText =
      "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;display:block;";

    this.liveRegion = document.createElement("div");
    this.liveRegion.setAttribute("aria-live", "polite");
    this.liveRegion.className = "sr-only";

    this.container.appendChild(this.canvas);
    this.container.appendChild(this.liveRegion);
  }

  rotAt(T) {
    const L = this.live;
    if (L.animStart < 0 || T >= L.animStart + L.animDur) return L.rot1;
    if (T <= L.animStart) return L.rot0;
    const p = this.easeInOutCubic(this.clamp01((T - L.animStart) / L.animDur));
    return L.rot0 + (L.rot1 - L.rot0) * p;
  }

  goTo(target) {
    const count = Math.max(1, this.items.length);
    const L = this.live;
    const cur = L.rot1;
    let delta = this.mod(target - this.mod(cur, count), count);
    if (delta > count / 2) delta -= count;
    if (delta === 0) return;

    const now = L.T;
    const from = this.rotAt(now);
    L.rot0 = from;
    L.rot1 = cur + delta;
    L.animStart = now;
    L.animDur = L.reduced ? 0.0001 : this.ROT_DUR * Math.min(1.8, Math.sqrt(Math.abs(L.rot1 - from)));
    L.manualEnd = now + L.animDur;
  }

  step(dir) {
    const L = this.live;
    const from = this.rotAt(L.T);
    L.rot0 = from;
    L.rot1 = L.rot1 + dir;
    L.animStart = L.T;
    L.animDur = L.reduced ? 0.0001 : this.ROT_DUR;
    L.manualEnd = L.T + L.animDur;
  }

  layout(w, h) {
    const k = Math.min(w / this.BOX_W, h / this.BOX_H);
    return {
      k,
      ox: (w - this.BOX_W * k) / 2,
      oy: (h - this.BOX_H * k) / 2,
    };
  }

  // Compute exact 360-degree positions for all n items
  placeItems(T) {
    const n = Math.max(1, this.items.length);
    const rot = this.rotAt(T);
    const stepRad = (Math.PI * 2) / n;
    const out = [];

    for (let i = 0; i < n; i++) {
      // i == rot sits at bottom focus slot (90 deg = PI / 2)
      const diff = i - rot;
      const angle = Math.PI / 2 + diff * stepRad;
      // Smooth proximity boost when item nears the 90-deg bottom slot
      const cosDist = Math.sin(angle); // 1.0 at bottom (PI/2), -1.0 at top (-PI/2)
      const focusWeight = Math.pow(Math.max(0, (cosDist - 0.55) / 0.45), 1.6);
      const scale = 1 + (this.BIG - 1) * focusWeight;

      out.push({
        index: i,
        x: this.CX + this.RING_R * Math.cos(angle),
        y: this.CY + this.RING_R * Math.sin(angle),
        s: scale,
        focusWeight,
      });
    }

    // Draw smaller items first, focused bottom item on top
    out.sort((a, b) => a.s - b.s);
    return out;
  }

  hit(clientX, clientY) {
    const rc = this.container.getBoundingClientRect();
    const { k, ox, oy } = this.layout(rc.width, rc.height);
    if (k <= 0) return null;
    const px = (clientX - rc.left - ox) / k;
    const py = (clientY - rc.top - oy) / k;

    let best = null;
    for (const it of this.placeItems(this.live.T)) {
      if (Math.hypot(px - it.x, py - it.y) <= this.DISC_R * it.s + 6) {
        best = it.index;
      }
    }
    return best;
  }

  bindEvents() {
    const L = this.live;

    this.resizeObserver = new ResizeObserver(() => {
      this.size = {
        w: this.container.clientWidth,
        h: this.container.clientHeight,
      };
    });
    this.resizeObserver.observe(this.container);
    this.size = {
      w: this.container.clientWidth,
      h: this.container.clientHeight,
    };

    const mq = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
    L.reduced = !!mq?.matches;
    mq?.addEventListener?.("change", () => {
      L.reduced = !!mq.matches;
    });

    if ("IntersectionObserver" in window) {
      this.io = new IntersectionObserver((entries) => {
        L.onscreen = entries[entries.length - 1].isIntersecting;
      });
      this.io.observe(this.container);
    }

    this.container.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight" || e.key === "ArrowDown") {
        e.preventDefault();
        this.step(1);
      } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
        e.preventDefault();
        this.step(-1);
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        const n = Math.max(1, this.items.length);
        this.onItemClick?.(this.mod(this.live.shown, n));
      }
    });

    this.container.addEventListener("focus", () => {
      this.focusRing = this.container.matches(":focus-visible");
    });

    this.container.addEventListener("blur", () => {
      this.focusRing = false;
    });

    this.container.addEventListener("pointerleave", () => {
      this.hoveredIndex = null;
      L.hoveringDisc = false;
      this.container.style.cursor = "default";
    });

    this.container.addEventListener("pointermove", (e) => {
      const hitIdx = this.hit(e.clientX, e.clientY);
      this.hoveredIndex = hitIdx;
      L.hoveringDisc = hitIdx !== null;
      this.container.style.cursor = hitIdx !== null ? "pointer" : "default";
    });

    // Clicking ANY app disc immediately launches that system!
    this.container.addEventListener("click", (e) => {
      const idx = this.hit(e.clientX, e.clientY);
      if (idx === null) return;
      this.goTo(idx);
      this.onItemClick?.(idx);
    });
  }

  commitActive(T) {
    const L = this.live;
    const n = Math.max(1, this.items.length);
    const rot = this.rotAt(T);
    const activeIdx = this.mod(Math.round(rot), n);
    if (activeIdx !== L.shown) {
      L.shown = activeIdx;
      this.onActiveChange?.(activeIdx);
      if (this.liveRegion && this.items[activeIdx]) {
        this.liveRegion.textContent = `${this.items[activeIdx].label}, ${activeIdx + 1} dari ${n}`;
      }
    }
  }

  draw(T) {
    if (!this.size.w || !this.size.h) return;
    const ctx = this.canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const targetW = Math.round(this.size.w * dpr);
    const targetH = Math.round(this.size.h * dpr);
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }

    const { k, ox, oy } = this.layout(this.size.w, this.size.h);
    const C = this.colors;
    const X = (x) => ox + x * k;
    const Y = (y) => oy + y * k;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, this.size.w, this.size.h);

    // 1. Full circular orbital track
    ctx.strokeStyle = C.lineColor;
    ctx.lineWidth = Math.max(1, 1.3 * k);
    ctx.beginPath();
    ctx.arc(X(this.CX), Y(this.CY), this.RING_R * k, 0, Math.PI * 2);
    ctx.stroke();

    // 2. Connector between hub halo and bottom focus halo
    ctx.beginPath();
    ctx.moveTo(X(this.CX), Y(this.CY + this.HALO_R));
    ctx.lineTo(X(this.CX), Y(this.FOCUS_CY - this.FOCUS_HALO_R));
    ctx.stroke();

    // 3. Halo rings around hub and bottom focus slot
    const drawHalo = (cy, r) => {
      ctx.beginPath();
      ctx.arc(X(this.CX), Y(cy), r * k, 0, Math.PI * 2);
      ctx.fillStyle = C.background;
      ctx.fill();
      ctx.strokeStyle = C.lineColor;
      ctx.lineWidth = Math.max(1, 1.2 * k);
      ctx.stroke();
    };
    drawHalo(this.CY, this.HALO_R);
    drawHalo(this.FOCUS_CY, this.FOCUS_HALO_R);

    // 4. Traveling comet signal & mono code glyphs around hub & focus slot
    if (!this.live.reduced) {
      const cycle = this.mod(T, this.interval);
      const cf = (cycle / this.interval) * 66;
      const fi = Math.floor(cf);
      ctx.fillStyle = C.signal;
      ctx.font = `500 ${Math.max(8, 10 * k)}px ${this.monoFont}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const stepNo = Math.floor(T / this.interval);

      this.TRACKS.forEach(([ang, r0, dr, mask], ti) => {
        if (mask[fi] !== "1") return;
        const rr = r0 + dr * cf;
        const a = (ang * Math.PI) / 180;
        const h =
          Math.imul(ti + 1, 73856093) ^
          Math.imul(Math.floor(cf / 3) + 1 + stepNo * 31, 19349663);
        const ch = this.CHARS[(h >>> 0) % this.CHARS.length];
        ctx.fillText(
          ch,
          X(this.CX + rr * Math.cos(a)),
          Y(this.FOCUS_CY + rr * Math.sin(a))
        );
      });

      const LOOP_HUB = 2 * Math.PI * this.HALO_R;
      const LOOP_FOCUS = 2 * Math.PI * this.FOCUS_HALO_R;
      const SEG = this.FOCUS_CY - this.FOCUS_HALO_R - (this.CY + this.HALO_R);
      const TOTAL = LOOP_HUB + LOOP_FOCUS + 2 * SEG;
      const at = (s) => {
        s = this.mod(s, TOTAL);
        if (s < LOOP_HUB) {
          const th = Math.PI / 2 - s / this.HALO_R;
          return [this.CX + this.HALO_R * Math.cos(th), this.CY + this.HALO_R * Math.sin(th)];
        }
        s -= LOOP_HUB;
        if (s < SEG) return [this.CX, this.CY + this.HALO_R + s];
        s -= SEG;
        if (s < LOOP_FOCUS) {
          const th = -Math.PI / 2 + s / this.FOCUS_HALO_R;
          return [
            this.CX + this.FOCUS_HALO_R * Math.cos(th),
            this.FOCUS_CY + this.FOCUS_HALO_R * Math.sin(th),
          ];
        }
        s -= LOOP_FOCUS;
        return [this.CX, this.FOCUS_CY - this.FOCUS_HALO_R - s];
      };

      const head = (cycle / this.interval) * TOTAL + 3;
      ctx.strokeStyle = C.signal;
      ctx.lineWidth = Math.max(1.2, 1.8 * k);
      ctx.lineCap = "round";
      const steps = 12;
      for (let i = 0; i < steps; i++) {
        const s0 = head - this.COMET_LEN + (this.COMET_LEN * i) / steps;
        const s1 = head - this.COMET_LEN + (this.COMET_LEN * (i + 1)) / steps;
        const u = (i + 0.5) / steps;
        ctx.globalAlpha = 0.92 * Math.min(1, Math.sin(Math.PI * Math.min(1, u * 1.15)) * 1.6);
        const [ax, ay] = at(s0);
        const [bx, by] = at((s0 + s1) / 2);
        const [cx2, cy2] = at(s1);
        ctx.beginPath();
        ctx.moveTo(X(ax), Y(ay));
        ctx.quadraticCurveTo(
          X(2 * bx - (ax + cx2) / 2),
          Y(2 * by - (ay + cy2) / 2),
          X(cx2),
          Y(cy2)
        );
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    const drawDisc = (x, y, r, isHighlighted = false) => {
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = C.surface;
      ctx.shadowColor = "rgba(11, 44, 95, 0.10)";
      ctx.shadowBlur = 12 * k * dpr;
      ctx.shadowOffsetY = 4 * k * dpr;
      ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.lineWidth = Math.max(1.2, (isHighlighted ? 2.2 : 1.2) * k);
      ctx.strokeStyle = isHighlighted ? C.signal : C.lineColor;
      ctx.stroke();
      ctx.restore();
    };

    // 5. Center Hub Disc + Official KKP Logo
    drawDisc(X(this.CX), Y(this.CY), this.HUB_R * k, false);
    if (this.hubImage) {
      const imgSize = 62 * k;
      ctx.save();
      ctx.beginPath();
      ctx.arc(X(this.CX), Y(this.CY), (this.HUB_R - 4) * k, 0, Math.PI * 2);
      ctx.clip();
      // Crisp white backing inside hub so KKP emblem stays clear in dark mode
      ctx.fillStyle = "#FFFFFF";
      ctx.fill();
      const aspect = this.hubImage.width / this.hubImage.height;
      const drawW = imgSize;
      const drawH = imgSize / aspect;
      ctx.drawImage(
        this.hubImage,
        X(this.CX) - drawW / 2,
        Y(this.CY) - drawH / 2,
        drawW,
        drawH
      );
      ctx.restore();
    }

    // 6. All 6 Orbital App Discs + Clean Labels
    for (const it of this.placeItems(T)) {
      const item = this.items[it.index];
      const x = X(it.x);
      const y = Y(it.y);
      const r = this.DISC_R * it.s * k;

      const isMatched = !this.matchedIndices || this.matchedIndices.has(it.index);
      const isFocused = it.focusWeight > 0.45;
      const isHovered = this.hoveredIndex === it.index;
      const isHighlighted = isFocused || isHovered;

      ctx.save();
      if (!isMatched && !isHighlighted) {
        ctx.globalAlpha = 0.35;
      }

      drawDisc(x, y, r, isHighlighted);

      // App SVG icon
      const p = this.paths[it.index];
      const sz = this.ICON * it.s * k;
      ctx.save();
      ctx.translate(x - sz / 2, y - sz / 2);
      ctx.scale(sz / 24, sz / 24);
      ctx.fillStyle = isHighlighted ? C.signal : C.color;
      if (p) {
        ctx.fill(p, "evenodd");
      } else {
        ctx.beginPath();
        ctx.arc(12, 12, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Label under every disc (compact short label on orbit, full name when focused)
      if (item) {
        const labelText = isFocused ? item.label : item.shortLabel || item.label;
        const fontSize = isFocused ? Math.max(12, 14 * k) : Math.max(10, 11 * k);
        ctx.font = `${isHighlighted ? "700" : "600"} ${fontSize}px ${this.uiFont}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";

        const labelY = y + r + (isFocused ? 12 * k : 7 * k);
        const textWidth = ctx.measureText(labelText).width;
        const padX = 8 * k;
        const pillH = fontSize + 6 * k;

        // Subtle pill backing so labels never clash with ring line
        ctx.fillStyle = isHighlighted ? C.surface : C.background;
        const px = x - textWidth / 2 - padX;
        const py = labelY - 2 * k;
        const pw = textWidth + padX * 2;
        ctx.beginPath();
        if (typeof ctx.roundRect === "function") {
          ctx.roundRect(px, py, pw, pillH, 6 * k);
        } else {
          ctx.rect(px, py, pw, pillH);
        }
        ctx.fill();
        if (isHighlighted) {
          ctx.strokeStyle = C.signal;
          ctx.lineWidth = Math.max(1, 1 * k);
          ctx.stroke();
        }

        ctx.fillStyle = isHighlighted ? C.color : C.mutedColor;
        ctx.fillText(labelText, x, labelY + 1 * k);
      }

      ctx.restore();
    }

    if (this.focusRing) {
      ctx.beginPath();
      ctx.arc(X(this.CX), Y(this.FOCUS_CY), (this.FOCUS_HALO_R + 4) * k, 0, Math.PI * 2);
      ctx.strokeStyle = C.signal;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  startLoop() {
    const tick = () => {
      this.rafId = requestAnimationFrame(tick);
      const now = performance.now() / 1000;
      const visible = document.visibilityState !== "hidden";
      const L = this.live;
      if (L.last < 0) L.last = now;
      const dt = Math.min(0.1, Math.max(0, now - L.last));
      L.last = now;
      if (!visible || !L.onscreen) return;

      L.T += dt;
      const T = L.T;
      // Pause only while cursor directly hovers an icon disc, or reduced-motion, or manually paused
      const held = (this.pauseOnHover && L.hoveringDisc) || L.reduced || !this.autoplay;
      while (T >= L.nextStepAt) {
        const at = L.nextStepAt;
        L.nextStepAt += this.interval;
        const settled = L.animStart < 0 || T >= L.animStart + L.animDur;
        if (held || !settled || T - L.manualEnd < 0.8) continue;
        L.rot0 = L.rot1;
        L.rot1 = L.rot1 + 1;
        L.animStart = T;
        L.animDur = this.ROT_DUR;
      }
      this.commitActive(T);
      this.draw(T);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  destroy() {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.resizeObserver?.disconnect();
    this.io?.disconnect();
  }
}

window.ToolWheel = ToolWheel;
