const assert = require('node:assert/strict');
const { randomUUID, randomBytes } = require('node:crypto');
const jwt = require('jsonwebtoken');
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = randomBytes(32).toString('hex');
process.env.DATABASE_URL = 'postgres://localhost:1/unused';
require('ts-node/register/transpile-only');
const { pool } = require('../src/db');
const app = require('../src/app').default;
const alice = randomUUID(), bob = randomUUID(), file = randomUUID();
const empty = { products: [], assets: 0, recent: [], pins: [], categories: [] };
pool.connect = async () => { throw Error('Unexpected database connection'); };
pool.query = async (sql, args) => {
  if (sql.includes('WITH products AS')) {
    assert.equal(args[0], alice);
    return { rows: [empty] };
  }
  if (sql.includes('WITH owned AS')) {
    assert.equal(args[0], alice);
    return { rows: [{ total: 0, items: [] }] };
  }
  if (sql.includes('FROM tbl_asset_details WHERE asset_id')) {
    assert.deepEqual(args, [file, bob]);
    return { rowCount: 0 };
  }
  throw Error('Unexpected query');
};

const server = app.listen(0, '127.0.0.1', async () => {
  try {
    const url = 'http://127.0.0.1:' + server.address().port;
    async function check(path, expected, user, method='GET') {
      const headers = { 'Content-Type':'application/json' };
      if (user) headers.Authorization = 'Bearer ' + jwt.sign({user_id:user}, process.env.JWT_SECRET);
      const res = await fetch(url + path, {method, headers, body:method==='GET'?undefined:'{}'});
      console.log(method, path, res.status);
      assert.equal(res.status, expected, path);
      return res.json();
    }
    await check('/health', 200);
    await check('/knowledge/dashboard', 401);
    assert.deepEqual((await check('/knowledge/dashboard', 200, alice)).data, empty);
    await check('/assets/drives', 401);
    for (const path of ['/assets/drives','/assets/root','/assets/root-folders','/assets']) {
      assert.deepEqual((await check(path, 200, alice)).data.items, []);
    }
    for (const suffix of ['', '/preview', '/download']) {
      await check('/assets/'+file+suffix, 404, bob);
    }
    await check('/products/create',400,alice,'POST');
    await check('/products/update/'+file,400,alice,'PUT');
    await check('/products/delete/'+file,400,alice,'DELETE');
    console.log('HTTP smoke checks passed');
  } catch (err) {
    console.error(err);
    process.exitCode = 1;
  } finally {
    server.close();
  }
});
