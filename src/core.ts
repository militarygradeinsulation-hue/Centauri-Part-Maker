import { BoundingBox, MeshData, ShapeNode } from './types';

export const BED = 256;
const RAD = Math.PI / 180;

const TRI =
  'aaaaaaaaaaaaaaaabjeaaaaaaaaaaaaabckaaaaaaaaaaaaacjekjcaaaaaaaaaacdlaaaaaaaaaaaaabjecdlaaaaaaaaaakdlbdkaaaaaaaaaadjedljlkjaaaaaaaemdaaaaaaaaaaaaabmdjmbaaaaaaaaaackbdemaaaaaaaaaacmdckmkjmaaaaaaaelcmleaaaaaaaaaablcbjljmlaaaaaaaekbemkmlkaaaaaaakjlljmaaaaaaaaaafijaaaaaaaaaaaaafebiefaaaaaaaaaabckjfiaaaaaaaaaafckficiecaaaaaaacdljfiaaaaaaaaaaefiebfcdlaaaaaaakdlkbdjfiaaaaaaadlkdkidieikfaaaajfiemdaaaaaaaaaamfimdfdbfaaaaaaakbcjfidemaaaaaaafimkfmkmdkdcaaaaelcemlijfaaaaaaacmlcfmcbfimfaaaafijkbmkmlmbeaaaafimfmkkmlaaaaaaakgfaaaaaaaaaaaaakgfbjeaaaaaaaaaabgfcgbaaaaaaaaaajgfjegecgaaaaaaacdlkgfaaaaaaaaaaebjcdlfkgaaaaaaagdlgfdfbdaaaaaaadlgedgegfefjaaaakgfdemaaaaaaaaaabmdbjmfkgaaaaaaabgfbcgdemaaaaaaadcgdgjdjmfjgaaaalemlcekgfaaaaaaafkgbjcjlcjmlaaaagfbgbmgmlmbeaaaagfjgjlljmaaaaaaakijgikaaaaaaaaaakebkgegieaaaaaaabijbcicgiaaaaaaacgeegiaaaaaaaaaakijkgilcdaaaaaaalcdkgbgebgieaaaajbdjdgjgilgdaaaadlgdgeegiaaaaaaaikgijkemdaaaaaaakgikidkdbdimaaaadembcjcijcgiaaaamdcmciicgaaaaaaakgjjgilcelemaaaagibgbkimbcblmlbamlbmbelgbjbigibamlgimgaaaaaaaaaalhgaaaaaaaaaaaaabjeglhaaaaaaaaaakbcglhaaaaaaaaaacjeckjglhaaaaaaachgdhcaaaaaaaaaachgcdhebjaaaaaaakhgkbhbdhaaaaaaagkjgjdgdhedjaaaademlhgaaaaaaaaaambjmdblhgaaaaaaabckdemglhaaaaaaaglhckdkmdkjmaaaahemhgegceaaaaaaabjmbmgbgcgmhaaaaemhbehbhgbgkaaaahgkhkmmkjaaaaaaaglhfijaaaaaaaaaafebfiehglaaaaaaackbglhjfiaaaaaaalhgckicieikfaaaahcdhgcfijaaaaaaacdggdhebfefiaaaajfikbgbhgbdhaaaaiekikfedkgkhdhkaemdijflhgaaaaaaaglhfidfdbdimaaaabckfijdemglhaaaakdckmdkfmimfglhajfiemgegcgmhaaaagcmgmhcbmimfbfmabgkbhgbehmhejfiahgkhkmfikimkaaaalfkhflaaaaaaaaaaflhfklbjeaaaaaaalbclhbhfbaaaaaaajecjchjhfhclaaaacfkcdfdhfaaaaaaaebjcdkdfkdhfaaaabdffdhaaaaaaaaaajedjdffdhaaaaaaalfklhfmdeaaaaaaabjddjmfklflhaaaaemdbchbhfhclaaaahfchclfjcdcmjmcakhfkehkcemheaaaajmcjcbmhckcfhfcaemhehbbhfaaaaaaahfjmhjaaaaaaaaaailhijljklaaaaaaabieblibklhilaaaalhiclicijcjbaaaalhiliccieaaaaaaacdhchjcjkjhiaaaadhkdkchikbkeiekaijbibhhbdaaaaaaaiedhidaaaaaaaaaademlhjljkjhiaaaadbidimbkihilkliacjbcijclihildemamdcmcilhchicaaaajkhjhikchmhecehabkcmhiaaaaaaaaaaijbibhembmhbaaaaimhaaaaaaaaaaaaaihmaaaaaaaaaaaaaebjmihaaaaaaaaaabckmihaaaaaaaaaajckjecmihaaaaaaalcdhmiaaaaaaaaaacdlebjhmiaaaaaaadkbdlkhmiaaaaaaahmidleljelkjaaaaidehdiaaaaaaaaaaibjihbhdbaaaaaaadihdeibckaaaaaaachdcjhckjjihaaaalihlciceiaaaaaaalihcilcjicbjaaaabeibilblkhliaaaaihliljjlkaaaaaaahjfmjhaaaaaaaaaaehmebhbfhaaaaaaajhmjfhkbcaaaaaaakfhkhekecmehaaaahjfhmjdlcaaaaaaacdlebmbhmbfhaaaafmjfhmbdkdlkaaaalkeledkfemehfheajdejfdfhdaaaaaaabfdfhdaaaaaaaaaackbdefdfhfejaaaackfcfddfhaaaaaaajcejhcjfhhlcaaaalcblbhhbfaaaaaaafhefejhlebeklkealkfhlfaaaaaaaaaafkgihmaaaaaaaaaabjefkgmihaaaaaaagbcgfbihmaaaaaaamihjefegfecgaaaakgflcdihmaaaaaaahmicdlbjefkgaaaaihmgflfdlfbdaaaaefjegfedglgdmihaideihdgfkaaaaaaakgfbjhbhdhjiaaaaehdeihcgbgfbaaaahdjhjidcjfjgcgjakgflchcihceiaaaachlcihcbijibkgfafblflgbelhlieilaihliljgflfjlaaaahkghmkmjkaaaaaaaehmbhebghbkgaaaabmjbgmbcgghmaaaahmeheggecaaaaaaacdlkgmkmjmghaaaabmebhmbkhghkcdlamjgmghjbglgdbdgahmehegdlelgeaaaagjkgdjghdejdaaaakghkhbbhdaaaaaaacgjcjbghjejdhdjacghdchaaaaaaaaaacehchlejhghkjkhalcblbhkgbghbaaaabejghlaaaaaaaaaalghaaaaaaaaaaaaamgligmaaaaaaaaaamglmigjebaaaaaaagmiglmckbaaaaaaaliglmikjcjecaaaamcdmicigcaaaaaaabjecdicigidmaaaakigkdikbddmiaaaaigdidmgkdedjkjdadgldegeigaaaaaaajdbjgdjigldgaaaakbcglegeieldaaaakjdkdcjidldgigdacegeigaaaaaaaaaabjibiccigaaaaaaakbekeggeiaaaaaaakjigkiaaaaaaaaaagjfgljlmjaaaaaaagbfgmbglmmebaaaabckjfljlmlfgaaaalmflfgmefkfcecfadgcdjgdmjfgjaaaabfmbmefgmdmcgcmabdgbgkdmgfgjmjgakfgdmeaaaaaaaaaadglegdefgejfaaaagldgdffdbaaaaaaaeldeglejgfgjbckagldgdfckdkfdaaaajfgjgeegcaaaaaaabfgcbgaaaaaaaaaajfgjgekbgbegaaaakfgaaaaaaaaaaaaafmifkmklmaaaaaaabjefkikmiklmaaaaclmcmfcfbifmaaaaecfefjclfifmlmfafmikmfkdmkcdaaaakifkmikcmdmcbjeamifmfddfbaaaaaaamifmfdjefedfaaaadkldikdeiifkaaaaklikifldijibdbiaeileldiflclbfblacldjifaaaaaaaaaafkcfciiceaaaaaaafkcfcibjcjicaaaafbeifeaaaaaaaaaafjiaaaaaaaaaaaaakljlmjaaaaaaaaaaebkekmmklaaaaaaabclbljjlmaaaaaaaeclmelaaaaaaaaaacdmcmkkmjaaaaaaaebkekmcdkdmkaaaabdmjbmaaaaaaaaaaedmaaaaaaaaaaaaadejdjlljkaaaaaaakldbkdaaaaaaaaaadejdjlbcjcljaaaacldaaaaaaaaaaaaacejkcjaaaaaaaaaabkcaaaaaaaaaaaaabejaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';

