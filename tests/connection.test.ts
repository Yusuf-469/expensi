import { test } from "node:test";
import assert from "node:assert/strict";
import { isConnectionError } from "../lib/server/connectionError.ts";

test("dropped connections are retried, SQL errors are not", () => {
  assert.equal(isConnectionError(new Error("Connection terminated unexpectedly")), true);
  assert.equal(isConnectionError(Object.assign(new Error("read ECONNRESET"), { code: "ECONNRESET" })), true);
  assert.equal(isConnectionError(Object.assign(new Error("terminating connection due to administrator command"), { code: "57P01" })), true);
  assert.equal(isConnectionError(Object.assign(new Error("connection failure"), { code: "08006" })), true);
  assert.equal(isConnectionError(Object.assign(new Error('duplicate key value violates unique constraint'), { code: "23505" })), false);
  assert.equal(isConnectionError(Object.assign(new Error("syntax error at or near"), { code: "42601" })), false);
});
