/* ローポリ猫パラダイス — 動かない形（island.glb・props.glb）の読み込み。
   位置・頂点の色だけの GLB を、そのまま Babylon のメッシュにする（法線は入れない。面ごとの陰影は、描くときに画面側が出す）。
   色の alpha は「風でゆれる強さ」（255 = ゆれない）。dev/blender/lib.py の write_glb が書いた形だけを読む。 */
(function () {
  const NP = window.NP, B = BABYLON;
  NP.glb = {
    async load(url) {
      const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status);
      const ab = await r.arrayBuffer(), dv = new DataView(ab), jl = dv.getUint32(12, true);
      const j = JSON.parse(new TextDecoder().decode(new Uint8Array(ab, 20, jl))), base = 28 + jl, out = {};
      const arr = i => {
        const a = j.accessors[i], v = j.bufferViews[a.bufferView], n = a.count * { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type];
        return new ({ 5126: Float32Array, 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array }[a.componentType])(ab, base + v.byteOffset, n);
      };
      j.meshes.forEach(m => {
        const p = m.primitives[0], src = arr(p.attributes.POSITION), pos = new Float32Array(src);
        for (let i = 0; i < pos.length; i += 3) pos[i] = -pos[i];   // glTF（右手系）→ Babylon（左手系）
        out[m.name] = { pos, col: arr(p.attributes.COLOR_0), idx: arr(p.indices) };
      });
      return out;
    },
    mesh(name, d, scene, mat) {
      const m = new B.Mesh(name, scene);
      m.setVerticesData(B.VertexBuffer.PositionKind, d.pos);
      m.setVerticesBuffer(new B.VertexBuffer(scene.getEngine(), d.col, B.VertexBuffer.ColorKind, false, false, 4, false, 0, 4, B.VertexBuffer.UNSIGNED_BYTE, true));
      m.setIndices(d.idx);
      m.material = mat; m.hasVertexAlpha = false; m.isPickable = false;
      return m;
    }
  };
})();