function num(v: unknown, d: number): number {
  const n = Number(v);
  return isFinite(n) ? n : d;
}

function pos(v: unknown, d: number): number {
  const n = Number(v);
  return isFinite(n) && n > 0 ? n : d;
}

function vec3(v: unknown, d: [number, number, number]): [number, number, number] {
  if (!Array.isArray(v)) return [d[0], d[1], d[2]];
  return [num(v[0], d[0]), num(v[1], d[1]), num(v[2], d[2])];
}

function clamp01(t: number): number {
  return t < 0 ? 0 : t > 1 ? 1 : t;
}

function cleanPoints(points: unknown): Array<[number, number]> {
  if (!Array.isArray(points)) throw new Error('A profile shape has no points');
  const out: Array<[number, number]> = [];
  points.forEach((p) => {
    if (!Array.isArray(p)) return;
    const x = num(p[0], NaN);
    const y = num(p[1], NaN);
    if (!isFinite(x) || !isFinite(y)) return;
    const last = out[out.length - 1];
    if (last && Math.abs(last[0] - x) < 1e-6 && Math.abs(last[1] - y) < 1e-6) return;
    out.push([x, y]);
  });
  if (out.length > 2) {
    const f = out[0];
    const l = out[out.length - 1];
    if (Math.abs(f[0] - l[0]) < 1e-6 && Math.abs(f[1] - l[1]) < 1e-6) out.pop();
  }
  if (out.length < 3) throw new Error('A profile shape needs at least 3 points');
  return out;
}

function polygon(pts: Array<[number, number]>): (px: number, py: number) => number {
  const n = pts.length;
  const vx = new Float64Array(n);
  const vy = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    vx[i] = pts[i][0];
    vy[i] = pts[i][1];
  }
  return (px: number, py: number) => {
    const dx = px - vx[0];
    const dy = py - vy[0];
    let d = dx * dx + dy * dy;
    let s = 1;
    for (let i = 0, j = n - 1; i < n; j = i, i++) {
      const ex = vx[j] - vx[i];
      const ey = vy[j] - vy[i];
      const wx = px - vx[i];
      const wy = py - vy[i];
      const t = clamp01((wx * ex + wy * ey) / (ex * ex + ey * ey));
      const bx = wx - ex * t;
      const by = wy - ey * t;
      const bd = bx * bx + by * by;
      if (bd < d) d = bd;
      const c1 = py >= vy[i];
      const c2 = py < vy[j];
      const c3 = ex * wy > ey * wx;
      if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
    }
    return s * Math.sqrt(d);
  };
}

