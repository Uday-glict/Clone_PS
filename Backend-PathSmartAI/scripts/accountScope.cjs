// Run with node scripts/accountScope.cjs. No database connection is opened.
require('ts-node/register/transpile-only');
const assert = require('node:assert/strict');
const {pool} = require('../src/db');
const {assetScope,listOwned} = require('../src/middleware/assetScope');
const {dashboardFor} = require('../src/controllers/dashboard.controller');

async function run() {
  const req = {user:{user_id:'alice'}, query:{page:1,limit:20}, params:{}, body:{}, method:'GET'};
  pool.query = async (sql, args) => {
    assert.match(sql, /t.created_by=\$1/);
    assert.equal(args[0], 'alice');
    return {rows:[{total:0,items:[]}]};
  };
  for (const kind of ['drive','folder','asset']) {
    const page = await listOwned(req,kind);
    assert.equal(page.pagination.totalRecords,0);
  }
  pool.query = async (sql,args) => {
    assert.equal(args[0],'alice');
    assert.match(sql,/a.user_id=\$1/);
    assert.match(sql,/tbl_products WHERE user_id=\$1/);
    assert.match(sql,/tbl_asset_details WHERE created_by=\$1/);
    return {rows:[{}]};
  };
  await dashboardFor('alice');
  pool.query = async (sql,[id,user]) => {
    assert.match(sql,/created_by=\$2/);
    return {rowCount:Number(id===user)};
  };
  const check = async () => {
    let status;
    await assetScope(req,{status(n){status=n;return this},json(){}},err=>{
      if(err) throw err;
      status=200;
    });
    return status;
  };
  for (const key of ['driveId','folderId','assetId']) {
    for (const method of ['GET','PUT','DELETE']) {
      req.method=method;
      req.params={[key]:'bob'};
      assert.equal(await check(),404);
      req.params={[key]:'alice'};
      assert.equal(await check(),200);
      if(method!=='GET') assert.equal(req.body.modifiedBy,'alice');
    }
  }
  req.method='POST';
  req.params={};
  req.body={createdBy:'bob',parentFolderId:'bob'};
  assert.equal(await check(),404);
  req.body={createdBy:'bob'};
  assert.equal(await check(),200);
  assert.equal(req.body.createdBy,'alice');
  console.log('Account scope checks passed');
}
run().catch(error=>{console.error(error);process.exitCode=1});
