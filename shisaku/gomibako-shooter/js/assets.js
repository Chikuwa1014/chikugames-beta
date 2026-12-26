/* モデル（GLB）と道の絵の読み込み。GLB は dev/blender/ で作り、1 ファイル＝絵 1 組（色・光・凹凸・粗さ） */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const V = new URL(import.meta.url).searchParams.get('v') || '0', loader = new GLTFLoader(), texl = new THREE.TextureLoader();
const url = p => new URL('../assets/' + p + '?v=' + V, import.meta.url).href;
export const M = {};   // 名前 → { geo, mat, box }

const again = async (f, n = 3) => { for (let i = 0; ; i++) try { return await f(); } catch (e) { if (i >= n - 1) throw e; await new Promise(r => setTimeout(r, 600 * (i + 1))); } };
export async function loadGlb(name) {
  const g = await again(() => loader.loadAsync(url(name + '.glb'))), out = {}; let mat = null;
  g.scene.updateMatrixWorld(true);
  g.scene.traverse(o => {
    if (!o.isMesh) return;
    if (!mat) { mat = o.material; for (const k of ['map', 'emissiveMap', 'normalMap', 'roughnessMap']) if (mat[k]) mat[k].anisotropy = 4; }
    o.geometry.applyMatrix4(o.matrixWorld); o.geometry.computeBoundingBox();
    out[o.name] = { geo: o.geometry, mat, box: o.geometry.boundingBox };
  });
  out._mat = mat; return out;
}
export const loadCore = tick => Promise.all(['hero', 'cans', 'items', 'objs'].map(async n => { Object.assign(M, await loadGlb(n)); M['_' + n] = M._mat; tick(); }));
const cities = {}, used = [];
/** 街 i のモデルと道の絵（1 回読んだらとっておく） */
export function loadCity(i) {
  const u = used.indexOf(i); if (u >= 0) used.splice(u, 1); used.push(i);
  return cities[i] || (cities[i] = (async () => {
    const tx = async (n, srgb) => { const t = await again(() => texl.loadAsync(url('road/' + n + i + '.webp'))); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
    const [glb, road, dat, mask, walk] = await Promise.all([loadGlb('city' + i), tx('road', true), tx('rdat'), tx('rmask'), tx('walk', true)]);
    return { glb, road, dat, mask, walk };
  })().catch(e => { delete cities[i]; throw e; }));
}
/** 使っていない街を捨てる（最近使った 2 つだけ残す。電話のメモリーがあふれないように） */
export function trimCities(now) {
  for (const i of used.filter(i => i !== now).slice(0, -1)) {
    used.splice(used.indexOf(i), 1); const p = cities[i]; delete cities[i];
    p && p.then(d => { const m = d.glb._mat; for (const t of [m.map, m.emissiveMap, m.normalMap, m.roughnessMap, m.metalnessMap, m.aoMap, d.road, d.dat, d.mask, d.walk]) if (t) { t.dispose(); if (t.image && t.image.close) t.image.close(); } m.dispose(); for (const k in d.glb) if (k !== '_mat') d.glb[k].geo.dispose(); }, () => {});
  }
}