function roundCone(
  a: [number, number, number],
  b: [number, number, number],
  r1: number,
  r2: number
): (x: number, y: number, z: number) => number {
  const bax = b[0] - a[0];
  const bay = b[1] - a[1];
  const baz = b[2] - a[2];
  const l2 = bax * bax + bay * bay + baz * baz;
  const rr = r1 - r2;
  const a2 = l2 - rr * rr;
  if (l2 < 1e-9 || a2 <= 1e-9) {
    const c = r1 >= r2 ? a : b;
    const r = Math.max(r1, r2);
    return (x: number, y: number, z: number) => {
      const dx = x - c[0];
      const dy = y - c[1];
      const dz = z - c[2];
      return Math.sqrt(dx * dx + dy * dy + dz * dz) - r;
    };
  }
  const il2 = 1 / l2;
  const sg = rr < 0 ? -1 : 1;
  return (x: number, y: number, z: number) => {
    const pax = x - a[0];
    const pay = y - a[1];
    const paz = z - a[2];
    const yy = pax * bax + pay * bay + paz * baz;
    const zz = yy - l2;
    const qx = pax * l2 - bax * yy;
    const qy = pay * l2 - bay * yy;
    const qz = paz * l2 - baz * yy;
    const x2 = qx * qx + qy * qy + qz * qz;
    const y2 = yy * yy * l2;
    const z2 = zz * zz * l2;
    const k = sg * rr * rr * x2;
    if ((zz < 0 ? -1 : 1) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
    if ((yy < 0 ? -1 : 1) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
    return (Math.sqrt(x2 * a2 * il2) + yy * rr) * il2 - r1;
  };
}

type BBox6 = [number, number, number, number, number, number];

function boxOf(list: BBox6[]): BBox6 {
  const b: BBox6 = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  list.forEach((c) => {
    for (let i = 0; i < 3; i++) {
      if (c[i] < b[i]) b[i] = c[i];
      if (c[i + 3] > b[i + 3]) b[i + 3] = c[i + 3];
    }
  });
  return b;
}

function grow(b: BBox6, r: number): BBox6 {
  return [b[0] - r, b[1] - r, b[2] - r, b[3] + r, b[4] + r, b[5] + r];
}

function corners(b: BBox6): Array<[number, number, number]> {
  const out: Array<[number, number, number]> = [];
  for (let i = 0; i < 8; i++) {
    out.push([b[i & 1 ? 3 : 0], b[i & 2 ? 4 : 1], b[i & 4 ? 5 : 2]]);
  }
  return out;
}

interface CompiledNode {
  f: (x: number, y: number, z: number) => number;
  bb: BBox6;
  count?: number;
}

export function compile(model: ShapeNode): CompiledNode {
  let count = 0;

  function kids(n: ShapeNode): CompiledNode[] {
    const list = Array.isArray(n.children) ? n.children : n.child ? [n.child] : [];
    if (!list.length) throw new Error('"' + n.type + '" needs children');
    return list.map(node);
  }

  function blendOf(n: ShapeNode): number {
    return Math.max(0, Math.min(60, num(n.blend, 0)));
  }

  function shape(n: ShapeNode): CompiledNode {
    const type = String(n.type || '').toLowerCase();
    switch (type) {
      case 'sphere': {
        const r = pos(n.radius, 5);
        return {
          f: (x, y, z) => Math.sqrt(x * x + y * y + z * z) - r,
          bb: [-r, -r, -r, r, r, r],
        };
      }
      case 'ellipsoid': {
        const e = vec3(n.radii || n.size, [10, 6, 4]).map((v) => Math.max(0.2, Math.abs(v))) as [
          number,
          number,
          number,
        ];
        const mn = Math.min(e[0], e[1], e[2]);
        return {
          f: (x, y, z) => {
            let ax = x / e[0];
            let ay = y / e[1];
            let az = z / e[2];
            const k0 = Math.sqrt(ax * ax + ay * ay + az * az);
            if (k0 < 1e-9) return -mn;
            ax /= e[0];
            ay /= e[1];
            az /= e[2];
            return (k0 * (k0 - 1)) / Math.sqrt(ax * ax + ay * ay + az * az);
          },
          bb: [-e[0], -e[1], -e[2], e[0], e[1], e[2]],
        };
      }
      case 'box': {
        const s = vec3(n.size, [10, 10, 10]).map((v) => Math.max(0.1, Math.abs(v)) / 2) as [
          number,
          number,
          number,
        ];
        const br = Math.max(0, Math.min(num(n.radius, 0), Math.min(s[0], s[1], s[2]) - 0.01));
        const hx = s[0] - br;
        const hy = s[1] - br;
        const hz = s[2] - br;
        return {
          f: (x, y, z) => {
            const qx = Math.abs(x) - hx;
            const qy = Math.abs(y) - hy;
            const qz = Math.abs(z) - hz;
            const ox = qx > 0 ? qx : 0;
            const oy = qy > 0 ? qy : 0;
            const oz = qz > 0 ? qz : 0;
            const m = qx > qy ? (qx > qz ? qx : qz) : qy > qz ? qy : qz;
            return Math.sqrt(ox * ox + oy * oy + oz * oz) + (m < 0 ? m : 0) - br;
          },
          bb: [-s[0], -s[1], -s[2], s[0], s[1], s[2]],
        };
      }
      case 'cylinder': {
        const h = pos(n.height, 10) / 2;
        let r1 = Math.max(0, num(n.radius, 5));
        let r2 =
          n.radius2 === undefined || n.radius2 === null ? r1 : Math.max(0, num(n.radius2, r1));
        if (r1 < 0.01 && r2 < 0.01) r1 = r2 = 1;
        const R = Math.max(r1, r2);
        const rd = Math.max(0, Math.min(num(n.round, 0), h - 0.01, Math.min(r1, r2) - 0.01));
        const a1 = r1 - rd;
        const a2 = r2 - rd;
        const hh = h - rd;
        const k2x = a2 - a1;
        const k2y = 2 * hh;
        const kk = k2x * k2x + k2y * k2y;
        return {
          f: (x, y, z) => {
            const q = Math.sqrt(x * x + y * y);
            const lim = z < 0 ? a1 : a2;
            const cax = q - (q < lim ? q : lim);
            const cay = Math.abs(z) - hh;
            const t = clamp01(((a2 - q) * k2x + (hh - z) * k2y) / kk);
            const cbx = q - a2 + k2x * t;
            const cby = z - hh + k2y * t;
            const d1 = cax * cax + cay * cay;
            const d2 = cbx * cbx + cby * cby;
            return (cbx < 0 && cay < 0 ? -1 : 1) * Math.sqrt(d1 < d2 ? d1 : d2) - rd;
          },
          bb: [-R, -R, -h, R, R, h],
        };
      }
      case 'capsule': {
        const a = vec3(n.from, [0, 0, 0]);
        const b = vec3(n.to, [0, 0, 10]);
        const c1 = pos(n.radius, 3);
        const c2 = n.radius2 === undefined || n.radius2 === null ? c1 : pos(n.radius2, c1);
        return {
          f: roundCone(a, b, c1, c2),
          bb: boxOf([
            [a[0] - c1, a[1] - c1, a[2] - c1, a[0] + c1, a[1] + c1, a[2] + c1],
            [b[0] - c2, b[1] - c2, b[2] - c2, b[0] + c2, b[1] + c2, b[2] + c2],
          ]),
        };
      }
      case 'path': {
        let pts = (Array.isArray(n.points) ? n.points : [])
          .filter(Array.isArray)
          .map((p) => vec3(p, [0, 0, 0]));
        if (pts.length < 2) throw new Error('A path needs at least 2 points');
        if (pts.length > 60) pts = pts.slice(0, 60);
        if (pts.length > 2) {
          const sub = Math.max(1, Math.min(6, Math.round(72 / (pts.length - 1))));
          const sm: Array<[number, number, number]> = [];
          const np = pts.length;
          for (let si = 0; si < np - 1; si++) {
            const q0 = pts[si > 0 ? si - 1 : 0];
            const q1 = pts[si];
            const q2 = pts[si + 1];
            const q3 = pts[si + 2 < np ? si + 2 : np - 1];
            for (let sj = 0; sj < sub; sj++) {
              const u = sj / sub;
              const u2 = u * u;
              const u3 = u2 * u;
              const pt: [number, number, number] = [0, 0, 0];
              for (let sa = 0; sa < 3; sa++) {
                pt[sa] =
                  0.5 *
                  (2 * q1[sa] +
                    (q2[sa] - q0[sa]) * u +
                    (2 * q0[sa] - 5 * q1[sa] + 4 * q2[sa] - q3[sa]) * u2 +
                    (3 * q1[sa] - q0[sa] - 3 * q2[sa] + q3[sa]) * u3);
              }
              sm.push(pt);
            }
          }
          sm.push(pts[np - 1]);
          pts = sm;
        }
        const p1 = pos(n.radius, 3);
        const p2 = n.radius2 === undefined || n.radius2 === null ? p1 : pos(n.radius2, p1);
        const len = [0];
        for (let i = 1; i < pts.length; i++) {
          len.push(
            len[i - 1] +
              Math.hypot(
                pts[i][0] - pts[i - 1][0],
                pts[i][1] - pts[i - 1][1],
                pts[i][2] - pts[i - 1][2]
              )
          );
        }
        const total = len[len.length - 1] || 1;
        const segs: Array<(x: number, y: number, z: number) => number> = [];
        const boxes: BBox6[] = [];
        for (let i = 1; i < pts.length; i++) {
          const ra = p1 + ((p2 - p1) * len[i - 1]) / total;
          const rb = p1 + ((p2 - p1) * len[i]) / total;
          if (len[i] - len[i - 1] < 1e-6) continue;
          segs.push(roundCone(pts[i - 1], pts[i], ra, rb));
          const A = pts[i - 1];
          const B = pts[i];
          boxes.push(
            [A[0] - ra, A[1] - ra, A[2] - ra, A[0] + ra, A[1] + ra, A[2] + ra],
            [B[0] - rb, B[1] - rb, B[2] - rb, B[0] + rb, B[1] + rb, B[2] + rb]
          );
        }
        if (!segs.length) throw new Error('A path has no length');
        return {
          f: (x, y, z) => {
            let d = segs[0](x, y, z);
            for (let s = 1; s < segs.length; s++) {
              const v = segs[s](x, y, z);
              if (v < d) d = v;
            }
            return d;
          },
          bb: boxOf(boxes),
        };
      }
      case 'torus': {
        const tr = pos(n.tubeRadius, 2);
        const rg = pos(n.ringRadius, 10);
        return {
          f: (x, y, z) => {
            const q = Math.sqrt(x * x + y * y) - rg;
            return Math.sqrt(q * q + z * z) - tr;
          },
          bb: [-rg - tr, -rg - tr, -tr, rg + tr, rg + tr, tr],
        };
      }
      case 'extrude': {
        const ep = cleanPoints(n.points);
        const poly = polygon(ep);
        const eh = pos(n.height, 5) / 2;
        const er = Math.max(0, Math.min(num(n.round, 0), eh - 0.01));
        const ehh = eh - er;
        const xs = ep.map((p) => p[0]);
        const ys = ep.map((p) => p[1]);
        return {
          f: (x, y, z) => {
            const d2 = poly(x, y) + er;
            const wz = Math.abs(z - eh) - ehh;
            const ox = d2 > 0 ? d2 : 0;
            const oz = wz > 0 ? wz : 0;
            const m = d2 > wz ? d2 : wz;
            return Math.sqrt(ox * ox + oz * oz) + (m < 0 ? m : 0) - er;
          },
          bb: [
            Math.min(...xs),
            Math.min(...ys),
            0,
            Math.max(...xs),
            Math.max(...ys),
            eh * 2,
          ],
        };
      }
      case 'revolve': {
        const rp = cleanPoints(n.points).map(
          (p): [number, number] => [Math.max(0, p[0]), p[1]]
        );
        const rpoly = polygon(rp);
        const mr = Math.max(...rp.map((p) => p[0]));
        const zs = rp.map((p) => p[1]);
        return {
          f: (x, y, z) => rpoly(Math.sqrt(x * x + y * y), z),
          bb: [-mr, -mr, Math.min(...zs), mr, mr, Math.max(...zs)],
        };
      }
      case 'union':
      case 'hull': {
        const ch = kids(n);
        const k = blendOf(n);
        const nn = ch.length;
        if (nn === 1) return ch[0];
        return {
          f: (x, y, z) => {
            let d = Infinity;
            for (let i = 0; i < nn; i++) {
              const c = ch[i];
              const b = c.bb;
              const lx = b[0] - x > x - b[3] ? b[0] - x : x - b[3];
              const ly = b[1] - y > y - b[4] ? b[1] - y : y - b[4];
              const lz = b[2] - z > z - b[5] ? b[2] - z : z - b[5];
              if ((lx > ly ? (lx > lz ? lx : lz) : ly > lz ? ly : lz) > d + k) continue;
              const v = c.f(x, y, z);
              if (k > 0 && d !== Infinity) {
                let hh = k - Math.abs(d - v);
                if (hh > 0) {
                  hh /= k;
                  d = (d < v ? d : v) - hh * hh * k * 0.25;
                } else if (v < d) d = v;
              } else if (v < d) d = v;
            }
            return d;
          },
          bb: grow(
            boxOf(ch.map((c) => c.bb)),
            k * 0.25
          ),
        };
      }
      case 'subtract': {
        const sc = kids(n);
        const sk = blendOf(n);
        const base = sc[0];
        const cut = sc.slice(1);
        const cn = cut.length;
        if (!cn) return base;
        return {
          f: (x, y, z) => {
            let d = base.f(x, y, z);
            for (let i = 0; i < cn; i++) {
              const c = cut[i];
              const b = c.bb;
              const lx = b[0] - x > x - b[3] ? b[0] - x : x - b[3];
              const ly = b[1] - y > y - b[4] ? b[1] - y : y - b[4];
              const lz = b[2] - z > z - b[5] ? b[2] - z : z - b[5];
              if (d + (lx > ly ? (lx > lz ? lx : lz) : ly > lz ? ly : lz) > sk) continue;
              const v = -c.f(x, y, z);
              if (sk > 0) {
                let hh = sk - Math.abs(d - v);
                if (hh > 0) {
                  hh /= sk;
                  d = (d > v ? d : v) + hh * hh * sk * 0.25;
                } else if (v > d) d = v;
              } else if (v > d) d = v;
            }
            return d;
          },
          bb: base.bb,
        };
      }
      case 'intersect': {
        const ic = kids(n);
        const ik = blendOf(n);
        const inn = ic.length;
        let ib = ic[0].bb.slice() as BBox6;
        ic.forEach((c) => {
          for (let i = 0; i < 3; i++) {
            ib[i] = Math.max(ib[i], c.bb[i]);
            ib[i + 3] = Math.min(ib[i + 3], c.bb[i + 3]);
          }
        });
        if (!(ib[3] > ib[0] && ib[4] > ib[1] && ib[5] > ib[2])) ib = ic[0].bb;
        return {
          f: (x, y, z) => {
            let d = ic[0].f(x, y, z);
            for (let i = 1; i < inn; i++) {
              const v = ic[i].f(x, y, z);
              if (ik > 0) {
                let hh = ik - Math.abs(d - v);
                if (hh > 0) {
                  hh /= ik;
                  d = (d > v ? d : v) + hh * hh * ik * 0.25;
                } else if (v > d) d = v;
              } else if (v > d) d = v;
            }
            return d;
          },
          bb: ib,
        };
      }
      case 'shell': {
        const inner = kids(n)[0];
        const th = pos(n.thickness, 2);
        return {
          f: (x, y, z) => {
            const d = inner.f(x, y, z);
            const e = -(d + th);
            return d > e ? d : e;
          },
          bb: inner.bb,
        };
      }
      default:
        throw new Error('Unknown shape type "' + n.type + '"');
    }
  }

  function node(n: ShapeNode): CompiledNode {
    if (!n || typeof n !== 'object') throw new Error('Empty shape in the model');
    if (++count > 400) throw new Error('The model has too many shapes');
    let g = shape(n);

    let inf = num(n.inflate, 0);
    if (inf) {
      inf = Math.max(-20, Math.min(20, inf));
      const c = g;
      g = {
        f: (x, y, z) => c.f(x, y, z) - inf,
        bb: grow(c.bb, Math.max(0, inf)),
      };
    }

    const sc = typeof n.scale === 'number' && n.scale > 0 ? n.scale : 1;
    const rot = vec3(n.rotate, [0, 0, 0]);
    const mv0 = vec3(n.translate, [0, 0, 0]);
    const ce = vec3(n.center, [0, 0, 0]);
    const mv: [number, number, number] = [mv0[0] + ce[0], mv0[1] + ce[1], mv0[2] + ce[2]];

    if (sc !== 1 || rot[0] || rot[1] || rot[2] || mv[0] || mv[1] || mv[2]) {
      const c = g;
      const cx = Math.cos(rot[0] * RAD);
      const sx = Math.sin(rot[0] * RAD);
      const cy = Math.cos(rot[1] * RAD);
      const sy = Math.sin(rot[1] * RAD);
      const cz = Math.cos(rot[2] * RAD);
      const sz = Math.sin(rot[2] * RAD);
      const m00 = cz * cy;
      const m01 = cz * sy * sx - sz * cx;
      const m02 = cz * sy * cx + sz * sx;
      const m10 = sz * cy;
      const m11 = sz * sy * sx + cz * cx;
      const m12 = sz * sy * cx - cz * sx;
      const m20 = -sy;
      const m21 = cy * sx;
      const m22 = cy * cx;
      const tx = mv[0];
      const ty = mv[1];
      const tz = mv[2];
      const is = 1 / sc;
      const pts: BBox6[] = corners(c.bb).map((p) => {
        const x = p[0] * sc;
        const y = p[1] * sc;
        const z = p[2] * sc;
        const X = m00 * x + m01 * y + m02 * z + tx;
        const Y = m10 * x + m11 * y + m12 * z + ty;
        const Z = m20 * x + m21 * y + m22 * z + tz;
        return [X, Y, Z, X, Y, Z];
      });
      g = {
        f: (x, y, z) => {
          const dx = x - tx;
          const dy = y - ty;
          const dz = z - tz;
          return (
            c.f(
              (m00 * dx + m10 * dy + m20 * dz) * is,
              (m01 * dx + m11 * dy + m21 * dz) * is,
              (m02 * dx + m12 * dy + m22 * dz) * is
            ) * sc
          );
        },
        bb: boxOf(pts),
      };
    }

    if (typeof n.mirror === 'string' && /[xyz]/i.test(n.mirror)) {
      const c = g;
      const mx = /x/i.test(n.mirror);
      const my = /y/i.test(n.mirror);
      const mz = /z/i.test(n.mirror);
      const signs: Array<[number, number, number]> = [];
      for (let i = 0; i < 8; i++) {
        if ((i & 1 && !mx) || (i & 2 && !my) || (i & 4 && !mz)) continue;
        signs.push([i & 1 ? -1 : 1, i & 2 ? -1 : 1, i & 4 ? -1 : 1]);
      }
      const b = c.bb;
      g = {
        f: (x, y, z) => {
          let d = Infinity;
          for (let s = 0; s < signs.length; s++) {
            const v = c.f(x * signs[s][0], y * signs[s][1], z * signs[s][2]);
            if (v < d) d = v;
          }
          return d;
        },
        bb: boxOf(
          signs.map((s): BBox6 => {
            const xs = [b[0] * s[0], b[3] * s[0]];
            const ys = [b[1] * s[1], b[4] * s[1]];
            const zs = [b[2] * s[2], b[5] * s[2]];
            return [
              Math.min(xs[0], xs[1]),
              Math.min(ys[0], ys[1]),
              Math.min(zs[0], zs[1]),
              Math.max(xs[0], xs[1]),
              Math.max(ys[0], ys[1]),
              Math.max(zs[0], zs[1]),
            ];
          })
        ),
      };
    }

    const rep = n.repeat;
    let cnt = Math.round(num(rep && typeof rep === 'object' ? rep.count : rep, 0));
    if (cnt >= 2) {
      cnt = Math.min(cnt, 120);
      const c = g;
      const axis = String((rep && typeof rep === 'object' && rep.axis) || 'z').toLowerCase();
      const ai = axis === 'x' ? 0 : axis === 'y' ? 1 : 2;
      const ui = (ai + 1) % 3;
      const vi = (ai + 2) % 3;
      const step = (2 * Math.PI) / cnt;
      const b = c.bb;
      const a0 = Math.atan2((b[vi] + b[vi + 3]) / 2, (b[ui] + b[ui + 3]) / 2);
      let R = 0;
      corners(b).forEach((p) => {
        R = Math.max(R, Math.hypot(p[ui], p[vi]));
      });
      const out: BBox6 = [0, 0, 0, 0, 0, 0];
      out[ui] = -R;
      out[ui + 3] = R;
      out[vi] = -R;
      out[vi + 3] = R;
      out[ai] = b[ai];
      out[ai + 3] = b[ai + 3];
      const p: [number, number, number] = [0, 0, 0];
      const at = (u: number, v: number, w: number, k: number) => {
        const cs = Math.cos(k * step);
        const sn = Math.sin(k * step);
        p[ui] = u * cs + v * sn;
        p[vi] = -u * sn + v * cs;
        p[ai] = w;
        return c.f(p[0], p[1], p[2]);
      };
      g = {
        f: (x, y, z) => {
          const q = [x, y, z];
          const u = q[ui];
          const v = q[vi];
          const w = q[ai];
          let d = Infinity;
          if (cnt <= 4) {
            for (let k = 0; k < cnt; k++) {
              const val = at(u, v, w, k);
              if (val < d) d = val;
            }
          } else {
            const k0 = Math.round((Math.atan2(v, u) - a0) / step);
            for (let k = k0 - 1; k <= k0 + 1; k++) {
              const val = at(u, v, w, k);
              if (val < d) d = val;
            }
          }
          return d;
        },
        bb: out,
      };
    }

    return g;
  }

  const root = node(model);
  root.count = count;
  return root;
}

const tick = () => new Promise<void>((r) => setTimeout(r, 0));

export async function build(
  model: ShapeNode,
  onProgress?: (p: number) => void,
  detail?: number
): Promise<MeshData> {
  const root = compile(model);
  let bb = root.bb;
  for (let i = 0; i < 6; i++) {
    if (!isFinite(bb[i])) throw new Error('The model has no size');
  }
  bb = [
    Math.max(bb[0], -700),
    Math.max(bb[1], -700),
    Math.max(bb[2], -700),
    Math.min(bb[3], 700),
    Math.min(bb[4], 700),
    Math.min(bb[5], 700),
  ];
  const sx = bb[3] - bb[0];
  const sy = bb[4] - bb[1];
  const sz = bb[5] - bb[2];
  if (!(sx > 0.05 && sy > 0.05 && sz > 0.05)) throw new Error('The model came out flat');
  const q = detail || 1;
  const h = Math.max(Math.max(sx, sy, sz) / (200 * q), Math.cbrt((sx * sy * sz) / (5e6 * q)), 0.1);
  const ox = bb[0] - 2 * h;
  const oy = bb[1] - 2 * h;
  const oz = bb[2] - 2 * h;
  const nx = Math.ceil(sx / h) + 5;
  const ny = Math.ceil(sy / h) + 5;
  const nz = Math.ceil(sz / h) + 5;
  const nxy = nx * ny;
  const field = new Float32Array(nxy * nz);
  const f = root.f;
  let last = Date.now();
  const B = 4;

  for (let bz = 0; bz < nz; bz += B) {
    const ez = Math.min(bz + B, nz) - 1;
    for (let by = 0; by < ny; by += B) {
      const ey = Math.min(by + B, ny) - 1;
      for (let bx = 0; bx < nx; bx += B) {
        const ex = Math.min(bx + B, nx) - 1;
        const dc = f(ox + (bx + ex) * 0.5 * h, oy + (by + ey) * 0.5 * h, oz + (bz + ez) * 0.5 * h);
        const hd =
          0.5 *
          h *
          Math.sqrt((ex - bx) * (ex - bx) + (ey - by) * (ey - by) + (ez - bz) * (ez - bz));
        const skip = Math.abs(dc) > hd * 1.3 + 0.02;
        for (let c = bz; c <= ez; c++) {
          for (let b = by; b <= ey; b++) {
            const o = c * nxy + b * nx;
            if (skip) {
              for (let a = bx; a <= ex; a++) field[o + a] = dc;
            } else {
              for (let a = bx; a <= ex; a++) field[o + a] = f(ox + a * h, oy + b * h, oz + c * h);
            }
          }
        }
      }
    }
    if (Date.now() - last > 60) {
      if (onProgress) onProgress((0.9 * bz) / nz);
      await tick();
      last = Date.now();
    }
  }

  let cap = 1 << 16;
  let P = new Float32Array(cap * 3);
  let np = 0;
  let icap = 1 << 18;
  let I = new Uint32Array(icap);
  let ni = 0;
  const edges = new Map<number, number>();
  const EO = [
    [0, 0, 0, 0],
    [1, 0, 0, 1],
    [0, 1, 0, 0],
    [0, 0, 0, 1],
    [0, 0, 1, 0],
    [1, 0, 1, 1],
    [0, 1, 1, 0],
    [0, 0, 1, 1],
    [0, 0, 0, 2],
    [1, 0, 0, 2],
    [1, 1, 0, 2],
    [0, 1, 0, 2],
  ];
  const stride = [1, nx, nxy];

  function vert(ci: number, cj: number, ck: number, e: number): number {
    const eo = EO[e];
    const pi = ci + eo[0];
    const pj = cj + eo[1];
    const pk = ck + eo[2];
    const ax = eo[3];
    const p0 = pi + pj * nx + pk * nxy;
    const key = p0 * 3 + ax;
    const id = edges.get(key);
    if (id !== undefined) return id;
    const v0 = field[p0];
    const v1 = field[p0 + stride[ax]];
    let mu = v0 / (v0 - v1);
    if (!(mu >= 0 && mu <= 1)) mu = 0.5;
    if (mu < 0.02) mu = 0.02;
    else if (mu > 0.98) mu = 0.98;
    if (np === cap) {
      cap *= 2;
      const np2 = new Float32Array(cap * 3);
      np2.set(P);
      P = np2;
    }
    P[np * 3] = ox + (pi + (ax === 0 ? mu : 0)) * h;
    P[np * 3 + 1] = oy + (pj + (ax === 1 ? mu : 0)) * h;
    P[np * 3 + 2] = oz + (pk + (ax === 2 ? mu : 0)) * h;
    edges.set(key, np);
    return np++;
  }

  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      const row = k * nxy + j * nx;
      for (let i = 0; i < nx - 1; i++) {
        const p = row + i;
        let ci = 0;
        if (field[p] < 0) ci |= 1;
        if (field[p + 1] < 0) ci |= 2;
        if (field[p + nx + 1] < 0) ci |= 4;
        if (field[p + nx] < 0) ci |= 8;
        if (field[p + nxy] < 0) ci |= 16;
        if (field[p + nxy + 1] < 0) ci |= 32;
        if (field[p + nxy + nx + 1] < 0) ci |= 64;
        if (field[p + nxy + nx] < 0) ci |= 128;
        if (ci === 0 || ci === 255) continue;
        let t = ci * 16;
        while (true) {
          const e0 = TRI.charCodeAt(t) - 98;
          if (e0 < 0) break;
          const va = vert(i, j, k, e0);
          const vb = vert(i, j, k, TRI.charCodeAt(t + 1) - 98);
          const vc = vert(i, j, k, TRI.charCodeAt(t + 2) - 98);
          t += 3;
          if (va === vb || vb === vc || va === vc) continue;
          if (ni + 3 > icap) {
            icap *= 2;
            const ni2 = new Uint32Array(icap);
            ni2.set(I);
            I = ni2;
          }
          I[ni++] = va;
          I[ni++] = vc;
          I[ni++] = vb;
        }
      }
    }
    if (Date.now() - last > 60) {
      if (onProgress) onProgress(0.9 + (0.1 * k) / nz);
      await tick();
      last = Date.now();
    }
  }
  if (!ni) throw new Error('The shapes cancel out and leave nothing to print');
  return {
    pos: seat(P.slice(0, np * 3)),
    idx: I.slice(0, ni),
    cell: h,
    shapes: root.count || 0,
  };
}

