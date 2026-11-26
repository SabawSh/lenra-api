/**
 * shim/next-cache.ts — `unstable_cache` must key entries by the call's
 * arguments (as Next.js does). Regression: countPartsForEpisode(ep1) returned
 * the cached count of another episode, failing the curriculum-pool check and
 * 500-ing the episode sections page.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { revalidateTag, unstable_cache } from "../../../shim/next-cache.js";

describe("next/cache shim: unstable_cache", () => {
  it("keeps a separate entry per argument", async () => {
    const counts: Record<string, number> = { ep1: 196, ep2: 237 };
    let calls = 0;
    const countParts = unstable_cache(
      async (episodeId: string) => {
        calls += 1;
        return counts[episodeId]!;
      },
      ["test-count-parts"],
      { revalidate: 60, tags: ["test-episodes"] },
    );

    assert.equal(await countParts("ep2"), 237);
    assert.equal(await countParts("ep1"), 196, "ep1 must not get ep2's cached count");
    assert.equal(await countParts("ep2"), 237);
    assert.equal(calls, 2, "repeated arguments are served from cache");
  });

  it("does not share in-flight promises across different arguments", async () => {
    const slow = unstable_cache(
      async (id: string) => {
        await new Promise((r) => setTimeout(r, 10));
        return `value-${id}`;
      },
      ["test-inflight"],
    );
    const [a, b, a2] = await Promise.all([slow("a"), slow("b"), slow("a")]);
    assert.equal(a, "value-a");
    assert.equal(b, "value-b");
    assert.equal(a2, "value-a");
  });

  it("keys object arguments by value", async () => {
    let calls = 0;
    const byOrder = unstable_cache(
      async (params: { episodeId: string; order: number }) => {
        calls += 1;
        return `${params.episodeId}#${params.order}`;
      },
      ["test-by-order"],
    );
    assert.equal(await byOrder({ episodeId: "e1", order: 1 }), "e1#1");
    assert.equal(await byOrder({ episodeId: "e1", order: 2 }), "e1#2");
    assert.equal(await byOrder({ episodeId: "e1", order: 1 }), "e1#1");
    assert.equal(calls, 2);
  });

  it("revalidateTag drops every argument's entry for that tag", async () => {
    let version = 1;
    const read = unstable_cache(
      async (id: string) => `${id}@v${version}`,
      ["test-tagged"],
      { revalidate: 60, tags: ["test-tag"] },
    );
    assert.equal(await read("x"), "x@v1");
    assert.equal(await read("y"), "y@v1");
    version = 2;
    assert.equal(await read("x"), "x@v1", "still cached before revalidation");
    revalidateTag("test-tag");
    assert.equal(await read("x"), "x@v2");
    assert.equal(await read("y"), "y@v2");
  });
});
