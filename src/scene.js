import { terrain } from './maps.js';

const INITIAL_ANGLE = 0.65;
const TREE_SPOTS = [[0.8, 1], [0.78, 7.8], [1.45, 8.85], [3.3, 0.7], [8.8, 0.7],
  [11.65, 1.3], [13.12, 2.4], [13.05, 7.85], [12.05, 9.2], [7.4, 9.1]];

const noise = (seed, salt) => {
  const value = Math.sin(seed * 127.1 + salt * 311.7) * 43758.5453;
  return value - Math.floor(value);
};

export class PondScene {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.angle = INITIAL_ANGLE;
    this.zoom = 1;
    this.top = false;
    this.hover = null;
  }

  setup(map) {
    const { canvas, ctx } = this;
    const { width, height } = canvas.getBoundingClientRect();
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const pixelsWide = Math.max(1, Math.round(width * ratio));
    const pixelsHigh = Math.max(1, Math.round(height * ratio));
    if (canvas.width !== pixelsWide || canvas.height !== pixelsHigh) {
      canvas.width = pixelsWide;
      canvas.height = pixelsHigh;
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const angle = this.top ? 0 : this.angle;
    const tilt = this.top ? 1 : .55;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const horizontal = map.width * Math.abs(c) + map.height * Math.abs(s);
    const vertical = (map.width * Math.abs(s) + map.height * Math.abs(c)) * tilt;
    const scale = Math.min((width - 42) / (horizontal + 1), (height - 51) / (vertical + .9)) * this.zoom;
    this.projection = {
      c, s, tilt, scale: Math.max(1, scale), lx: width * .5, ly: height * .51,
      rise: Math.sqrt(1 - tilt * tilt), mx: map.width / 2, mz: map.height / 2,
    };
  }

  point(x, z, y = 0) {
    const { c, s, tilt, scale, lx, ly, mx, mz, rise } = this.projection;
    const u = x - mx;
    const v = z - mz;
    return [lx + (c * u - s * v) * scale, ly + ((s * u + c * v) * tilt - y * rise) * scale];
  }

  hit(x, y, map) {
    if (!this.projection) return null;
    const { c, s, tilt, scale, lx, ly, mx, mz } = this.projection;
    const u = (x - lx) / scale;
    const v = (y - ly) / (scale * tilt);
    const col = Math.floor(mx + c * u + s * v);
    const row = Math.floor(mz - s * u + c * v);
    return col >= 0 && col < map.width && row >= 0 && row < map.height ? row * map.width + col : null;
  }

  polygon(points, fill, stroke) {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (const point of points.slice(1)) ctx.lineTo(...point);
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.stroke();
    }
  }

  ground(x, z, inset = 0, fill, stroke) {
    this.polygon([
      this.point(x + inset, z + inset), this.point(x + 1 - inset, z + inset),
      this.point(x + 1 - inset, z + 1 - inset), this.point(x + inset, z + 1 - inset),
    ], fill, stroke);
  }

  ellipse(x, y, rx, ry, fill, angle = 0) {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
  }

  island(map) {
    const { width: w, height: h } = map;
    const { c, s, scale } = this.projection;
    const outline = [[0, 0], [w, 0], [w, h], [0, h]];
    const ctx = this.ctx;
    ctx.save();
    ctx.shadowColor = '#294d3760';
    ctx.shadowBlur = scale * .7;
    ctx.shadowOffsetY = scale * .22;
    this.polygon(outline.map(([x, z]) => this.point(x, z, -.65)), '#758655');
    ctx.restore();
    const visible = [c < 0, s > 0, c > 0, s < 0];
    for (let i = 0; i < 4; i++) {
      if (!visible[i]) continue;
      const [ax, az] = outline[i];
      const [bx, bz] = outline[(i + 1) % 4];
      for (const [hi, lo, color] of [[-.36, -.77, '#ac8c64'], [0, -.36, '#809652']]) {
        this.polygon([this.point(ax, az, hi), this.point(bx, bz, hi),
          this.point(bx, bz, lo), this.point(ax, az, lo)], color);
      }
      for (let n = 1; n < 45; n++) {
        const t = n / 46;
        const [px, py] = this.point(ax + t * (bx - ax), az + t * (bz - az), -.42 - noise(n, i) * .31);
        this.ellipse(px, py, scale * .033, scale * .014, '#e4c79c80');
      }
    }
  }

  texture(type, x, z, cell) {
    const ctx = this.ctx;
    const scale = this.projection.scale;
    for (let i = 0; i < (type === 'water' ? 3 : 9); i++) {
      const u = x + .13 + .68 * noise(cell + 1, 3 * i + 1);
      const v = z + .13 + .68 * noise(cell + 1, 3 * i + 2);
      const [px, py] = this.point(u, v);
      if (type === 'water') {
        if (noise(cell, i) < .42) continue;
        const [qx, qy] = this.point(u + .13, v);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.quadraticCurveTo((px + qx) / 2, (py + qy) / 2 + 1.5, qx, qy);
        ctx.strokeStyle = '#effdfa85';
        ctx.lineWidth = 1;
        ctx.stroke();
      } else {
        const light = noise(cell + 3, i) < .35;
        const fill = light ? '#f8f1bb86' : type === 'mud' ? '#92734448' : '#527b4451';
        this.ellipse(px, py, Math.max(.35, scale * .022), Math.max(.3, scale * .012), fill);
        if (type === 'grass' && i === 1 && cell % 9 === 0) {
          this.ellipse(px, py - 1.5, scale * .042, scale * .029, cell % 2 ? '#fff1d2' : '#edbbaf');
        }
      }
    }
  }

  rock(x, z) {
    const scale = this.projection.scale;
    const [px, py] = this.point(x, z);
    this.ellipse(px + .06 * scale, py, .39 * scale, .18 * scale, '#46604538');
    const rim = [[-.32, -.21], [.12, -.29], [.32, -.05], [.24, .25], [-.18, .29], [-.34, .1]];
    const top = this.point(x - .06, z - .07, .43);
    const shades = ['#b5bcb0', '#a0ac9e', '#89998c', '#7f8e80', '#aeb8a8', '#c8cdbf'];
    rim.forEach(([a, b], index) => {
      const [c, d] = rim[(index + 1) % rim.length];
      this.polygon([this.point(x + a, z + b), this.point(x + c, z + d), top], shades[index]);
    });
  }

  canopy(x, z, height, radius, colors) {
    const points = [];
    for (let i = 0; i < 8; i++) {
      const angle = Math.PI * i / 4;
      const radiusAtPoint = radius * (i % 2 === 0 ? 1 : .84);
      points.push(this.point(x + Math.cos(angle) * radiusAtPoint, z + Math.sin(angle) * radiusAtPoint, height));
    }
    const peak = this.point(x - radius * .14, z - radius * .12, height + radius * .8);
    const base = this.point(x, z, height - radius * .4);
    this.polygon(points.slice().sort((a, b) =>
      Math.atan2(a[1] - base[1], a[0] - base[0]) - Math.atan2(b[1] - base[1], b[0] - base[0])), colors[1]);
    for (let i = 0; i < points.length; i++) {
      this.polygon([points[i], points[(i + 1) % points.length], peak], colors[Math.floor((i + 1) / 2) % colors.length]);
    }
  }

  tree(x, z, index) {
    const { scale } = this.projection;
    const [px, py] = this.point(x, z);
    this.ellipse(px + scale * .12, py + scale * .07, scale * .49, scale * .19, '#45644338');
    const [tx, ty] = this.point(x, z, .65);
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(tx, ty);
    ctx.lineWidth = scale * .1;
    ctx.strokeStyle = '#866d4f';
    ctx.stroke();
    const colors = index === 1 || index === 8
      ? ['#dda6a2', '#c08084', '#e5b6a6', '#d49695']
      : ['#8faf65', '#5f875d', '#b6c975', '#7da45f'];
    const height = 1 + noise(index, 5) * .43;
    this.canopy(x, z, .53, .55, colors);
    this.canopy(x, z, .84, .42, colors);
    this.canopy(x, z, height, .27, colors);
  }

  pins(map, duck) {
    const scale = this.projection.scale;
    const [gx, gy] = this.point(map.goal % map.width + .5, Math.floor(map.goal / map.width) + .5);
    this.ellipse(gx, gy, scale * .31, scale * .16, '#2c695e');
    this.ellipse(gx, gy - scale * .028, scale * .24, scale * .105, '#d8ebbb');
    const [fx, fy] = this.point(map.goal % map.width + .5, Math.floor(map.goal / map.width) + .5, .66);
    const flagY = this.top ? gy - scale * .31 : fy;
    this.polygon([[gx - 1, gy], [fx - 1, flagY], [fx + 1.8, flagY], [gx + 1.8, gy]], '#365c50');
    this.polygon([[fx + 1, flagY], [fx + scale * .36, flagY + scale * .075], [fx + 1, flagY + scale * .2]], '#4a8269');

    const startX = map.start % map.width + .5;
    const startZ = Math.floor(map.start / map.width) + .5;
    const [sx, sy] = this.point(startX, startZ);
    this.ellipse(sx, sy, scale * .29, scale * .14, '#e6b743');
    const [dx, dy] = this.point(duck?.x ?? startX, duck?.z ?? startZ, .34);
    const facing = duck?.facing ?? 1;
    const r = scale;
    this.ellipse(dx, dy + r * .23, r * .31, r * .099, '#496c453b');
    this.ellipse(dx - facing * r * .028, dy + r * .09, r * .31, r * .205, '#eab24f');
    this.ellipse(dx - facing * r * .09, dy + r * .075, r * .23, r * .139, '#f7cd64', -.15 * facing);
    this.ellipse(dx + facing * r * .16, dy - r * .10, r * .161, r * .174, '#ffda76');
    this.ellipse(dx + facing * r * .306, dy - r * .051, r * .087, r * .042, '#e69540');
    this.ellipse(dx + facing * r * .205, dy - r * .132, Math.max(1.2, r * .035), Math.max(1.2, r * .037), '#263730');
  }

  draw(map, { visited, frontier, path, cursor, current, duck }) {
    this.setup(map);
    this.island(map);
    const ctx = this.ctx;
    const width = map.width;
    const props = [];
    map.cells.forEach((type, cell) => {
      const x = cell % width;
      const z = Math.floor(cell / width);
      const tint = (noise(cell, 19) - .5) * 12;
      const color = terrain[type].rgb.map(value => Math.round(value + tint));
      ctx.lineWidth = .65;
      this.ground(x, z, 0, `rgb(${color.join(',')})`, '#edf3cd4d');
      this.texture(type, x, z, cell);
      if (visited.has(cell)) this.ground(x, z, .05, '#718ad6a6');
      if (frontier.has(cell)) {
        ctx.lineWidth = 1.6;
        this.ground(x, z, .1, '#bfeee84e', '#268796');
      }
      if (cell === current) {
        ctx.lineWidth = 2;
        this.ground(x, z, .08, null, '#f8faff');
      }
      if (cell === (this.hover ?? cursor)) {
        ctx.lineWidth = 2;
        this.ground(x, z, .06, '#fffef032', '#244e42');
      }
      if (type === 'rock') props.push({ x: x + .5, z: z + .5, tree: null });
    });

    if (path.length > 1) {
      ctx.beginPath();
      path.forEach((cell, index) => {
        const point = this.point(cell % width + .5, Math.floor(cell / width) + .5);
        if (index === 0) ctx.moveTo(...point);
        else ctx.lineTo(...point);
      });
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = Math.max(4, this.projection.scale * .195);
      ctx.strokeStyle = '#826e3f';
      ctx.stroke();
      ctx.lineWidth *= .67;
      ctx.strokeStyle = '#ffdf76';
      ctx.stroke();
    }

    TREE_SPOTS.forEach(([x, z], index) => {
      const cell = Math.floor(z) * width + Math.floor(x);
      if (map.cells[cell] === 'grass' && cell !== map.start && cell !== map.goal &&
          !visited.has(cell) && !frontier.has(cell) && !path.includes(cell)) props.push({ x, z, tree: index });
    });
    props.sort((a, b) => this.point(a.x, a.z)[1] - this.point(b.x, b.z)[1]);
    for (const { x, z, tree } of props) {
      if (tree === null) this.rock(x, z);
      else this.tree(x, z, tree);
    }
    this.pins(map, duck);
  }
}