export function bounds(t: Float32Array): BoundingBox {
  const mn: [number, number, number] = [Infinity, Infinity, Infinity];
  const mx: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < t.length; i += 3) {
    for (let a = 0; a < 3; a++) {
      const v = t[i + a];
      if (v < mn[a]) mn[a] = v;
      if (v > mx[a]) mx[a] = v;
    }
  }
  return {
    min: mn,
    max: mx,
    size: [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]],
  };
}

export function seat(t: Float32Array): Float32Array {
  const b = bounds(t);
  const dx = -(b.min[0] + b.max[0]) / 2;
  const dy = -(b.min[1] + b.max[1]) / 2;
  const dz = -b.min[2];
  const out = new Float32Array(t.length);
  for (let i = 0; i < t.length; i += 3) {
    out[i] = t[i] + dx;
    out[i + 1] = t[i + 1] + dy;
    out[i + 2] = t[i + 2] + dz;
  }
  return out;
}

export function scaled(t: Float32Array, s: [number, number, number]): Float32Array {
  const out = new Float32Array(t.length);
  for (let i = 0; i < t.length; i += 3) {
    out[i] = t[i] * s[0];
    out[i + 1] = t[i + 1] * s[1];
    out[i + 2] = t[i + 2] * s[2];
  }
  return out;
}

