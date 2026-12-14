import assert from "assert";
import { BufferValidator } from "../utils/bufferValidator";

function testBasicValidation() {
  const resNull = BufferValidator.validateBasic(null, "null");
  assert.strictEqual(resNull.ok, false);

  const resNotBuffer = BufferValidator.validateBasic("abc", "string");
  assert.strictEqual(resNotBuffer.ok, false);

  const buf = Buffer.from("hello");
  const resBuf = BufferValidator.validateBasic(buf, "buf");
  assert.strictEqual(resBuf.ok, true);
  assert.strictEqual(resBuf.size, buf.length);
}

function testSizeValidation() {
  const buf = Buffer.alloc(10);
  const okRes = BufferValidator.validateSize(buf, {
    minBytes: 1,
    maxBytes: 100,
    label: "ok-size",
  });
  assert.strictEqual(okRes.ok, true);

  const smallRes = BufferValidator.validateSize(buf, {
    minBytes: 20,
    label: "too-small",
  });
  assert.strictEqual(smallRes.ok, false);

  const largeRes = BufferValidator.validateSize(buf, {
    maxBytes: 5,
    label: "too-large",
  });
  assert.strictEqual(largeRes.ok, false);
}

function testCreateFromString() {
  const { buffer, result } = BufferValidator.createFromString("hello", {
    label: "from-string",
    encoding: "utf8",
    minBytes: 1,
    maxBytes: 100,
  });
  assert.ok(buffer);
  assert.strictEqual(result.ok, true);
}

function testCreateFromArray() {
  const { buffer, result } = BufferValidator.createFromArray(
    [1, 2, 3, 4, 5],
    {
      label: "from-array",
      minBytes: 1,
      maxBytes: 100,
    }
  );
  assert.ok(buffer);
  assert.strictEqual(result.ok, true);
}

function testTransformationValidation() {
  const before = Buffer.alloc(10);
  const after = Buffer.alloc(50);
  const res = BufferValidator.validateTransformation(before, after, {
    maxGrowthFactor: 2,
    label: "growth-test",
  });
  assert.strictEqual(res.ok, false);
}

function testEnsureBuffer() {
  const buf = Buffer.alloc(10);
  const ensured = BufferValidator.ensureBuffer(buf, {
    minBytes: 1,
    maxBytes: 20,
    label: "ensure",
  });
  assert.strictEqual(ensured, buf);
}

function runAll() {
  testBasicValidation();
  testSizeValidation();
  testCreateFromString();
  testCreateFromArray();
  testTransformationValidation();
  testEnsureBuffer();
  console.log("bufferValidator tests passed");
}

runAll();

