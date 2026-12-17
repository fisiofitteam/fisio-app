import assert from "node:assert/strict";
import { deloadTarget } from "../lib/wod-readiness";
import { resolveDeloadAdaptations } from "../lib/wod-readiness-rules";

const rule = (movementId: string, loadConstraint: string | null, state = "CONDITIONAL") =>
  ({movementId, loadConstraint, state, substitutionText: null, physioWarning: null});
const level = (id: string, order: number, rules: ReturnType<typeof rule>[]) =>
  ({id, order, categoryId: "shoulder", rules});
const base = level("base", 1, [rule("press","45%"), rule("custom","40%"), rule("snatch",null,"BLOCKED"), rule("jerk","20 kg")]);
const easy = level("easy", 0, [rule("press","30%"), rule("custom","30%"), rule("jerk","30 kg"), rule("pull",null,"BLOCKED")]);
const harder = level("harder", 2, [rule("press","65%")]);
const selections = [{categoryId:"shoulder",categoryLevelId:"base",categoryLevel:base,category:{levels:[easy,base,harder]}}];
const adaptations = [...base.rules, {...rule("custom","15 kg"),isCustomized:true}];
const before=JSON.stringify([adaptations,selections]);
for (const reported of ["GREEN","AMBER","RED"] as const) {
  const target=deloadTarget(reported);
  const map=resolveDeloadAdaptations(adaptations,selections,reported,target);
  assert.equal(map.get("press")?.loadConstraint,reported==="GREEN"?"45%":"30%");
  assert.equal(map.get("custom")?.loadConstraint,"15 kg");
  if (reported==="AMBER") {
    assert.equal(map.get("jerk")?.loadConstraint,"20 kg");
    assert.equal(map.get("snatch")?.state,"BLOCKED");
    assert.equal(map.get("pull")?.state,"BLOCKED");
  }
}
assert.equal(JSON.stringify([adaptations,selections]),before);
assert.equal(resolveDeloadAdaptations(adaptations,[],"GREEN","AMBER").get("press")?.loadConstraint,"45%");
const inverted = [{ ...selections[0], redCategoryLevelId: "harder", greenCategoryLevelId: "easy" }];
assert.equal(resolveDeloadAdaptations(adaptations,inverted,"GREEN","AMBER").get("press")?.loadConstraint, "30%");
assert.equal(resolveDeloadAdaptations(adaptations,inverted,"AMBER","RED").get("press")?.loadConstraint, "45%");
const prior = level("standard", 1, [rule("press","7,5 kg"),rule("row","30 kg"),rule("squat","solo con barra")]);
const lower = level("lower", 0, [rule("press","8 kg"),rule("row","25%"),rule("squat","30 kg")]);
const mixed = [{...selections[0],categoryLevelId:"standard",categoryLevel:prior,category:{levels:[prior,lower]}}];
const result = resolveDeloadAdaptations([],mixed,"AMBER","RED");
assert.equal(result.get("press")?.loadConstraint,"7,5 kg");
assert.equal(result.get("row")?.loadConstraint,"30 kg");
assert.equal(result.get("squat")?.loadConstraint,"solo con barra");
console.log("PASS deload: levels, caps, omitted rules, manual exceptions, unchanged patient settings");