export function quarterTurn(t: Float32Array, axis: 'x' | 'y' | 'z'): Float32Array {
  const out = new Float32Array(t.length);
  for (let i = 0; i < t.length; i += 3) {
    const x = t[i];
    const y = t[i + 1];
    const z = t[i + 2];
    if (axis === 'x') {
      out[i] = x;
      out[i + 1] = -z;
      out[i + 2] = y;
    } else if (axis === 'y') {
      out[i] = z;
      out[i + 1] = y;
      out[i + 2] = -x;
    } else {
      out[i] = -y;
      out[i + 1] = x;
      out[i + 2] = z;
    }
  }
  return seat(out);
}

export function volume(t: Float32Array, I: Uint32Array): number {
  let v = 0;
  for (let n = 0; n < I.length; n += 3) {
    const a = I[n] * 3;
    const b = I[n + 1] * 3;
    const c = I[n + 2] * 3;
    v +=
      (t[a] * (t[b + 1] * t[c + 2] - t[b + 2] * t[c + 1]) -
        t[a + 1] * (t[b] * t[c + 2] - t[b + 2] * t[c]) +
        t[a + 2] * (t[b] * t[c + 1] - t[b + 1] * t[c])) /
      6;
  }
  return v;
}

export function stl(t: Float32Array, I: Uint32Array, name?: string): Uint8Array {
  const n = I.length / 3;
  const buf = new ArrayBuffer(84 + n * 50);
  const dv = new DataView(buf);
  const head = ('Centauri Part Maker - ' + (name || 'part') + ' - units mm').slice(0, 79);
  for (let c = 0; c < head.length; c++) dv.setUint8(c, head.charCodeAt(c) & 0x7f);
  dv.setUint32(80, n, true);
  let o = 84;
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i] * 3;
    const b = I[i + 1] * 3;
    const d = I[i + 2] * 3;
    const ax = t[b] - t[a];
    const ay = t[b + 1] - t[a + 1];
    const az = t[b + 2] - t[a + 2];
    const bx = t[d] - t[a];
    const by = t[d + 1] - t[a + 1];
    const bz = t[d + 2] - t[a + 2];
    const nx = ay * bz - az * by;
    const ny = az * bx - ax * bz;
    const nz = ax * by - ay * bx;
    const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    dv.setFloat32(o, nx / l, true);
    dv.setFloat32(o + 4, ny / l, true);
    dv.setFloat32(o + 8, nz / l, true);
    dv.setFloat32(o + 12, t[a], true);
    dv.setFloat32(o + 16, t[a + 1], true);
    dv.setFloat32(o + 20, t[a + 2], true);
    dv.setFloat32(o + 24, t[b], true);
    dv.setFloat32(o + 28, t[b + 1], true);
    dv.setFloat32(o + 32, t[b + 2], true);
    dv.setFloat32(o + 36, t[d], true);
    dv.setFloat32(o + 40, t[d + 1], true);
    dv.setFloat32(o + 44, t[d + 2], true);
    o += 50;
  }
  return new Uint8Array(buf);
}

