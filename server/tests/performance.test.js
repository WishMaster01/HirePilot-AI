import test from "node:test";
import assert from "node:assert/strict";
import { getPagination } from "../src/shared/pagination.js";
import { calculateTrendingScore } from "../src/shared/algorithms/ranking.algorithm.js";

test("pagination clamps page size and ignores invalid or unbounded page values", () => {
  assert.deepEqual(getPagination({ page: "4", pageSize: "500" }), {
    page: 4,
    pageSize: 50,
    skip: 150,
    take: 50,
  });
  assert.deepEqual(getPagination({ page: "-2", pageSize: "0" }), {
    page: 1,
    pageSize: 25,
    skip: 0,
    take: 25,
  });
});

test("community ranking uses the real comment total when feed comments are bounded", () => {
  const post = {
    createdAt: new Date(),
    comments: [{ id: "recent" }],
    commentCount: 12,
  };
  assert.equal(
    calculateTrendingScore(post),
    calculateTrendingScore({ ...post, comments: 12 }),
  );
  assert.ok(
    calculateTrendingScore(post) >
      calculateTrendingScore({ ...post, commentCount: 1 }),
  );
});
