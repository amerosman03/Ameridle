// Lambert azimuthal equal-area, with separate centers and scales for the insets.
function project([lon, lat], [cx, cy]) {
  const r = Math.PI / 180,
    a = (lon - cx) * r,
    b = lat * r,
    c = cy * r;
  const k = Math.sqrt(
    2 /
      (1 + Math.sin(c) * Math.sin(b) + Math.cos(c) * Math.cos(b) * Math.cos(a)),
  );
  return [
    k * Math.cos(b) * Math.sin(a),
    k * (Math.sin(c) * Math.cos(b) * Math.cos(a) - Math.cos(c) * Math.sin(b)),
  ];
}
function bounds(points) {
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  for (const [x, y] of points) {
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  return [left, top, right - left, bottom - top];
}
function fit([l, t, w, h], [x, y, width, height]) {
  const scale = Math.min(width / w, height / h);
  return [
    x + width / 2 - scale * (l + w / 2),
    y + height / 2 - scale * (t + h / 2),
    scale,
  ];
}
export function createMap(svg, data) {
  const shapes = {},
    paths = {},
    projections = {};
  const layer = svg.querySelector("g"),
    pins = svg.querySelector("#pins");
  for (const [region, center, box] of [
    ["US", [-96, 38], [55, 21, 786, 466]],
    ["AK", [-153, 63], [12, 357, 184, 137]],
    ["HI", [-157, 20], [192, 424, 112, 69]],
  ]) {
    const group = data.features.filter(
      ({ properties: { code: c } }) =>
        region === ("AK HI".split(" ").includes(c) ? c : "US"),
    );
    const points = [];
    const convert = (p) => project(p, center);
    for (const f of group) {
      const code = f.properties.code,
        g = f.geometry;
      shapes[code] = (
        g.type === "Polygon" ? g.coordinates : g.coordinates.flat()
      )
        .map((ring) =>
          ring
            .filter((p) => region !== "HI" || p[0] > -161)
            .map((p) => {
              const q = convert(p);
              points.push(q);
              return q;
            }),
        )
        .filter((r) => r.length > 2);
    }
    const [x, y, s] = fit(bounds(points), box);
    const transform = ([u, v]) => [x + u * s, y + v * s];
    for (const {
      properties: { code },
    } of group) {
      projections[code] = (p) => transform(convert(p));
      const rings = shapes[code].map((r) => r.map(transform));
      shapes[code] = bounds(rings.flat());
      let path = document.createElementNS(svg.namespaceURI, "path");
      path.setAttribute(
        "d",
        rings
          .map(
            (r) =>
              "M" +
              r.map((p) => p.map((n) => n.toFixed(2)).join(",")).join("L") +
              "Z",
          )
          .join(""),
      );
      layer.insertBefore(path, pins);
      paths[code] = path;
    }
  }
  let focus,
    home = [0, 0, 1],
    view = home,
    animation;
  function move(v) {
    view = v;
    layer.setAttribute(
      "transform",
      "translate(" + v[0] + " " + v[1] + ") scale(" + v[2] + ")",
    );
    for (const p of pins.children)
      p.setAttribute(
        "transform",
        p.dataset.pos +
          " scale(" +
          Math.max(1, 600 / svg.clientWidth) / v[2] +
          ")",
      );
  }
  function reset(smooth = true) {
    cancelAnimationFrame(animation);
    if (!smooth || matchMedia("(prefers-reduced-motion: reduce)").matches)
      return move(home);
    const start = performance.now(),
      from = view;
    function frame(now) {
      const t = Math.min(1, Math.max(0, (now - start) / 700)),
        ease = t * t * (3 - 2 * t);
      move(home.map((x, i) => from[i] + (x - from[i]) * ease));
      if (t < 1) animation = requestAnimationFrame(frame);
    }
    animation = requestAnimationFrame(frame);
  }
  function centered(code) {
    if (!code) return [0, 0, 1];
    // On tall phone screens the SVG has extra space above and below its viewBox.
    const ratio = svg.clientHeight / svg.clientWidth;
    const extra = Math.min(120, Math.max(0, (900 * ratio - 510) / 2 - 96));
    return fit(shapes[code], [80, 88 - extra, 740, 380 + 2 * extra]);
  }
  function render(colors, code, markers, animate) {
    for (const [c, path] of Object.entries(paths)) {
      path.style.fill = code === c ? "var(--land)" : (colors[c] ?? "");
      path.style.opacity = code && c !== code ? 0 : 1;
    }
    pins.innerHTML = markers
      .map(({ p, color, correct, name }) => {
        const [x, y] = projections[code](p.slice(1, 3));
        return (
          '<g data-pos="translate(' +
          x +
          " " +
          y +
          ')"><path fill="' +
          color +
          '" stroke="white" stroke-width="2" d="M0 0Q-13 -14 -13 -22a13 13 0 1 1 26 0Q13 -14 0 0"/><circle cy="-22" r="4.5" fill="white"/>' +
          (correct
            ? '<text y="-44" text-anchor="middle">' + name + "</text>"
            : "") +
          "</g>"
        );
      })
      .join("");
    move(view);
    if (focus !== code || !animate) {
      focus = code;
      home = centered(code);
      reset(animate);
    } else if (markers.length) {
      const last = pins.lastElementChild.getBoundingClientRect(),
        box = svg.getBoundingClientRect();
      if (
        last.left < box.left ||
        last.right > box.right ||
        last.top < box.top ||
        last.bottom > box.bottom
      )
        reset();
    }
  }
  const touches = new Map();
  function point(e) {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      svg.getScreenCTM().inverse(),
    );
    return [p.x, p.y];
  }
  function zoom(a, b, factor) {
    cancelAnimationFrame(animation);
    const k = Math.max(0.75, Math.min(home[2] * 40, view[2] * factor));
    move([
      b[0] + ((view[0] - a[0]) * k) / view[2],
      b[1] + ((view[1] - a[1]) * k) / view[2],
      k,
    ]);
  }
  function gesture() {
    const [a, b = a] = touches.values();
    return [
      [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
      Math.hypot(a[0] - b[0], a[1] - b[1]) || 1,
    ];
  }
  svg.onpointerdown = (e) => {
    svg.setPointerCapture(e.pointerId);
    touches.set(e.pointerId, point(e));
  };
  svg.onlostpointercapture = (e) => touches.delete(e.pointerId);
  svg.onpointermove = (e) => {
    if (!touches.has(e.pointerId)) return;
    const [a, d] = gesture();
    touches.set(e.pointerId, point(e));
    const [b, r] = gesture();
    zoom(a, b, r / d);
  };
  svg.onwheel = (e) => {
    e.preventDefault();
    zoom(point(e), point(e), Math.exp(-e.deltaY * 0.002));
  };
  for (const [id, k] of [
    ["plus", 1.4],
    ["minus", 1 / 1.4],
  ])
    document.getElementById(id).onclick = () => zoom([450, 255], [450, 255], k);
  document.getElementById("reset").onclick = () => reset();
  new ResizeObserver(() => {
    const atHome = view.every((x, i) => Math.abs(x - home[i]) < 0.001);
    home = centered(focus);
    move(atHome ? home : view);
  }).observe(svg);
  return render;
}