function esc(s: string): string {
  return String(s).replace(/[<>&"']/g, (c) => {
    const map: Record<string, string> = {
      '<': '&lt;',
      '>': '&gt;',
      '&': '&amp;',
      '"': '&quot;',
      "'": '&apos;',
    };
    return map[c] || c;
  });
}

export function utf8(s: string): Uint8Array {
  return new TextEncoder().encode(s);
}

function fmt(v: number): string {
  return (Math.round(v * 10000) / 10000).toString();
}

export async function threeMF(
  t: Float32Array,
  I: Uint32Array,
  name?: string
): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  let buf: string[] = [];
  function flush() {
    if (buf.length) {
      chunks.push(utf8(buf.join('')));
      buf = [];
    }
  }
  buf.push(
    '<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">\n' +
      '<metadata name="Title">' +
      esc(name || 'part') +
      '</metadata>\n<metadata name="Application">Centauri Part Maker</metadata>\n' +
      '<resources><object id="1" type="model" name="' +
      esc(name || 'part') +
      '"><mesh>\n<vertices>\n'
  );
  for (let i = 0; i < t.length; i += 3) {
    buf.push(
      '<vertex x="' + fmt(t[i]) + '" y="' + fmt(t[i + 1]) + '" z="' + fmt(t[i + 2]) + '"/>\n'
    );
    if (buf.length > 20000) flush();
  }
  buf.push('</vertices>\n<triangles>\n');
  for (let i = 0; i < I.length; i += 3) {
    buf.push('<triangle v1="' + I[i] + '" v2="' + I[i + 1] + '" v3="' + I[i + 2] + '"/>\n');
    if (buf.length > 20000) flush();
  }
  buf.push(
    '</triangles>\n</mesh></object></resources>\n<build><item objectid="1"/></build>\n</model>\n'
  );
  flush();
  const total = chunks.reduce((s, c) => s + c.length, 0);
  const model = new Uint8Array(total);
  let o = 0;
  chunks.forEach((c) => {
    model.set(c, o);
    o += c.length;
  });
  const types =
    '<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>';
  const rels =
    '<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>';
  return zip([
    { name: '[Content_Types].xml', data: utf8(types) },
    { name: '_rels/.rels', data: utf8(rels) },
    { name: '3D/3dmodel.model', data: model },
  ]);
}

