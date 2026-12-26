/** 首頁群島用的縮小版課程島：地形、花木、公會與任務建築都和島內共用同一份零件（SPEC 5.5） */
import * as THREE from "three";
import { GUILD, questSpots, type IslandQuest, type Place } from "@/lib/island/layout";
import type { IslandShape } from "@/lib/island/shape";
import { PAD_COLOR, layQuest } from "./buildings";
import { GUILD_WINDOWS, guildHall } from "./guild";
import { layLand } from "./land";
import { GREY, TOY } from "./palette";
import { ToyKit } from "./toy-kit";

/** 從遠處看，建築比島內放大一些才認得出來 */
const BOOST = { guild: 1.35, quest: 1.2 };

/** 建築前的小徑與踏板 */
function approach(k: ToyKit, place: Place, color: string) {
  k.at([(place.x + place.pad.x) / 2, 0.012, (place.z + place.pad.z) / 2], place.rotation, () =>
    k.add(new THREE.CircleGeometry(1, 28), TOY.path, undefined, { r: [-Math.PI / 2, 0, 0], s: [place.radius + 0.3, place.radius + 0.75, 1], shade: 0 }),
  );
  k.cyl(0.46, 0.5, 0.07, TOY.wood, [place.pad.x, 0, place.pad.z], undefined, 24);
  k.cyl(0.37, 0.39, 0.06, color, [place.pad.x, 0.03, place.pad.z], { shade: 0 }, 24);
}

/** 以島內的尺寸組出一座靜止的島，由呼叫端等比縮小；height 是縮小前島面離海面的高度 */
export function buildMiniIsland(shape: IslandShape, quests: IslandQuest[], height: number): THREE.BufferGeometry {
  const k = new ToyKit(undefined, true);
  layLand(k, shape, height);
  approach(k, GUILD, TOY.gold);
  k.at([GUILD.x, 0, GUILD.z], GUILD.rotation, () => {
    guildHall(k);
    for (const [x, y, z] of GUILD_WINDOWS) k.add(new THREE.BoxGeometry(0.28, 0.32, 0.05), "#ffe08f", [x, y, z + 0.01], { shade: 0 });
  }, BOOST.guild);
  for (const spot of questSpots(quests)) {
    approach(k, spot, spot.quest.status === "closed" ? GREY : PAD_COLOR[spot.quest.kind][spot.quest.line]);
    k.at([spot.x, 0, spot.z], spot.rotation, () => layQuest(k, spot.quest), spot.scale * BOOST.quest);
  }
  return k.build();
}
