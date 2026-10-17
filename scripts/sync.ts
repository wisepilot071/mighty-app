import { syncMesa } from "../lib/mesa-sync";
import { getUserId } from "../lib/digest";
import { buildInsights } from "../lib/insights";

async function main() {
  const id = getUserId("sagar")!;
  console.log(await syncMesa(id));
  const i = buildInsights(id);
  console.log("lacking:", i.lacking.map((l) => `${l.severity} ${l.area}: ${l.reason}`));
  console.log("mentors:", i.mentors.people.map((m) => `${m.who} / ${m.course}`), i.mentors.events.map((e) => e.title));
  console.log("gaps:", i.gaps.map((g) => `${g.date} ${g.freeMinutes}m`));
  console.log("practice:", i.practice.map((p) => `${p.date} ${p.start} ${p.area}`));
}
main();
