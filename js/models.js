// 模型总入口：角色、道具、植被统一从这里导出；另保留少量基础材质工具
import { THREE } from './core.js';
export { Soldier, flagCloth } from './soldier.js';
export { TEX, texInit } from './tex.js';
export * from './props.js';
export { Forest, rocks, rockGeo, tuftGeo, treeGeo, leafMat } from './veg.js';
export { Kit, kitMat, kitMat2, uberMat, surface, chamfer } from './kit.js';
/* ---------------- 纯色材质缓存（标记、特效用） ---------------- */
const MC = new Map();
export function M(color, o = {}) {
  const key = color + '|' + JSON.stringify(o); let m = MC.get(key);
  if (!m) { m = new THREE.MeshStandardMaterial({ color, roughness: o.roughness ?? 0.88, metalness: o.metalness ?? 0 }); if (o.emissive) { m.emissive = new THREE.Color(o.emissive); m.emissiveIntensity = o.ei ?? 1; } if (o.side) m.side = o.side; if (o.transparent) { m.transparent = true; m.opacity = o.opacity ?? 1; } m.userData.shared = true; MC.set(key, m); }
  return m;
}
export function mesh(geo, mat, x = 0, y = 0, z = 0, shadow = true) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = shadow; return m; }