let crcTable: Uint32Array | null = null;
function crc32(u8: Uint8Array): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (let i = 0; i < u8.length; i++) crc = crcTable[(crc ^ u8[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

async function deflate(u8: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined' || typeof Response === 'undefined') return null;
  try {
    const cs = new CompressionStream('deflate-raw');
    const w = cs.writable.getWriter();
    w.write(u8 as unknown as BufferSource);
    w.close();
    return new Uint8Array(await new Response(cs.readable).arrayBuffer());
  } catch {
    return null;
  }
}

export async function zip(files: Array<{ name: string; data: Uint8Array }>): Promise<Uint8Array> {
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (let n = 0; n < files.length; n++) {
    const f = files[n];
    const name = utf8(f.name);
    const raw = f.data;
    const crc = crc32(raw);
    const packed = await deflate(raw);
    const method = packed && packed.length < raw.length ? 8 : 0;
    const data = method && packed ? packed : raw;
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true);
    lh.setUint16(4, 20, true);
    lh.setUint16(6, 0x0800, true);
    lh.setUint16(8, method, true);
    lh.setUint16(10, 0, true);
    lh.setUint16(12, 0x21, true);
    lh.setUint32(14, crc, true);
    lh.setUint32(18, data.length, true);
    lh.setUint32(22, raw.length, true);
    lh.setUint16(26, name.length, true);
    lh.setUint16(28, 0, true);
    parts.push(new Uint8Array(lh.buffer), name, data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true);
    ch.setUint16(4, 20, true);
    ch.setUint16(6, 20, true);
    ch.setUint16(8, 0x0800, true);
    ch.setUint16(10, method, true);
    ch.setUint16(12, 0, true);
    ch.setUint16(14, 0x21, true);
    ch.setUint32(16, crc, true);
    ch.setUint32(20, data.length, true);
    ch.setUint32(24, raw.length, true);
    ch.setUint16(28, name.length, true);
    ch.setUint32(42, offset, true);
    central.push(new Uint8Array(ch.buffer), name);
    offset += 30 + name.length + data.length;
  }
  const cdSize = central.reduce((s, p) => s + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true);
  end.setUint32(16, offset, true);
  const all = parts.concat(central, [new Uint8Array(end.buffer)]);
  const total = all.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  all.forEach((p) => {
    out.set(p, o);
    o += p.length;
  });
  return out;
}
