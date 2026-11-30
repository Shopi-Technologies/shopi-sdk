const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Shopi, ShopiError } = require("../dist/index.js");

test("an order write is never retried after a gateway error", async () => {
  const original = global.fetch;
  let calls = 0;
  let requestId;
  global.fetch = async (_url, options) => {
    calls += 1;
    requestId = JSON.parse(options.body).idempotency_key;
    return new Response(JSON.stringify({ error: "Gateway unavailable" }), { status: 503 });
  };
  try {
    const shopi = new Shopi({ apiKey: "shopi_pk_test", baseUrl: "https://example.test/v1" });
    await assert.rejects(shopi.checkout.createOrder({
      idempotency_key: "123e4567-e89b-42d3-a456-426614174000",
      customer_name: "Test", customer_email: "test@example.test", items: [],
    }), (error) => error instanceof ShopiError && error.status === 503);
    assert.equal(calls, 1);
    assert.equal(requestId, "123e4567-e89b-42d3-a456-426614174000");
  } finally {
    global.fetch = original;
  }
});

test("a read can retry a transient gateway error", async () => {
  const original = global.fetch;
  let calls = 0;
  global.fetch = async () => {
    calls += 1;
    return calls === 1
      ? new Response(JSON.stringify({ error: "Gateway unavailable" }), { status: 503 })
      : new Response(JSON.stringify({ shop: { id: "test" } }), { status: 200 });
  };
  try {
    const shopi = new Shopi({ apiKey: "shopi_pk_test", baseUrl: "https://example.test/v1" });
    assert.equal((await shopi.getShop()).id, "test");
    assert.equal(calls, 2);
  } finally {
    global.fetch = original;
  }
});
