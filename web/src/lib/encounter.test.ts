import assert from "node:assert/strict";
import test from "node:test";
import { chapterAt, chapters, endTime } from "./encounter";

test("the scene follows the selected chapter and ends on the collaboration concept", () => {
  assert.deepEqual(chapters.map(chapterAt), [0, 1, 2]);
  assert.deepEqual([3.19, 5.4, 7.59, endTime].map(chapterAt), [0, 1, 1, 2]);
});
